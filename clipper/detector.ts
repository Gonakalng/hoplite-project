import type { Config } from "./config.ts";

// `past`: reported after the moment was over, so it can't still be going on.
export type Trigger = { at: number; reason: string; past?: boolean };

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

// Finds moments worth clipping from two signals: chat suddenly getting much
// busier than usual, and the stream suddenly getting much louder than usual.
// Time is passed in so the logic can be tested without waiting.
export class HighlightDetector {
  // Messages still inside the chat window, for counting who reacted.
  private chatRecent: { second: number; user: string; weight: number; text: string }[] = [];
  private anonymous = 0;
  private chatHistory: number[] = [];
  private chatStartedAt: number | null = null;
  private loudness: number[] = [];
  private lastTrigger = -Infinity;
  // When the moments of the last hour were, so one reported late isn't taken twice.
  private taken: number[] = [];
  // Since when chat / sound have been above the bar without a break.
  private chatHotSince: number | null = null;
  private loudSince: number | null = null;
  // Last time either was above the bar, so a clip can run on while the
  // moment lasts.
  lastHotAt = -Infinity;
  private keywords: string[];
  private opts: Config["detector"];
  private segmentSeconds: number;

  constructor(opts: Config["detector"], segmentSeconds: number) {
    this.opts = opts;
    this.segmentSeconds = segmentSeconds;
    this.keywords = opts.chat.keywords.map((k) => k.toLowerCase());
  }

  // New settings from the panel; what was learned about the stream stays.
  setOptions(opts: Config["detector"]) {
    this.opts = opts;
    this.keywords = opts.chat.keywords.map((k) => k.toLowerCase());
  }

  // Last measured values, for the panel.
  stats = { chat: 0, chatUsual: 0, loudness: NaN, loudnessUsual: NaN };

  // A new recording session starts, `gapMs` after the last segment of the
  // previous one (Infinity for the first). The moment in progress never
  // continues across it; after a long gap the old stream's "normal" is
  // forgotten too. Logs and the cooldown stay.
  startSession(gapMs: number) {
    this.chatHotSince = null;
    this.loudSince = null;
    this.lastHotAt = -Infinity;
    if (gapMs <= HighlightDetector.NEW_STREAM_GAP_MS) return;
    this.loudness = [];
    this.chatHistory = [];
    this.chatStartedAt = null;
    this.stats = { chat: 0, chatUsual: 0, loudness: NaN, loudnessUsual: NaN };
  }
  private static readonly NEW_STREAM_GAP_MS = 2 * 60_000;

  // What chat said and how loud the stream was, for editing and naming
  // clips. Kept a little longer than the recording buffer can reach.
  readonly chatLog: { at: number; text: string }[] = [];
  readonly loudLog: { at: number; db: number }[] = [];
  private static readonly KEEP_MS = 65 * 60_000;

  private prune<T extends { at: number }>(log: T[], now: number) {
    while (log.length && log[0].at < now - HighlightDetector.KEEP_MS) log.shift();
  }

  addChatMessage(text: string, at: number, user?: string) {
    // Bot commands ("!уволен", "!song") are spam from one viewer, not a reaction.
    if (text.trimStart().startsWith("!")) return;
    this.chatLog.push({ at, text: text.slice(0, 200) });
    this.prune(this.chatLog, at);
    const lower = text.toLowerCase();
    const norm = lower.replace(/[^\p{L}\p{N}]/gu, "");
    // A long pasted text repeated by others is a copypasta, not a reaction.
    const pasta = norm.length >= 40 && this.chatRecent.some((m) => m.text === norm);
    // A message with a reaction keyword counts double.
    const weight = pasta ? 0.25 : this.keywords.some((k) => lower.includes(k)) ? 2 : 1;
    const second = Math.floor(at / 1000);
    this.chatRecent.push({ second, user: user ?? `#${this.anonymous++}`, weight, text: norm });
  }

  // Drops messages that left the window. Call once a second even while
  // nothing is being watched, or they pile up.
  trimChat(now: number) {
    const nowSecond = Math.floor(now / 1000);
    this.chatRecent = this.chatRecent.filter((m) => m.second > nowSecond - this.opts.chat.windowSeconds);
  }

  // Call once a second.
  tickChat(now: number): Trigger | null {
    const { chat } = this.opts;
    if (!chat.enabled) return null;
    this.chatStartedAt ??= now;
    const nowSecond = Math.floor(now / 1000);
    this.trimChat(now);
    // One viewer spamming is not the whole chat reacting: each viewer counts
    // for at most two messages per window.
    const perUser = new Map<string, number>();
    for (const m of this.chatRecent) {
      if (m.second <= nowSecond) perUser.set(m.user, (perUser.get(m.user) ?? 0) + m.weight);
    }
    let window = 0;
    for (const w of perUser.values()) window += Math.min(2, w);
    const baseline = this.chatHistory.length
      ? this.chatHistory.reduce((a, b) => a + b, 0) / this.chatHistory.length
      : 0;
    this.stats.chat = window;
    this.stats.chatUsual = baseline;
    this.chatHistory.push(window);
    if (this.chatHistory.length > chat.baselineSeconds) this.chatHistory.shift();

    if (now - this.chatStartedAt < chat.warmupSeconds * 1000) return null;
    if (window < chat.minMessages || window < baseline * chat.multiplier) {
      this.chatHotSince = null;
      return null;
    }
    this.lastHotAt = now;
    this.chatHotSince ??= now;
    // The window already spans several seconds, so the surge counts from
    // the first second it was over the bar.
    if (now - this.chatHotSince < this.opts.sustainSeconds * 1000) return null;
    return this.fire(
      this.chatHotSince,
      `чат: ${window} сообщений за ${chat.windowSeconds} с (обычно ${baseline.toFixed(1)})`,
    );
  }

  // Mean loudness of one finished segment, in dB.
  addLoudness(meanDb: number, at: number): Trigger | null {
    const { audio } = this.opts;
    if (Number.isFinite(meanDb)) {
      this.loudLog.push({ at, db: meanDb });
      this.prune(this.loudLog, at);
    }
    if (!audio.enabled || !Number.isFinite(meanDb)) return null;
    const needed = Math.max(3, Math.round(audio.baselineSeconds / this.segmentSeconds));
    // Median, so a few silent or very loud segments don't skew "normal".
    const baseline = median(this.loudness);
    const ready = this.loudness.length >= needed;
    this.stats.loudness = meanDb;
    this.stats.loudnessUsual = this.loudness.length ? baseline : NaN;
    this.loudness.push(meanDb);
    if (this.loudness.length > needed) this.loudness.shift();

    if (!ready || meanDb - baseline < audio.thresholdDb) {
      this.loudSince = null;
      return null;
    }
    this.lastHotAt = at;
    // `at` is the segment's middle; the loud stretch began half a segment earlier.
    this.loudSince ??= at - (this.segmentSeconds * 1000) / 2;
    if (at + (this.segmentSeconds * 1000) / 2 - this.loudSince < this.opts.sustainSeconds * 1000) return null;
    return this.fire(
      this.loudSince,
      `звук: ${meanDb.toFixed(1)} дБ (обычно ${baseline.toFixed(1)} дБ)`,
    );
  }

  // No new moments start before `until`: the clip being made covers them.
  holdUntil(until: number) {
    this.lastTrigger = Math.max(this.lastTrigger, until - this.opts.cooldownSeconds * 1000);
  }

  manual(now: number): Trigger {
    this.take(now);
    return { at: now, reason: "вручную" };
  }

  // Whether a moment within the cooldown of `at`, before or after it, was
  // already taken.
  isTaken(at: number) {
    const cooldown = this.opts.cooldownSeconds * 1000;
    return this.taken.some((t) => Math.abs(at - t) < cooldown);
  }

  // A moment someone else noticed (viewers clipped it), reported a while
  // after it happened: new only when none was taken around it.
  external(at: number, reason: string): Trigger | null {
    if (this.isTaken(at)) return null;
    this.take(at);
    return { at, reason, past: true };
  }

  private fire(at: number, reason: string): Trigger | null {
    if (at - this.lastTrigger < this.opts.cooldownSeconds * 1000) return null;
    this.take(at);
    return { at, reason };
  }

  private take(at: number) {
    this.lastTrigger = Math.max(this.lastTrigger, at);
    this.taken = this.taken.filter((t) => t > this.lastTrigger - HighlightDetector.KEEP_MS);
    this.taken.push(at);
  }
}
