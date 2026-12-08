import { type ChildProcess, spawn } from "node:child_process";
import { closeSync, openSync, readSync, rmSync, statSync } from "node:fs";
import { availableParallelism } from "node:os";
import path from "node:path";
import type { Config } from "./config.ts";
import { run, type Tools } from "./tools.ts";

export type Segment = {
  file: string;
  // Increments on every reconnect; ffmpeg timestamps restart with it, so a
  // clip never mixes segments from different sessions.
  session: number;
  // Wall-clock time we received it, which is what chat timestamps line up with.
  wallStart: number;
  wallEnd: number;
};

export const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });

// ffmpeg that has produced no segment for this long is stuck on the network.
const STALL_MS = 30_000;
// How long ffmpeg gets to finish after "q" before it is killed.
const STOP_GRACE_MS = 5_000;
const RECONNECT_MS = 5_000;
const MAX_RECONNECT_MS = 60_000;
// A session shorter than this counts as a quick failure.
const HEALTHY_SESSION_MS = 60_000;

// Wait before reconnecting: the usual one after a session that lasted, and
// doubling after quick failures so a broken stream is not hammered forever.
export function reconnectDelay(previousMs: number, sessionMs: number) {
  if (sessionMs >= HEALTHY_SESSION_MS || previousMs === 0) return RECONNECT_MS;
  return Math.min(previousMs * 2, MAX_RECONNECT_MS);
}

// yt-dlp returns separate video and audio URLs (YouTube) on two lines; the
// first one is used. Windows line endings must not stay in the URL.
export function firstUrl(stdout: string) {
  return stdout.trim().split(/\r?\n/)[0].trim() || null;
}

// ffmpeg children must not outlive the program, whatever ends it.
const children = new Set<ChildProcess>();

export function trackChild<T extends ChildProcess>(child: T): T {
  children.add(child);
  const forget = () => children.delete(child);
  child.once("exit", forget);
  child.once("error", forget);
  return child;
}

export function killTrackedChildren() {
  for (const child of children) child.kill();
}

process.on("exit", killTrackedChildren);

// Reads the complete lines appended to `file` after byte `offset`. A last
// line without its newline is still being written and is left for the next call.
export function readNewLines(file: string, offset: number) {
  const none = { lines: [] as string[], offset };
  let fd: number | undefined;
  try {
    const size = statSync(file).size;
    if (size <= offset) return none;
    fd = openSync(file, "r");
    const chunk = Buffer.alloc(size - offset);
    const read = readSync(fd, chunk, 0, chunk.length, offset);
    const end = chunk.subarray(0, read).lastIndexOf(0x0a);
    if (end < 0) return none;
    return {
      lines: chunk.subarray(0, end).toString("utf8").split(/\r?\n/).filter(Boolean),
      offset: offset + end + 1,
    };
  } catch {
    // Missing before ffmpeg creates it, or locked for a moment on Windows.
    return none;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

// Turns "name,start,end" rows into segments. Rows found in one poll are laid
// out back to back, so their wall times never overlap: the newest ends at
// `now` and each earlier one ends where the next one starts.
export function layoutSegments(lines: string[], dir: string, session: number, now: number) {
  const segments: Segment[] = [];
  let wallEnd = now;
  for (let i = lines.length - 1; i >= 0; i--) {
    const [name, start, end] = lines[i].split(",");
    const seconds = Number(end) - Number(start);
    if (!name || !Number.isFinite(seconds)) continue;
    const wallStart = wallEnd - seconds * 1000;
    segments.unshift({ file: path.join(dir, name), session, wallStart, wallEnd });
    wallEnd = wallStart;
  }
  return segments;
}

// Keeps the last few minutes of a live stream on disk as short .ts segments,
// reconnecting whenever the stream drops or goes offline.
export class Recorder {
  segments: Segment[] = [];
  live = false;
  // True while the channel is offline and we wait for it to go live.
  offline = false;
  // Session being recorded now (0 before the first).
  session = 0;
  private holds = new Set<{ since: number }>();
  private stallMs = STALL_MS;
  // Files that could not be deleted (locked by antivirus or the indexer on
  // Windows); tried again on the next prune.
  private locked = new Set<string>();

  private url: string;
  private dir: string;
  private tools: Tools;
  private config: Config;
  private log: (msg: string) => void;
  private onSegment: (segment: Segment) => void;

  constructor(
    url: string,
    dir: string,
    tools: Tools,
    config: Config,
    log: (msg: string) => void,
    onSegment: (segment: Segment) => void,
  ) {
    this.url = url;
    this.dir = dir;
    this.tools = tools;
    this.config = config;
    this.log = log;
    this.onSegment = onSegment;
  }

  private async streamUrl(): Promise<string | null> {
    // run() rejects when the program can't even be started.
    const result = await run(
      this.tools.ytDlp,
      ["-g", "--no-warnings", "-f", this.config.quality, this.url],
      { allowFailure: true, timeoutMs: 60_000 },
    ).catch((error: Error) => {
      this.log(`yt-dlp не запустился: ${error.message}`);
      return null;
    });
    if (!result) return null;
    const { code, stdout, stderr } = result;
    if (code !== 0) {
      if (!/not currently live|offline|is not live|will begin|Premieres/i.test(stderr)) {
        // A yt-dlp killed on timeout leaves no message.
        this.log(`yt-dlp: ${stderr.trim().split("\n").pop() || "не ответил за минуту"}`);
      }
      return null;
    }
    return firstUrl(stdout.toString());
  }

  // Whether the session can still get new segments.
  growing(session: number) {
    return this.live && this.session === session;
  }

  // Keeps every segment that ends after `sinceWallMs` on disk, however old,
  // until the returned function is called.
  hold(sinceWallMs: number) {
    const hold = { since: sinceWallMs };
    this.holds.add(hold);
    return () => {
      const had = this.holds.delete(hold);
      this.prune();
      return had;
    };
  }

  async run(signal: AbortSignal) {
    let waitingLogged = false;
    let reconnectMs = 0;
    // The address the stream is being read from. It is used again after a
    // break: asking for a new one starts a new viewing, and Twitch may open
    // every viewing with half a minute of ads, at the end of which ffmpeg
    // stops writing. A channel like that would never get past the ads; the
    // same address carries on from where the stream is now.
    let url: string | null = null;
    while (!signal.aborted) {
      url ??= await this.streamUrl();
      // The channel may have been removed while yt-dlp was looking it up.
      if (signal.aborted) break;
      this.offline = !url;
      if (!url) {
        if (!waitingLogged) this.log("стрим не идёт, жду (проверяю раз в минуту)");
        waitingLogged = true;
        // The last buffer is kept for bufferMinutes, as during the stream, and no longer.
        this.prune();
        await sleep(60_000, signal);
        continue;
      }
      waitingLogged = false;
      const session = ++this.session;
      this.log(`стрим идёт, записываю (сеанс ${session})`);
      const startedAt = Date.now();
      const before = this.recorded;
      const stalled = await this.record(url, session, signal);
      this.live = false;
      // An address that gave nothing is used up: the stream ended or the address expired.
      if (this.recorded === before) url = null;
      if (!signal.aborted) {
        if (!stalled) this.log("поток оборвался, переподключаюсь");
        reconnectMs = reconnectDelay(reconnectMs, Date.now() - startedAt);
        await sleep(reconnectMs * this.waitScale, signal);
      }
    }
  }
  // Segments recorded since the program started.
  private recorded = 0;
  // Tests shorten the pause between sessions.
  private waitScale = 1;

  // Resolves with true when ffmpeg was stopped because the stream stalled.
  private async record(url: string, session: number, signal: AbortSignal): Promise<boolean> {
    const list = path.join(this.dir, `s${session}.csv`);
    rmSync(list, { force: true });
    const child = trackChild(
      spawn(
        this.tools.ffmpeg,
        [
          "-hide_banner",
          "-loglevel", "error",
          "-i", url,
          "-map", "0:v:0?",
          "-map", "0:a:0?",
          "-c", "copy",
          "-f", "segment",
          "-segment_time", String(this.config.segmentSeconds),
          "-segment_list", list,
          "-segment_list_type", "csv",
          path.join(this.dir, `s${session}_%06d.ts`),
        ],
        { windowsHide: true, stdio: ["pipe", "ignore", "pipe"] },
      ),
    );
    let stderr = "";
    child.stderr.on("data", (d) => (stderr = (stderr + d).slice(-2000)));
    // ffmpeg blocked on the network may never read "q", so it gets killed
    // if it is still there after a few seconds.
    let killTimer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      child.stdin.write("q");
      killTimer ??= setTimeout(() => child.kill("SIGKILL"), STOP_GRACE_MS);
    };
    // A dead ffmpeg makes the write fail; that is not an error here.
    child.stdin.on("error", () => {});
    let failed = false;
    const exited = new Promise<void>((resolve) => {
      child.on("exit", () => resolve());
      child.on("error", (error) => {
        failed = true;
        this.log(`не удалось запустить ffmpeg: ${error.message}`);
        resolve();
      });
    });
    signal.addEventListener("abort", stop);

    let offset = 0;
    let stalled = false;
    let lastSegmentAt = Date.now();
    const collect = () => {
      const read = readNewLines(list, offset);
      offset = read.offset;
      const now = Date.now();
      const found = layoutSegments(read.lines, this.dir, session, now);
      if (found.length) lastSegmentAt = now;
      for (const segment of found) {
        this.live = true;
        this.recorded++;
        this.segments.push(segment);
        this.onSegment(segment);
      }
    };
    // The list is read before the stall check: after a long pause of this
    // program a healthy ffmpeg has fresh segments waiting and is not stuck.
    const poll = setInterval(() => {
      collect();
      if (!stalled && Date.now() - lastSegmentAt > this.stallMs) {
        stalled = true;
        this.log("поток завис, переподключаюсь");
        stop();
      }
      this.prune();
    }, 500);

    await exited;
    clearInterval(poll);
    // ffmpeg closes its last segment on the way out.
    collect();
    clearTimeout(killTimer);
    signal.removeEventListener("abort", stop);
    if (stderr.trim() && !signal.aborted && !failed) this.log(`ffmpeg: ${stderr.trim().split("\n").pop()}`);
    return stalled;
  }

  private remove(file: string) {
    try {
      rmSync(file, { force: true });
      this.locked.delete(file);
    } catch {
      this.locked.add(file);
    }
  }

  private prune() {
    for (const file of [...this.locked]) this.remove(file);
    const cutoff = Date.now() - this.config.bufferMinutes * 60_000;
    const held = Math.min(Infinity, ...[...this.holds].map((h) => h.since));
    while (this.segments.length && this.segments[0].wallEnd < cutoff && this.segments[0].wallEnd <= held) {
      this.remove(this.segments.shift()!.file);
    }
  }
}

// Runs at most `slots` tasks at once. When more than `maxWaiting` are already
// in line, a new one is not run and `skipped` is returned instead.
export function limiter(slots: number, maxWaiting: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async function limited<T>(task: () => Promise<T>, skipped: T): Promise<T> {
    if (running >= slots) {
      if (waiting.length >= maxWaiting) return skipped;
      // The finishing task hands its slot over, so `running` stays as it is.
      await new Promise<void>((resolve) => waiting.push(resolve));
    } else {
      running++;
    }
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

// Loudness is only a hint for the detector, so when the machine is busy
// (whisper, encoding) a measurement is skipped rather than queued without
// bound: 25 channels would otherwise pile up about 12 ffmpeg runs a second.
const VOLUME_TIMEOUT_MS = 20_000;
const VOLUME_WAITING_MAX = 50;
const limitedVolume = limiter(Math.max(2, Math.floor(availableParallelism() / 2)), VOLUME_WAITING_MAX);

export function meanVolume(ffmpeg: string, file: string): Promise<number> {
  return limitedVolume(async () => {
    const { stderr } = await run(
      ffmpeg,
      ["-hide_banner", "-nostats", "-i", file, "-map", "0:a:0", "-af", "volumedetect", "-f", "null", "-"],
      { allowFailure: true, timeoutMs: VOLUME_TIMEOUT_MS },
    );
    const match = /mean_volume: (-?[\d.]+) dB/.exec(stderr);
    return match ? Number(match[1]) : NaN;
  }, NaN);
}
