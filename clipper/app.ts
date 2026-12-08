import { mkdirSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { type Bench, benchSummary, keepRecordingRate, loadBench, runBench, saveBench } from "./bench.ts";
import { watchTwitchChat } from "./chat.ts";
import { ClipStore } from "./clips.ts";
import {
  channelConfig,
  channelName,
  type ChannelConfig,
  type Config,
  normalizeChannelSettings,
  normalizeConfig,
  root,
  sameChannel,
  saveConfig,
  twitchLogin,
  uniqueChannelName,
  validChannelUrl,
} from "./config.ts";
import { cutClip, previewFrame } from "./cutter.ts";
import { HighlightDetector, type Trigger } from "./detector.ts";
import { sweepLeftovers } from "./finish.ts";
import { pickBest, withViewers } from "./judge.ts";
import { localStatus } from "./llm.ts";
import { stopBuiltin } from "./builtin-llm.ts";
import { limiter, meanVolume, Recorder, type Segment, sleep } from "./recorder.ts";
import { checkWhisper, ensureWhisper } from "./subtitles.ts";
import { ensureTools, type Tools } from "./tools.ts";
import { tiktokConnected, uploadToTiktok } from "./tiktok.ts";
import { uploadToYoutubeDetailed, youtubeCredentials } from "./youtube.ts";
import { listViewerClips, type ViewerClip, ViewerClips, type ViewerMoment } from "./viewers.ts";

// How often Twitch is asked which clips viewers made.
const VIEWER_CLIPS_MS = 60_000;
// On the biggest channels viewers clip a dozen moments an hour, in bursts of
// up to one a minute, and every cut takes the computer a minute or two. So
// only this many of them start a clip of their own each time Twitch refreshes
// its list. That is every ten minutes, noticed up to a minute late: the
// window is shorter, or a batch noticed early would find the last one's
// moments still counted and be passed over whole.
const VIEWER_MOMENTS = 2;
const VIEWER_MOMENTS_MS = 8 * 60_000;
const VIEWER_LIMIT = `по клипам зрителей не больше ${VIEWER_MOMENTS} за одно обновление списка`;
// A moment several viewers clipped that came when the limit was used up waits
// this long for a free place: until the window that passed it over is gone
// and the list has been read after that.
const VIEWER_WAIT_MS = VIEWER_MOMENTS_MS + 2 * VIEWER_CLIPS_MS;
const VIEWER_WAIT_VOTES = 2;
// A viewer's clip reaches the program this long after its moment at most:
// Twitch's ten minutes, the minute between reads and the read itself.
const VIEWER_LATE_MS = 12 * 60_000;
// yt-dlp reading a big channel's clip list takes ten seconds and a good part
// of a processor core, so only a few channels are read at the same time.
const VIEWER_READS = 3;

export type Platform = "youtube" | "tiktok";

export type LogLine = { time: number; channel: string | null; message: string };
export type AppEvent = { type: "log"; line: LogLine } | { type: "changed" };

type Moment = { trigger: Trigger; manual: boolean; release: () => void };

// The recording session a moment belongs to: the one of the segment that
// contains it, else of the latest segment that starts before it.
export function sessionAt(segments: Segment[], at: number): number | null {
  const inside = segments.find((s) => s.wallStart <= at && at < s.wallEnd);
  const segment = inside ?? segments.filter((s) => s.wallStart <= at).at(-1) ?? segments[0];
  return segment ? segment.session : null;
}

// Whether the moment itself is in the recording, not only what came before a
// break it fell into. Segment times are off by a second or so, hence the margin.
export function recordedAt(segments: Segment[], at: number) {
  return segments.some((s) => s.wallStart - 3000 <= at && at < s.wallEnd + 3000);
}

class ChannelRunner {
  readonly name: string;
  readonly channel: ChannelConfig;
  private app: ClipperApp;
  private controller = new AbortController();
  private dir: string;
  readonly detector: HighlightDetector;
  readonly recorder: Recorder;
  clipping: { reason: string; stage: string; since: number } | null = null;
  lastClipAt: number | null = null;

  constructor(app: ClipperApp, channel: ChannelConfig, tools: Tools) {
    this.app = app;
    this.channel = channel;
    this.name = channelName(channel);
    const config = this.config;
    // A fresh folder per start, so a removed and re-added channel never
    // shares one with the old recorder that is still shutting down.
    this.dir = path.join(app.workDir, "buffer", `${this.name}-${Date.now()}`);
    mkdirSync(this.dir, { recursive: true });
    this.detector = new HighlightDetector(config.detector, config.segmentSeconds);
    // Recording settings are common to all channels, read live from app.config.
    this.recorder = new Recorder(channel.url, this.dir, tools, app.config, this.log, (segment) => {
      if (segment.session !== this.lastSession) {
        this.detector.startSession(this.lastSession === 0 ? Infinity : Math.max(0, segment.wallStart - this.lastSegmentEnd));
        this.lastSession = segment.session;
      }
      this.lastSegmentEnd = segment.wallEnd;
      // Loudness also guides the smart edit, so it's measured for that too.
      const { detector, clip } = this.config;
      if (!detector.audio.enabled && !clip.smartCut) return;
      meanVolume(tools.ffmpeg, segment.file).then(
        (db) =>
          this.guard("громкость", () => {
            const trigger = this.detector.addLoudness(db, (segment.wallStart + segment.wallEnd) / 2);
            if (trigger) this.clip(trigger);
          }),
        (error) => {
          if (this.volumeFailed) return;
          this.volumeFailed = true;
          this.log(`не удалось измерить громкость: ${(error as Error).message}`);
        },
      );
    });

    const { signal } = this.controller;
    // Chat is always read on Twitch, so turning chat detection on in the
    // panel works at once; the detector ignores it while it's off.
    const login = twitchLogin(channel);
    this.twitch = login !== null;
    if (login) {
      watchTwitchChat(login, (text, at, user) => this.detector.addChatMessage(text, at, user), this.log, signal);
      const timer = setInterval(() => {
        this.guard("чат", () => {
          this.detector.trimChat(Date.now());
          if (!this.recorder.live) return;
          const trigger = this.detector.tickChat(Date.now());
          if (trigger) this.clip(trigger);
        });
      }, 1000);
      signal.addEventListener("abort", () => clearInterval(timer));
      void this.watchViewerClips(login, tools.ytDlp, signal);
    }
    const round = setInterval(() => {
      this.guard("отбор", () => {
        if (Date.now() - this.roundStarted >= this.config.select.roundMinutes * 60_000) this.endRound();
      });
    }, 30_000);
    signal.addEventListener("abort", () => clearInterval(round));
    this.recorderDone = this.recorder.run(signal);
  }

  private twitch: boolean;
  private lastSession = 0;
  private lastSegmentEnd = 0;
  private volumeFailed = false;
  private recorderDone: Promise<void>;
  private stopping = false;
  private stopped: Promise<void> | null = null;

  log = (message: string) => this.app.log(this.name, message);

  // Work started by a timer or a finished read has nobody to catch what it
  // throws (a full disk, a file the antivirus holds), and an error nobody
  // catches stops the whole program. The same error is logged once a minute.
  private guard(what: string, work: () => void) {
    try {
      work();
    } catch (error) {
      const message = `ошибка (${what}): ${(error as Error).message}`;
      const now = Date.now();
      if (message === this.guarded.message && now - this.guarded.at < 60_000) return;
      this.guarded = { message, at: now };
      this.log(message);
    }
  }
  private guarded = { message: "", at: 0 };

  // Common settings with this streamer's own on top. Looked up each time:
  // saving settings replaces the channel objects in the config.
  get config() {
    return channelConfig(this.app.config, this.app.config.channels.find((c) => channelName(c) === this.name));
  }

  // Settles when the clip being made is done, its round is closed and the
  // buffer folder is gone.
  stop() {
    if (this.stopped) return this.stopped;
    this.stopping = true;
    this.controller.abort();
    const dropped = this.waiting.splice(0);
    for (const item of dropped) item.release();
    for (const moment of this.viewerWaiting.splice(0)) moment.release();
    if (dropped.length) this.log(`остановлен: не вырезаю моменты из очереди (${dropped.length})`);
    this.stopped = (async () => {
      await this.working;
      // What was collected so far still gets its round.
      this.endRound(true);
      // Give ffmpeg a moment to close its files before removing them.
      await Promise.race([this.recorderDone, new Promise((r) => setTimeout(r, 10_000).unref())]);
      rmSync(this.dir, { recursive: true, force: true });
    })().catch((error) => this.log(`ошибка при остановке: ${(error as Error).message}`));
    return this.stopped;
  }

  manual() {
    if (!this.recorder.live) {
      this.log("стрим сейчас не идёт, вырезать нечего");
      return false;
    }
    this.clip(this.detector.manual(Date.now()), true);
    return true;
  }

  // What happened to the moments found since the program started, for the panel.
  counts = { found: 0, weak: 0, made: 0, dropped: 0 };
  lastDecision: { at: number; text: string } | null = null;
  private decide(text: string) {
    this.lastDecision = { at: Date.now(), text };
  }

  // Moments found while a clip is being made wait here instead of being lost.
  // Each holds its part of the recording on disk until it is cut or dropped.
  private waiting: Moment[] = [];
  // The clip being made and everything queued behind it.
  private working: Promise<void> | null = null;
  private roundStarted = Date.now();

  // Whether viewers' clips of this channel are read.
  private get viewerClips() {
    return this.twitch && this.config.detector.viewerClips.enabled;
  }

  // When the round that judges a clip of the moment at `at` ends. Viewers'
  // clips of a moment keep coming for ten minutes after it, so a clip that
  // young waits for the round after: judged at once, it would be kept or
  // removed without their votes.
  private judgedAt(at: number, roundEnd: number) {
    const round = this.config.select.roundMinutes * 60_000;
    let end = roundEnd;
    if (this.viewerClips) while (at > end - VIEWER_LATE_MS) end += round;
    return end;
  }

  // Compares the moments collected this round and keeps only the best. When
  // the channel is stopped there is no next round: everything is judged.
  endRound(last = false) {
    const now = Date.now();
    this.roundStarted = now;
    const config = this.config;
    const candidates = this.app.clips.clips
      .filter((c) => c.channel === this.name && c.candidate && (last || this.judgedAt(Date.parse(c.at), now) <= now))
      .map((c) => ({ ...c, score: c.score ?? 0 }));
    if (candidates.length === 0) return;
    const { keep, drop } = pickBest(candidates, config.select.bestPerRound, config.select.minScore);
    for (const c of drop) {
      this.app.clips.remove(c.id);
      this.counts.dropped++;
      this.decide(`убрал «${c.title ?? "без названия"}» (оценка ${c.score}): были моменты лучше`);
      this.log(`отбор: убираю «${c.title ?? c.file}» (оценка ${c.score}), есть моменты лучше`);
    }
    for (const c of keep) {
      this.app.clips.update(c.id, { candidate: false });
      this.log(`отбор: оставляю «${c.title ?? c.file}» (оценка ${c.score})`);
      this.autoPublish(c.id, c.score);
    }
    this.app.changed();
  }

  private autoPublish(id: string, score: number | null) {
    const config = this.config;
    const platforms = (["youtube", "tiktok"] as const).filter((p) => config.publish[p].enabled);
    if (platforms.length === 0) return;
    if (config.select.enabled && score !== null && score < config.select.publishScore) {
      this.log(`оценка ${score} ниже ${config.select.publishScore}: сам не публикую, опубликуйте из панели, если нравится`);
      return;
    }
    for (const p of platforms) this.app.publish(id, p, false);
  }

  // What viewers clipped, and the moments passed on as weak that they may
  // yet vouch for.
  private viewers = new ViewerClips();
  private weak: number[] = [];

  // Viewer clips of the stretch that a clip of the moment at `at` is cut from.
  private votes(at: number) {
    const { preRollSeconds, postRollSeconds } = this.config.clip;
    return this.viewers.count(at - preRollSeconds * 1000, at + postRollSeconds * 1000);
  }

  // Asks once a minute which clips viewers made, while there is a recording
  // they can point into: the stream is on, or ended so recently that the
  // clips of its last minutes are still to come.
  private async watchViewerClips(login: string, ytDlp: string, signal: AbortSignal) {
    let failed = false;
    let partial = false;
    // Channels started together don't all ask in the same second: each has
    // its own place in the minute, worked out from its name.
    await sleep([...login].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) % VIEWER_CLIPS_MS, 0), signal);
    while (!signal.aborted) {
      await sleep(VIEWER_CLIPS_MS, signal);
      if (signal.aborted) break;
      // Without a fresh list the moments that wait can only run out of time.
      const idle = () => this.guard("клипы зрителей", () => this.expireViewerWaiting(Date.now()));
      const recent = Date.now() - this.lastSegmentEnd < this.app.config.bufferMinutes * 60_000;
      if ((!this.recorder.live && !recent) || !this.config.detector.viewerClips.enabled) {
        idle();
        continue;
      }
      let clips: ViewerClip[];
      try {
        const list = await this.app.viewerRead(() => listViewerClips(ytDlp, login), { clips: [], partial: false });
        clips = list.clips;
        if (list.partial && !partial) {
          this.log("список клипов зрителей слишком длинный и за 90 с не дочитывается: беру ту часть, что успела прийти, свежих клипов в ней может не быть");
        }
        partial = list.partial;
      } catch (error) {
        // Not an official Twitch interface: it can stop working any day.
        if (!failed) this.log(`не удалось узнать клипы зрителей, пока работаю без них: ${(error as Error).message}`);
        failed = true;
        idle();
        continue;
      }
      if (signal.aborted) break;
      if (failed) this.log("клипы зрителей снова читаются");
      failed = false;
      this.guard("клипы зрителей", () => this.viewerMoments(this.viewers.add(clips, Date.now())));
    }
  }

  // Moments several viewers clipped that the limit passed over. Their part
  // of the recording stays on disk while they wait for a free place.
  private viewerWaiting: (ViewerMoment & { until: number; release: () => void })[] = [];

  private expireViewerWaiting(now: number) {
    const expired = this.viewerWaiting.filter((m) => now >= m.until);
    if (expired.length === 0) return;
    this.viewerWaiting = this.viewerWaiting.filter((m) => now < m.until);
    for (const moment of expired) {
      moment.release();
      this.log(`не дождался места для момента зрителей${moment.title ? ` «${moment.title}»` : ""}: ${VIEWER_LIMIT}`);
    }
  }

  // Viewers clipped these moments. A clip of one that waits in this round's
  // selection gets their vote; one the rules passed on as weak is cut after
  // all; one nobody noticed becomes a moment of its own. When there are more
  // new ones than may be cut, those clipped by the most viewers go first. The
  // list reaches the program in pieces, so a moment several viewers clipped
  // that came after the places were taken waits for the next free one.
  private viewerMoments(moments: ViewerMoment[]) {
    const recordedFrom = this.recorder.segments[0]?.wallStart ?? Infinity;
    const cooldown = this.config.detector.cooldownSeconds * 1000;
    const now = Date.now();
    this.viewerTaken = this.viewerTaken.filter((taken) => taken > now - VIEWER_MOMENTS_MS);
    const waited = this.viewerWaiting;
    const fresh = moments
      // Clipped before this recording began: nothing to cut it from.
      .filter((m) => m.at >= recordedFrom)
      // More clips of a moment that waits already: they count as its votes.
      .filter((m) => !waited.some((w) => Math.abs(m.at - w.at) < cooldown))
      .map((m) => ({ ...m, until: now + VIEWER_WAIT_MS, release: null as (() => void) | null }));
    const ranked = [...waited, ...fresh]
      .map((m) => ({ ...m, votes: this.votes(m.at) }))
      .sort((a, b) => b.votes - a.votes || a.at - b.at);
    const waiting: typeof waited = [];
    const skipped: number[] = [];
    let passed = 0;
    let i = 0;
    try {
      for (; i < ranked.length; i++) this.viewerMoment(ranked[i], { now, skipped, waiting, pass: () => passed++ });
    } finally {
      // An error (the clip list can't be saved, say) must not lose the hold
      // of a moment it didn't get to: that part of the recording would stay
      // on disk for good.
      const undone = ranked.slice(i).flatMap(({ at, title, until, release }) => (release ? [{ at, title, until, release }] : []));
      this.viewerWaiting = [...waiting, ...undone];
    }
    if (passed) this.log(`зрители вырезали ещё моментов: ${passed}. Не режу их: ${VIEWER_LIMIT}`);
  }

  private viewerMoment(
    { at, title, votes, until, release }: ViewerMoment & { votes: number; until: number; release: (() => void) | null },
    pass: { now: number; skipped: number[]; waiting: ChannelRunner["viewerWaiting"]; pass: () => void },
  ) {
    const config = this.config;
    const cooldown = config.detector.cooldownSeconds * 1000;
    const near = (other: number) => Math.abs(at - other) < cooldown;
    const made = this.app.clips.clips.find((c) => c.channel === this.name && c.candidate && near(Date.parse(c.at)));
    if (made) {
      release?.();
      const counted = this.votes(Date.parse(made.at));
      if (made.score === undefined || counted <= (made.viewers ?? 0)) return;
      const { score, why } = withViewers({ score: made.score, why: made.why ?? [] }, counted, made.viewers ?? 0);
      this.log(`зрители тоже вырезали «${made.title ?? made.file}»: оценка ${made.score} → ${score}`);
      this.app.clips.update(made.id, { score, why, viewers: counted });
      this.app.changed();
      return;
    }
    const weak = this.weak.findIndex(near);
    // Cut already, being cut, fallen into a break in the recording, or
    // passed over a moment ago.
    if ((weak < 0 && (this.detector.isTaken(at) || !recordedAt(this.recorder.segments, at))) || pass.skipped.some(near)) {
      release?.();
      return;
    }
    if (this.viewerTaken.length >= VIEWER_MOMENTS) {
      pass.skipped.push(at);
      const name = title ? ` «${title}»` : "";
      if (votes >= VIEWER_WAIT_VOTES && pass.now < until) {
        if (!release) this.log(`зрители вырезали ещё момент${name} (клипов зрителей: ${votes}). Вырежу его, когда освободится место: ${VIEWER_LIMIT}`);
        pass.waiting.push({ at, title, until, release: release ?? this.recorder.hold(at - config.clip.preRollSeconds * 1000) });
      } else if (release) {
        release();
        this.log(`не дождался места для момента зрителей${name}: ${VIEWER_LIMIT}`);
      } else pass.pass();
      return;
    }
    const reason = title ? `зритель сделал клип «${title}»` : "зритель сделал клип";
    const trigger = weak >= 0 ? { at: this.weak.splice(weak, 1)[0], reason, past: true } : this.detector.external(at, reason);
    if (trigger) {
      this.viewerTaken.push(pass.now);
      this.clip(trigger);
    }
    // The clip keeps its own part of the recording from here on.
    release?.();
  }
  // When the viewer moments of the last few minutes were taken.
  private viewerTaken: number[] = [];

  // A moment reported late is cut from what is on disk, stream or no stream.
  private clip(trigger: Trigger, manual = false) {
    if (this.stopping || (!this.recorder.live && !trigger.past)) return;
    const release = this.recorder.hold(trigger.at - this.config.clip.preRollSeconds * 1000);
    const moment = { trigger, manual, release };
    if (this.working) {
      if (this.waiting.length >= 5) {
        const old = this.waiting.shift()!;
        old.release();
        this.log(`очередь полна: бросаю самый старый момент (${old.trigger.reason})`);
      }
      this.waiting.push(moment);
      this.log(`момент в очереди (${trigger.reason}): сделаю после текущего клипа`);
      return;
    }
    this.working = this.work(moment)
      .catch((error) => this.log(`не удалось вырезать клип: ${(error as Error).message}`))
      .finally(() => (this.working = null));
  }

  // Cuts the moment, then whatever queued up meanwhile, even if the stream
  // has gone offline since: the segments are still on disk.
  private async work(first: Moment) {
    let moment: Moment | undefined = first;
    for (let queued = false; moment; queued = true) {
      await this.makeClip(moment, queued);
      moment = this.stopping ? undefined : this.waiting.shift();
    }
  }

  private async makeClip({ trigger, manual, release }: Moment, queued: boolean) {
    const config = this.config;
    const signal = this.controller.signal;
    this.clipping = { reason: trigger.reason, stage: "жду конец момента", since: Date.now() };
    this.app.changed();
    try {
      this.log(`момент! ${trigger.reason}`);
      this.counts.found++;
      const from = trigger.at - config.clip.preRollSeconds * 1000;
      const post = config.clip.postRollSeconds * 1000;
      const longest = from + config.clip.maxSeconds * 1000;
      let to = trigger.at + post;
      // Wait for the seconds after the moment. While chat or sound stay above
      // the bar the moment isn't over, so the clip grows with it. A moment
      // from the queue, or one reported late, is over already; what's hot now
      // is a later one. When the channel is stopped, or the session of the
      // moment has ended (the stream dropped), nothing more will come: cut
      // what there is.
      while (!signal.aborted) {
        const surgeEnd = queued || trigger.past ? to : Math.min(longest, this.detector.lastHotAt + post);
        if (surgeEnd > to) {
          to = surgeEnd;
          if (this.clipping) this.clipping.stage = "момент продолжается, записываю дальше";
          this.app.changed();
        }
        this.detector.holdUntil(to);
        const session = sessionAt(this.recorder.segments, trigger.at);
        if (session === null || !this.recorder.growing(session)) break;
        const last = this.recorder.segments.filter((s) => s.session === session).at(-1);
        if (last && last.wallEnd >= to) break;
        // The stream stalled: cut what there is.
        if (Date.now() > to + 30_000) break;
        await sleep(1000, signal);
      }
      // A clip never mixes sessions: ffmpeg timestamps restart with each one.
      const session = sessionAt(this.recorder.segments, trigger.at);
      const segments = this.recorder.segments.filter(
        (s) => s.session === session && s.wallEnd > from && s.wallStart < to,
      );
      if (segments.length === 0) {
        this.log("нет записи для этого момента, пропускаю");
        return;
      }
      const start = Math.max(from, segments[0].wallStart);
      const end = Math.min(to, segments.at(-1)!.wallEnd);
      const stamp = new Date(trigger.at).toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const file = `${this.name}_${stamp}.mp4`;
      const history = this.recorder.segments.filter((s) => s.session === session);
      const counted = this.votes(trigger.at);
      const result = await cutClip({
        ffmpeg: this.app.tools!.ffmpeg,
        segments,
        history,
        from: start,
        to: end,
        at: trigger.at,
        out: path.join(this.app.clips.dir, file),
        manual,
        config,
        chat: this.detector.chatLog.filter((c) => c.at >= start && c.at <= end + 15_000),
        loudness: this.detector.loudLog.filter((l) => l.at >= start && l.at <= end),
        viewers: counted,
        log: this.log,
        channel: this.name,
        onSpeech: (error) => this.app.speech(error),
        onStage: (stage) => {
          if (this.clipping) this.clipping.stage = stage;
          this.app.changed();
        },
      });
      if (result.rejected) {
        this.counts.weak++;
        // Viewers may clip it yet; then it gets one more look.
        if (!trigger.past) this.weak = [...this.weak.filter((at) => at > Date.now() - config.bufferMinutes * 60_000), trigger.at];
        this.decide(`пропустил слабый момент (оценка ${result.judgement.score} из 10${result.judgement.why.length ? `: ${result.judgement.why.join(", ")}` : ""})`);
        this.log(`момент слабый (оценка ${result.judgement.score} < ${config.select.minScore}), клип не делаю`);
        return;
      }
      const { title, layout, duration } = result;
      // Viewers may have clipped the moment while it was being cut.
      const votes = this.votes(trigger.at);
      const judgement = result.judgement && withViewers(result.judgement, votes, counted);
      this.counts.made++;
      this.decide(`сделал клип «${title ?? "без названия"}»${judgement ? ` (оценка ${judgement.score})` : ""}`);
      // Found by the program: waits for the end of the round to be compared.
      const candidate = config.select.enabled && !manual;
      const judged = this.judgedAt(trigger.at, this.roundStarted + config.select.roundMinutes * 60_000);
      this.log(
        `клип готов: ${file} (${Math.round(duration)} с)` +
          (candidate ? `, в отборе, итог через ${Math.max(1, Math.round((judged - Date.now()) / 60_000))} мин` : ""),
      );
      const id = `${this.name}-${trigger.at}`;
      this.app.clips.add({
        id,
        file,
        channel: this.name,
        url: this.channel.url,
        at: new Date(trigger.at).toISOString(),
        reason: trigger.reason,
        title,
        durationSeconds: Math.round(duration),
        layout: layout.kind,
        ...(judgement ? { score: judgement.score, why: judgement.why } : {}),
        ...(judgement && votes ? { viewers: votes } : {}),
        ...(candidate ? { candidate: true } : {}),
      });
      this.lastClipAt = Date.now();
      // What was asked for by hand goes out as before.
      if (!candidate) {
        if (manual) {
          if (config.publish.youtube.enabled) this.app.publish(id, "youtube", false);
          if (config.publish.tiktok.enabled) this.app.publish(id, "tiktok", false);
        } else this.autoPublish(id, judgement?.score ?? null);
      }
    } catch (error) {
      this.log(`не удалось вырезать клип: ${(error as Error).message}`);
    } finally {
      release();
      this.clipping = null;
      this.app.changed();
    }
  }

  // Last 30 s of the stream, as a sample for previewing settings.
  async preview(out: string) {
    const last = this.recorder.segments.at(-1);
    if (!this.recorder.live || !last) throw new Error("стрим сейчас не идёт");
    const session = this.recorder.segments.filter((s) => s.session === last.session);
    const segments = session.filter((s) => s.wallEnd > last.wallEnd - 30_000);
    await previewFrame({
      ffmpeg: this.app.tools!.ffmpeg,
      segments,
      history: session,
      from: segments[0].wallStart,
      to: last.wallEnd,
      config: this.config,
      log: this.log,
      channel: this.name,
      out,
    });
  }

  // Bytes of disk a second of this stream takes, from the last five minutes;
  // null when it isn't live or has only just started.
  recordingRate() {
    const last = this.recorder.segments.at(-1);
    if (!this.recorder.live || !last) return null;
    let bytes = 0;
    let ms = 0;
    for (const s of this.recorder.segments) {
      if (s.session !== last.session || s.wallEnd < last.wallEnd - 5 * 60_000) continue;
      try {
        bytes += statSync(s.file).size;
        ms += s.wallEnd - s.wallStart;
      } catch {
        // Pruned a moment ago.
      }
    }
    return ms >= 30_000 ? bytes / (ms / 1000) : null;
  }

  status() {
    const { stats } = this.detector;
    const recorded = this.recorder.segments.length
      ? (this.recorder.segments.at(-1)!.wallEnd - this.recorder.segments[0].wallStart) / 1000
      : 0;
    return {
      name: this.name,
      url: this.channel.url,
      platform: new URL(this.channel.url).hostname.replace(/^www\./, ""),
      state: this.recorder.live ? "live" : this.recorder.offline ? "offline" : "connecting",
      recordedSeconds: Math.round(recorded),
      chat: twitchLogin(this.channel) ? { now: stats.chat, usual: Math.round(stats.chatUsual * 10) / 10 } : null,
      loudness: Number.isFinite(stats.loudness)
        ? { now: Math.round(stats.loudness * 10) / 10, usual: Number.isFinite(stats.loudnessUsual) ? Math.round(stats.loudnessUsual * 10) / 10 : null }
        : null,
      clipping: this.clipping,
      lastClipAt: this.lastClipAt,
      detector: this.config.detector,
      counts: this.counts,
      lastDecision: this.lastDecision,
    };
  }
}

// Everything the clipper does, behind one object the panel talks to.
export class ClipperApp {
  config: Config;
  tools: Tools | null = null;
  // warning: something works badly but clips still get made (e.g. no speech recognition).
  setup: { ready: boolean; message: string; error: string | null; warning: string | null; ai: { ok: boolean; model: string | null; error: string | null } | null } = {
    ready: false,
    message: "Готовлюсь к запуску...",
    error: null,
    warning: null,
    ai: null,
  };
  logs: LogLine[] = [];
  clips: ClipStore;
  channels = new Map<string, ChannelRunner>();
  private listeners = new Set<(event: AppEvent) => void>();
  private uploads: Record<Platform, number[]> = { youtube: [], tiktok: [] };
  private uploadQueue = Promise.resolve();
  // Uploads queued or running, counted per "<clip id>:<platform>", so the
  // panel's publish button shows what is really going on.
  private uploading = new Map<string, number>();

  constructor(config: Config) {
    this.config = config;
    const clipsDir = path.join(this.workDir, "clips");
    mkdirSync(clipsDir, { recursive: true });
    this.clips = new ClipStore(clipsDir);
    this.bench = { running: false, result: loadBench(this.workDir), error: null };
  }

  // Reads of viewers' clip lists, a few channels at a time; every channel
  // waits its turn, none is skipped.
  viewerRead = limiter(VIEWER_READS, Infinity);

  // The last measurement of this computer, and whether one is running now.
  bench: { running: boolean; result: Bench | null; error: string | null };

  // Measures the computer in the background; the panel shows the result.
  startBench() {
    if (!this.tools || !this.setup.ready) throw new Error("Программа ещё запускается");
    if (this.bench.running) throw new Error("Замер уже идёт");
    this.bench = { ...this.bench, running: true, error: null };
    this.changed();
    void runBench({
      ffmpeg: this.tools.ffmpeg,
      config: this.config,
      workDir: this.workDir,
      log: (msg) => this.log(null, msg),
      ensure: (model) => this.installWhisper(model),
      busy: () => [...this.channels.values()].some((c) => c.clipping !== null),
      recordingGbPerHour: () => {
        const rates = [...this.channels.values()].map((c) => c.recordingRate()).filter((r) => r !== null);
        return rates.length ? (rates.reduce((a, b) => a + b, 0) / rates.length) * 3600 / 2 ** 30 : null;
      },
    })
      .then(
        (measured) => {
          // With no channel live this time, the disk space measured before still holds.
          const result = keepRecordingRate(measured, this.bench.result);
          // The result is shown even when it can't be written down.
          this.bench = { running: false, result, error: null };
          try {
            saveBench(this.workDir, result);
            this.log(null, "Замер готов, результат в настройках");
          } catch (error) {
            this.log(null, `Замер готов, результат в настройках. Сохранить его на диск не удалось, после перезапуска он пропадёт: ${(error as Error).message}`);
          }
        },
        (error) => {
          this.bench = { ...this.bench, running: false, error: (error as Error).message };
          this.log(null, `Замер не удался: ${(error as Error).message}`);
        },
      )
      .finally(() => this.changed());
  }

  get workDir() {
    return path.resolve(root, this.config.workDir);
  }

  subscribe(listener: (event: AppEvent) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  changed() {
    for (const l of this.listeners) l({ type: "changed" });
  }

  log(channel: string | null, message: string) {
    const line = { time: Date.now(), channel, message };
    this.logs.push(line);
    if (this.logs.length > 500) this.logs.shift();
    const time = new Date(line.time).toLocaleTimeString("ru-RU");
    console.log(`${time}${channel ? ` [${channel}]` : ""} ${message}`);
    for (const l of this.listeners) l({ type: "log", line });
  }

  // Speech recognition failing silently gives clips without captions or a
  // title, cut blind; the panel shows it until it works again.
  speech(error: string | null) {
    const warning = error
      ? `Распознавание речи не работает, поэтому клипы выходят без субтитров и названия и режутся хуже. Причина: ${error.split("\n")[0].slice(0, 200)}`
      : null;
    if (warning === this.setup.warning) return;
    this.setup.warning = warning;
    if (warning) this.log(null, warning);
    this.changed();
  }

  // Whether LM Studio answers and with which model, shown in the panel so
  // "the model does nothing" can't happen silently.
  async checkAi() {
    const before = JSON.stringify(this.setup.ai);
    const status = this.config.ai.enabled ? await localStatus(this.config.ai) : null;
    if (JSON.stringify(status) === before) return;
    this.setup.ai = status;
    if (status) {
      // The built-in engine is fine without its model: it is downloaded when first needed.
      const model = status.model ?? "модель скачается, когда понадобится в первый раз";
      this.log(null, status.ok ? `Нейросеть подключена: ${model}` : `Нейросеть не работает: ${status.error}`);
    }
    this.changed();
  }

  private setStage(message: string) {
    this.setup.message = message;
    this.log(null, message);
    this.changed();
  }

  // Whether any clip could be transcribed with the current settings: the
  // same condition cutClip uses, over the common and every channel's own.
  needsSpeech() {
    const needs = (c: Config) => c.subtitles.enabled || c.clip.title || c.clip.smartCut || c.select.enabled;
    return needs(this.config) || this.config.channels.some((c) => needs(channelConfig(this.config, c)));
  }

  // One installation at a time: a second call finds the program in place.
  private whisperChain: Promise<unknown> = Promise.resolve();
  private installWhisper(model: Config["subtitles"]["model"]) {
    const result = this.whisperChain.then(() => ensureWhisper(model));
    this.whisperChain = result.catch(() => undefined);
    return result;
  }

  // Installs and checks speech recognition once; never rejects. A failure
  // is reported and the next call tries again.
  private speechReady: Promise<void> | null = null;
  private prepareSpeech() {
    this.speechReady ??= (async () => {
      const { subtitles } = this.config;
      try {
        await this.installWhisper(subtitles.model);
        await checkWhisper(subtitles);
        this.log(null, "Распознавание речи работает");
        this.speech(null);
      } catch (error) {
        this.speechReady = null;
        this.speech((error as Error).message);
      }
    })();
    return this.speechReady;
  }

  // After settings changed: speech recognition may be needed now.
  private ensureSpeech() {
    if (this.setup.ready && !this.speechReady && this.needsSpeech()) void this.prepareSpeech();
  }

  // Downloads what's missing (first run takes a few minutes), then starts
  // watching. The panel is already up meanwhile and shows the progress.
  async start() {
    try {
      // Segments left from the last run are useless and can be large. Done
      // here, not when the program is only being set up: by now the panel has
      // its port, so this is not a second copy wiping the recording of the
      // one already running.
      try {
        rmSync(path.join(this.workDir, "buffer"), { recursive: true, force: true });
      } catch (error) {
        this.log(null, `Не удалось убрать старую запись из папки buffer, она займёт место на диске: ${(error as Error).message}`);
      }
      // Parts of a clip the last run was closed in the middle of.
      sweepLeftovers(this.clips.dir);
      this.setStage("Проверяю ffmpeg и yt-dlp (в первый раз скачиваются)...");
      this.tools = await ensureTools();
      if (this.needsSpeech()) {
        this.setStage("Проверяю распознавание речи (в первый раз скачивается модель)...");
        await this.prepareSpeech();
      }
      this.setup.ready = true;
      this.setStage("Готово, слежу за каналами");
      void this.checkAi();
      setInterval(() => void this.checkAi(), 30_000).unref();
      for (const channel of this.config.channels) if (!channel.paused) this.startChannel(channel);
      this.resumeUploads();
    } catch (error) {
      this.setup.error = (error as Error).message;
      this.log(null, `Не удалось запуститься: ${this.setup.error}`);
      this.changed();
    }
  }

  private startChannel(channel: ChannelConfig) {
    if (!this.tools) return;
    const runner = new ChannelRunner(this, channel, this.tools);
    this.channels.set(runner.name, runner);
    this.changed();
  }

  addChannel(url: string) {
    url = url.trim();
    if (!/^https?:\/\//.test(url)) url = `https://${url}`;
    if (!validChannelUrl(url)) throw new Error("Это не похоже на ссылку на канал");
    const channel: ChannelConfig = { url };
    // The same page again, whatever the letter case or the mobile address;
    // another site with the same login is a different channel.
    const derived = channelName(channel);
    const same = this.config.channels.find((c) => sameChannel(c.url, url));
    if (same) throw new Error(`Канал ${channelName(same)} уже добавлен`);
    const name = uniqueChannelName(this.config.channels.map(channelName), channel);
    if (name !== derived) channel.name = name;
    this.config.channels.push(channel);
    // A Twitch channel may need a longer recording than there was so far.
    this.config.bufferMinutes = normalizeConfig(this.config).bufferMinutes;
    saveConfig(this.config);
    this.log(null, `Добавлен канал ${name}`);
    this.startChannel(channel);
    this.changed();
    return name;
  }

  removeChannel(name: string) {
    this.channels.get(name)?.stop();
    this.channels.delete(name);
    this.config.channels = this.config.channels.filter((c) => channelName(c) !== name);
    saveConfig(this.config);
    this.log(null, `Канал ${name} удалён`);
    this.changed();
  }

  // Stop: no recording, no clips, nothing downloaded until started again.
  setPaused(name: string, paused: boolean) {
    const channel = this.config.channels.find((c) => channelName(c) === name);
    if (!channel) throw new Error("Нет такого канала");
    if (paused) {
      channel.paused = true;
      this.channels.get(name)?.stop();
      this.channels.delete(name);
    } else {
      delete channel.paused;
      if (!this.channels.has(name)) this.startChannel(channel);
    }
    saveConfig(this.config);
    this.log(name, paused ? "остановлен: не записываю и не режу" : "запущен снова");
    this.changed();
  }

  private runner(name: string) {
    const runner = this.channels.get(name);
    if (runner) return runner;
    const paused = this.config.channels.some((c) => channelName(c) === name && c.paused);
    throw new Error(paused ? "Канал остановлен: нажмите «Запустить»" : "Нет такого канала");
  }

  clipNow(name: string) {
    return this.runner(name).manual();
  }

  async preview(name: string, out: string) {
    await this.runner(name).preview(out);
  }

  // Settings from the panel. Channels, folder and port aren't edited here.
  updateSettings(input: Record<string, unknown>) {
    const previousModel = this.config.subtitles.model;
    const next = normalizeConfig({
      ...input,
      channels: this.config.channels,
      workDir: this.config.workDir,
      panelPort: this.config.panelPort,
    });
    // Mutated in place: recorders and clips read this same object.
    Object.assign(this.config, next);
    for (const runner of this.channels.values()) runner.detector.setOptions(runner.config.detector);
    saveConfig(this.config);
    this.log(null, "Настройки сохранены");
    void this.checkAi();
    if (this.setup.ready && next.subtitles.model !== previousModel) {
      this.log(null, `Скачиваю модель распознавания ${next.subtitles.model}...`);
      this.installWhisper(next.subtitles.model).then(
        () => this.log(null, `Модель ${next.subtitles.model} готова`),
        (error) => this.log(null, `Не удалось скачать модель: ${(error as Error).message}`),
      );
    }
    this.ensureSpeech();
    this.changed();
  }

  // A streamer's own settings from the panel; replaces all of them, so a
  // setting left out goes back to the common value.
  updateChannelSettings(name: string, input: unknown) {
    const channel = this.config.channels.find((c) => channelName(c) === name);
    if (!channel) throw new Error("Нет такого канала");
    const settings = normalizeChannelSettings(input);
    if (Object.keys(settings).length) channel.settings = settings;
    else delete channel.settings;
    // Viewers' clips or longer clips for this streamer may need a longer recording.
    this.config.bufferMinutes = normalizeConfig(this.config).bufferMinutes;
    const runner = this.channels.get(name);
    runner?.detector.setOptions(runner.config.detector);
    saveConfig(this.config);
    this.log(name, "свои настройки сохранены");
    this.ensureSpeech();
    this.changed();
  }

  // Uploads go one at a time; automatic ones also respect the hourly limit
  // so a hype moment on several channels doesn't flood the account.
  // An automatic upload is remembered on the clip until it is done, so one
  // cut short by closing the program is queued again at the next start.
  // The chain never stays rejected: one failure must not block the rest.
  publish(id: string, platform: Platform, manual: boolean) {
    if (!manual) this.setPending(id, platform, true);
    const key = `${id}:${platform}`;
    this.uploading.set(key, (this.uploading.get(key) ?? 0) + 1);
    this.changed();
    this.uploadQueue = this.uploadQueue.then(async () => {
      const clip = this.clips.get(id);
      if (!clip) return;
      const youtube = platform === "youtube";
      if (youtube ? clip.youtubeId : clip.tiktokId) return;
      const label = youtube ? "YouTube" : "TikTok";
      const errorKey = youtube ? "publishError" : "tiktokError";
      const opts = this.config.publish[platform];
      const log = (m: string) => this.log(clip.channel, m);
      if (!(youtube ? youtubeCredentials() !== null : tiktokConnected())) {
        if (manual) this.clips.update(id, { [errorKey]: `${label} не подключён` });
        else log(`публикация в ${label} включена, но ${label} не подключён`);
        this.changed();
        return;
      }
      const uploads = this.uploads[platform];
      const hourAgo = Date.now() - 3_600_000;
      while (uploads.length && uploads[0] < hourAgo) uploads.shift();
      if (!manual && uploads.length >= opts.maxPerHour) {
        log(`${label}: лимит ${opts.maxPerHour} видео в час, этот клип не публикую`);
        return;
      }
      // A function replacer: a "$" in a title is text, not a replacement pattern.
      const values = { title: clip.title ?? `${clip.channel}: момент со стрима`, channel: clip.channel, url: clip.url };
      const fill = (s: string) => s.replace(/\{(title|channel|url)\}/g, (_, key: keyof typeof values) => values[key]);
      const file = path.join(this.clips.dir, clip.file);
      try {
        this.clips.update(id, { [errorKey]: undefined });
        this.changed();
        if (youtube) {
          const yt = this.config.publish.youtube;
          const { id: youtubeId, privacyStatus } = await uploadToYoutubeDetailed(file, {
            title: fill(yt.title),
            description: fill(yt.description),
            tags: yt.tags,
            privacy: yt.privacy,
          });
          this.clips.update(id, { youtubeId });
          // Google makes uploads from a project it hasn't checked private, whatever was asked for.
          const forced = privacyStatus && privacyStatus !== yt.privacy ? `. YouTube сам поставил доступ «${privacyStatus}» вместо «${yt.privacy}»: так бывает, пока проект в Google Cloud не проверен` : "";
          log(`опубликовано: https://youtube.com/shorts/${youtubeId} (${privacyStatus ?? yt.privacy})${forced}`);
        } else {
          const tt = this.config.publish.tiktok;
          const tiktokId = await uploadToTiktok(file, {
            title: fill(tt.title),
            privacy: tt.privacy,
            durationSeconds: clip.durationSeconds,
          });
          this.clips.update(id, { tiktokId });
          log(`опубликовано в TikTok (${tt.privacy === "SELF_ONLY" ? "видно только вам" : tt.privacy})`);
        }
        uploads.push(Date.now());
      } catch (error) {
        this.clips.update(id, { [errorKey]: (error as Error).message });
        log(`ошибка публикации в ${label}: ${(error as Error).message}`);
      }
      this.changed();
    })
      .finally(() => {
        const left = (this.uploading.get(key) ?? 1) - 1;
        if (left > 0) this.uploading.set(key, left);
        else this.uploading.delete(key);
        this.changed();
        this.setPending(id, platform, false);
      })
      .catch((error) => this.log(this.clips.get(id)?.channel ?? null, `ошибка в очереди загрузки: ${(error as Error).message}`));
  }

  private setPending(id: string, platform: Platform, on: boolean) {
    const clip = this.clips.get(id);
    const list = clip?.pending ?? [];
    if (!clip || list.includes(platform) === on) return;
    const next = on ? [...list, platform] : list.filter((p) => p !== platform);
    this.clips.update(id, { pending: next.length ? next : undefined });
  }

  // Uploads that were still waiting or running when the program closed.
  private resumeUploads() {
    for (const clip of [...this.clips.clips].reverse()) {
      for (const platform of clip.pending ?? []) {
        if (!this.config.publish[platform].enabled) {
          this.setPending(clip.id, platform, false);
          continue;
        }
        this.log(clip.channel, `${platform === "youtube" ? "YouTube" : "TikTok"}: клип не успел загрузиться до закрытия программы, загружаю снова`);
        this.publish(clip.id, platform, false);
      }
    }
  }

  deleteClip(id: string) {
    if (this.clips.remove(id)) this.changed();
  }

  // Settles when every channel has finished the clip it was making.
  async stop() {
    await Promise.all([...this.channels.values()].map((runner) => runner.stop()));
    stopBuiltin();
  }

  state() {
    return {
      setup: this.setup,
      channels: this.config.channels.map((c) => {
        const name = channelName(c);
        const status = this.channels.get(name)?.status() ?? {
          name,
          url: c.url,
          platform: new URL(c.url).hostname.replace(/^www\./, ""),
          state: c.paused ? "paused" : "starting",
          recordedSeconds: 0,
          chat: null,
          loudness: null,
          clipping: null,
          lastClipAt: null,
          detector: channelConfig(this.config, c).detector,
          counts: null,
          lastDecision: null,
        };
        return { ...status, settings: c.settings ?? {} };
      }),
      clips: this.clips.clips.map((c) => ({
        ...c,
        uploading: (["youtube", "tiktok"] as const).filter((p) => this.uploading.has(`${c.id}:${p}`)),
      })),
      youtube: {
        connected: youtubeCredentials() !== null,
        hasClient: Boolean(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET),
      },
      tiktok: {
        connected: tiktokConnected(),
        hasClient: Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET),
      },
      bench: {
        running: this.bench.running,
        at: this.bench.result?.at ?? null,
        lines: this.bench.result ? benchSummary(this.bench.result) : [],
        error: this.bench.error,
      },
    };
  }
}
