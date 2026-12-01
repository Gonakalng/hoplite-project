import path from "node:path";
import type { Segment } from "./recorder.ts";
import { run } from "./tools.ts";

// Blurred, zoomed copy of the stream fills the 9:16 frame behind the
// full-width original, the usual Shorts/TikTok layout for 16:9 footage.
const VERTICAL =
  "[0:v]split=2[a][b];" +
  "[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=20:2[bg];" +
  "[b]scale=1080:-2[fg];" +
  "[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[v]";

export async function cutClip(opts: {
  ffmpeg: string;
  segments: Segment[];
  from: number;
  to: number;
  out: string;
  vertical: boolean;
}) {
  const { segments } = opts;
  const offset = Math.max(0, (opts.from - segments[0].wallStart) / 1000);
  const duration = (opts.to - opts.from) / 1000;
  // Relative names keep the concat: list free of Windows drive letters.
  const input = "concat:" + segments.map((s) => path.basename(s.file)).join("|");
  const video = opts.vertical
    ? ["-filter_complex", VERTICAL, "-map", "[v]"]
    : ["-map", "0:v:0"];
  await run(
    opts.ffmpeg,
    [
      "-hide_banner", "-loglevel", "error", "-y",
      "-i", input,
      "-ss", offset.toFixed(2),
      "-t", duration.toFixed(2),
      ...video,
      "-map", "0:a:0?",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "160k",
      "-movflags", "+faststart",
      opts.out,
    ],
    { cwd: path.dirname(segments[0].file) },
  );
}
