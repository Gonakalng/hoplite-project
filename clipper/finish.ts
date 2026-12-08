// Second pass over a cut clip: dead air out, a punch-in on the peak, and the
// banner before everything.
//
// Each part is encoded on its own with identical settings and the parts are
// joined without re-encoding: one filter graph with several parts holds the
// whole clip in memory while the first part plays (gigabytes at 1080x1920).
import { readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { OUT_H, OUT_W } from "./layout.ts";
import { mapTime } from "./story.ts";
import { run } from "./tools.ts";

const isVideo = (file: string) => /\.(mp4|webm|mov)$/i.test(file);

// Cleanup must never fail a clip that is done: on Windows an antivirus holding
// the file makes the delete throw EBUSY or EPERM.
export function removeQuietly(file: string) {
  try {
    rmSync(file, { force: true });
  } catch {
    // A leftover; sweepLeftovers takes it at the next start.
  }
}

// Parts of a clip being finished: `.<clip>.banner.mp4`, `.<clip>.main.mp4`, `.<clip>.parts.txt`.
const LEFTOVER = /^\..+\.(?:banner\.mp4|main\.mp4|parts\.txt)$/;

// Closing the program mid-clip leaves those parts behind. Call it at start-up,
// when no clip is being finished.
export function sweepLeftovers(clipsDir: string): void {
  let entries;
  try {
    entries = readdirSync(clipsDir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isFile() && LEFTOVER.test(entry.name)) removeQuietly(path.join(clipsDir, entry.name));
  }
}

// Nothing here may run forever: a hung ffmpeg would keep a channel on "making a clip".
export const PROBE_MS = 60_000;
export const ENCODE_MS = 10 * 60_000;

// Whether ffmpeg can read a frame from the file. Asked once before a picture
// is looped: `-loop 1` on a damaged file never ends.
export async function decodes(ffmpeg: string, file: string) {
  const { code, stdout } = await run(
    ffmpeg,
    ["-hide_banner", "-loglevel", "error", "-i", file, "-frames:v", "1", "-vf", "scale=16:16", "-pix_fmt", "gray", "-f", "rawvideo", "pipe:1"],
    { allowFailure: true, timeoutMs: 20_000 },
  );
  // A file cut off before its first picture still exits cleanly, with no frame.
  return code === 0 && stdout.length > 0;
}

// Duration and whether there is sound, from ffmpeg's description of a file.
export async function probe(ffmpeg: string, file: string, cwd?: string) {
  const { stderr } = await run(ffmpeg, ["-hide_banner", "-i", file], { cwd, allowFailure: true, timeoutMs: PROBE_MS });
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr);
  return {
    seconds: m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : NaN,
    audio: /Stream #.*Audio:/.test(stderr),
    video: /Stream #.*Video:/.test(stderr),
  };
}

const VF = "fps=30,format=yuv420p,setsar=1";
const AF = "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo";
// Identical for every part, so they join without re-encoding.
const ENCODE = [
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30",
  "-video_track_timescale", "15360",
  "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
];

const silence = (seconds: number) => ["-f", "lavfi", "-t", seconds.toFixed(2), "-i", "anullsrc=r=48000:cl=stereo"];

// A quick push-in on the frame between `from` and `to` seconds, from `input`
// to `output` labels. A zoomed copy is laid over the frame for that stretch:
// zoompan does the same but balloons to gigabytes after a seek.
const punch = (on: boolean, input: string, output: string, from: number, to: number) =>
  on
    ? `${input}split[pa${output}][pb${output}];` +
      `[pb${output}]scale=${Math.round((OUT_W * 1.12) / 2) * 2}:${Math.round((OUT_H * 1.12) / 2) * 2},crop=${OUT_W}:${OUT_H}[pz${output}];` +
      `[pa${output}][pz${output}]overlay=enable='between(t,${from.toFixed(2)},${to.toFixed(2)})'[${output}]`
    : `${input}null[${output}]`;

export async function finishClip(opts: {
  ffmpeg: string;
  body: string;
  out: string;
  keep: [number, number][];
  peakMs: number;
  punch: boolean;
  banner: string | null;
  bannerSeconds: number;
  log: (msg: string) => void;
}) {
  const { ffmpeg } = opts;
  const dir = path.dirname(opts.out);
  const base = path.join(dir, `.${path.basename(opts.out, ".mp4")}`);
  const encode = (args: string[], file: string) =>
    run(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", ...args, ...ENCODE, file], { timeoutMs: ENCODE_MS });

  const info = await probe(ffmpeg, opts.body);
  const bodyLen = Number.isFinite(info.seconds) ? info.seconds : opts.keep.at(-1)![1] / 1000;
  const keep = opts.keep
    .map(([a, b]) => [Math.max(0, a / 1000), Math.min(bodyLen, b / 1000)] as [number, number])
    .filter(([a, b]) => b - a > 0.2);
  const mainLen = keep.reduce((n, [a, b]) => n + b - a, 0);
  const peak = Math.min(mainLen - 0.5, mapTime(keep.map(([a, b]) => [a * 1000, b * 1000]), opts.peakMs) / 1000);
  const parts: string[] = [];

  try {
    if (opts.banner) {
      const b = await probe(ffmpeg, opts.banner);
      const video = isVideo(opts.banner);
      const seconds = video && Number.isFinite(b.seconds) ? Math.min(opts.bannerSeconds, b.seconds) : opts.bannerSeconds;
      const sound = video && b.audio;
      const file = `${base}.banner.mp4`;
      parts.push(file);
      // Any shape fits whole over a blurred copy of itself, then flashes into the clip.
      await encode(
        [
          ...(video ? [] : ["-loop", "1"]), "-t", seconds.toFixed(2), "-i", opts.banner,
          ...(sound ? [] : silence(seconds)),
          "-filter_complex",
          "[0:v]split=2[a][b];" +
            `[a]scale=${OUT_W}:${OUT_H}:force_original_aspect_ratio=increase,crop=${OUT_W}:${OUT_H},boxblur=20:2[bg];` +
            `[b]scale=${OUT_W}:${OUT_H}:force_original_aspect_ratio=decrease:force_divisible_by=2[fg];` +
            // No fade-in: the first frame is the thumbnail on TikTok and Shorts.
            // tpad: a banner cut short still fills its time, so the parts stay in step.
            `[bg][fg]overlay=(W-w)/2:(H-h)/2,${VF},tpad=stop_mode=clone:stop_duration=${seconds.toFixed(2)},trim=duration=${seconds.toFixed(2)},` +
            `fade=t=out:st=${Math.max(0, seconds - 0.2).toFixed(2)}:d=0.2:color=white[v];` +
            `[${sound ? 0 : 1}:a]${AF},apad,atrim=duration=${seconds.toFixed(2)}[a]`,
          "-map", "[v]", "-map", "[a]",
        ],
        file,
      );
      opts.log(`баннер в начале: ${seconds.toFixed(1)} с`);
    }

    const file = `${base}.main.mp4`;
    parts.push(file);
    const n = keep.length;
    const src = info.audio ? "0:a" : "1:a";
    const chains: string[] = n > 1
      ? [`[0:v]split=${n}${keep.map((_, i) => `[sv${i}]`).join("")}`, `[${src}]asplit=${n}${keep.map((_, i) => `[sa${i}]`).join("")}`]
      : [];
    keep.forEach(([a, b], i) => {
      const [v, au] = n > 1 ? [`[sv${i}]`, `[sa${i}]`] : ["[0:v]", `[${src}]`];
      chains.push(
        `${v}trim=${a.toFixed(3)}:${b.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`,
        `${au}atrim=${a.toFixed(3)}:${b.toFixed(3)},asetpts=PTS-STARTPTS,${AF}[a${i}]`,
      );
    });
    const joined = n > 1 ? `${keep.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${n}:v=1:a=1[jv][ja];` : "";
    const [jv, ja] = n > 1 ? ["[jv]", "[ja]"] : ["[v0]", "[a0]"];
    await encode(
      [
        "-i", opts.body,
        ...(info.audio ? [] : silence(bodyLen)),
        "-filter_complex",
        `${chains.join(";")};${joined}` +
          `${jv}${VF}[m0];${punch(opts.punch, "[m0]", "v", peak - 0.3, peak + 1.6)};` +
          `${ja}anull[a]`,
        "-map", "[v]", "-map", "[a]",
      ],
      file,
    );

    const list = `${base}.parts.txt`;
    writeFileSync(list, parts.map((p) => `file '${path.basename(p)}'`).join("\n") + "\n");
    parts.push(list);
    await run(
      ffmpeg,
      ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", path.basename(list), "-c", "copy", "-movflags", "+faststart", path.basename(opts.out)],
      { cwd: dir, timeoutMs: ENCODE_MS },
    );
    const done = await probe(ffmpeg, opts.out);
    if (!done.video || !done.audio || !(done.seconds > mainLen - 0.5)) throw new Error("склеенный клип получился неполным");
    return done.seconds;
  } catch (error) {
    rmSync(opts.out, { force: true });
    throw error;
  } finally {
    for (const p of parts) rmSync(p, { force: true });
  }
}
