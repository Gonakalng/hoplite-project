import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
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
      { allowFailure: true },
    ).catch((error: Error) => {
      this.log(`yt-dlp не запустился: ${error.message}`);
      return null;
    });
    if (!result) return null;
    const { code, stdout, stderr } = result;
    if (code !== 0) {
      if (!/not currently live|offline|is not live|will begin|Premieres/i.test(stderr)) {
        this.log(`yt-dlp: ${stderr.trim().split("\n").pop()}`);
      }
      return null;
    }
    // Separate video and audio URLs (YouTube) come back on two lines.
    return stdout.toString().trim().split("\n")[0] || null;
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
    return () => this.holds.delete(hold);
  }

  async run(signal: AbortSignal) {
    let waitingLogged = false;
    while (!signal.aborted) {
      const url = await this.streamUrl();
      // The channel may have been removed while yt-dlp was looking it up.
      if (signal.aborted) break;
      this.offline = !url;
      if (!url) {
        if (!waitingLogged) this.log("стрим не идёт, жду (проверяю раз в минуту)");
        waitingLogged = true;
        await sleep(60_000, signal);
        continue;
      }
      waitingLogged = false;
      const session = ++this.session;
      this.log(`стрим идёт, записываю (сеанс ${session})`);
      const stalled = await this.record(url, session, signal);
      this.live = false;
      if (!signal.aborted) {
        if (!stalled) this.log("поток оборвался, переподключаюсь");
        await sleep(5_000, signal);
      }
    }
  }

  // Resolves with true when ffmpeg was stopped because the stream stalled.
  private async record(url: string, session: number, signal: AbortSignal): Promise<boolean> {
    const list = path.join(this.dir, `s${session}.csv`);
    rmSync(list, { force: true });
    const child = spawn(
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

    let seen = 0;
    let stalled = false;
    let lastSegmentAt = Date.now();
    const poll = setInterval(() => {
      if (!stalled && Date.now() - lastSegmentAt > STALL_MS) {
        stalled = true;
        this.log("поток завис, переподключаюсь");
        stop();
      }
      if (!existsSync(list)) return;
      const lines = readFileSync(list, "utf8").split("\n").filter(Boolean);
      for (const line of lines.slice(seen)) {
        const [name, start, end] = line.split(",");
        const now = Date.now();
        const segment: Segment = {
          file: path.join(this.dir, name),
          session,
          wallStart: now - (Number(end) - Number(start)) * 1000,
          wallEnd: now,
        };
        lastSegmentAt = now;
        this.live = true;
        this.segments.push(segment);
        this.onSegment(segment);
      }
      seen = lines.length;
      this.prune();
    }, 500);

    await exited;
    clearInterval(poll);
    clearTimeout(killTimer);
    signal.removeEventListener("abort", stop);
    if (stderr.trim() && !signal.aborted && !failed) this.log(`ffmpeg: ${stderr.trim().split("\n").pop()}`);
    return stalled;
  }

  private prune() {
    const cutoff = Date.now() - this.config.bufferMinutes * 60_000;
    const held = Math.min(Infinity, ...[...this.holds].map((h) => h.since));
    while (this.segments.length && this.segments[0].wallEnd < cutoff && this.segments[0].wallEnd <= held) {
      rmSync(this.segments.shift()!.file, { force: true });
    }
  }
}

export async function meanVolume(ffmpeg: string, file: string): Promise<number> {
  const { stderr } = await run(
    ffmpeg,
    ["-hide_banner", "-nostats", "-i", file, "-map", "0:a:0", "-af", "volumedetect", "-f", "null", "-"],
    { allowFailure: true },
  );
  const match = /mean_volume: (-?[\d.]+) dB/.exec(stderr);
  return match ? Number(match[1]) : NaN;
}
