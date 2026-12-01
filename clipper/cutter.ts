import { copyFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import type { Config } from "./config.ts";
import { facesInClip, findWebcamFaces, findWebcamRect, findWebcamRectByMotion, mergeRects, motionMap } from "./face.ts";
import { chooseLayout, type Layout, layoutFilter, OUT_H, titleY } from "./layout.ts";
import type { Segment } from "./recorder.ts";
import { captionsToAss, fontsDir, momentTitle, transcribeClip, writeAss } from "./subtitles.ts";
import { run } from "./tools.ts";

// Transcription is CPU-heavy; with several channels clipping at once, running
// them in parallel only makes every clip slower.
let whisperQueue: Promise<unknown> = Promise.resolve();
const queued = <T>(task: () => Promise<T>) => {
  const result = whisperQueue.then(task);
  whisperQueue = result.catch(() => undefined);
  return result;
};

export async function cutClip(opts: {
  ffmpeg: string;
  segments: Segment[];
  // Everything recorded in this session, to tell the still webcam from the game.
  history: Segment[];
  from: number;
  to: number;
  // When the moment happened (wall clock), for picking its name.
  at: number;
  out: string;
  config: Config;
  log: (msg: string) => void;
}) {
  const { segments, config, log } = opts;
  // ffmpeg runs inside the buffer folder and gets relative names: the concat:
  // protocol and the ass filter both break on Windows drive letters.
  const cwd = path.dirname(segments[0].file);
  const offset = Math.max(0, (opts.from - segments[0].wallStart) / 1000);
  const duration = (opts.to - opts.from) / 1000;
  const input = "concat:" + segments.map((s) => path.basename(s.file)).join("|");
  const base = path.basename(opts.out, ".mp4");

  let layout: Layout = { kind: "blur" };
  if (config.clip.layout === "auto") {
    try {
      const { frames, aspect, pictures } = await facesInClip({ ffmpeg: opts.ffmpeg, cwd, input, offset, duration });
      const faces = findWebcamFaces(frames);
      const motion = faces.length ? await motionMap(opts.ffmpeg, opts.history.map((s) => s.file)) : null;
      const rect = mergeRects(
        motion && findWebcamRectByMotion(motion, faces),
        findWebcamRect(pictures, faces, frames),
      );
      layout = chooseLayout(faces, aspect, rect, config.clip.webcamZoom);
    } catch (error) {
      log(`не удалось найти вебкамеру: ${(error as Error).message}`);
    }
  }
  log(
    layout.kind === "split"
      ? "вебка найдена: сверху камера, снизу игра"
      : layout.kind === "face"
        ? "камера на весь экран: кадрирую по лицу"
        : "вебка не найдена: весь кадр на размытом фоне",
  );

  let subtitles: string | null = null;
  let title: string | null = null;
  if (config.subtitles.enabled || config.clip.title) {
    const wav = `${base}.wav`;
    try {
      await run(opts.ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-i", input, "-ss", offset.toFixed(2), "-t", duration.toFixed(2), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav], { cwd });
      const started = Date.now();
      const captions = await queued(() => transcribeClip(path.join(cwd, wav), config.subtitles));
      log(`речь распознана: ${captions.length} слов за ${Math.round((Date.now() - started) / 1000)} с`);
      if (config.clip.title) {
        title = momentTitle(captions, opts.at - opts.from);
        log(title ? `название: ${title}` : "в момент никто не говорил, клип без названия");
      }
      const shown = config.subtitles.enabled ? captions : [];
      if (shown.length > 0 || title) {
        mkdirSync(path.join(cwd, "fonts"), { recursive: true });
        for (const font of readdirSync(fontsDir)) {
          if (/\.(ttf|otf)$/i.test(font)) copyFileSync(path.join(fontsDir, font), path.join(cwd, "fonts", font));
        }
        await writeAss(
          path.join(cwd, `${base}.ass`),
          captionsToAss(shown, {
            font: config.subtitles.font,
            fontSize: config.subtitles.fontSize,
            height: OUT_H,
            durationMs: duration * 1000,
            title,
            titleY: titleY(layout),
          }),
        );
        subtitles = `ass=${base}.ass:fontsdir=fonts`;
      }
    } catch (error) {
      log(`субтитры не получились: ${(error as Error).message.split("\n")[0].slice(0, 200)}`);
    } finally {
      rmSync(path.join(cwd, wav), { force: true });
    }
  }

  try {
    await run(
      opts.ffmpeg,
      [
        "-hide_banner", "-loglevel", "error", "-y",
        "-i", input,
        "-ss", offset.toFixed(2),
        "-t", duration.toFixed(2),
        "-filter_complex", layoutFilter(layout, subtitles),
        "-map", "[v]",
        "-map", "0:a:0?",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-r", "30",
        "-c:a", "aac", "-b:a", "160k",
        "-movflags", "+faststart",
        opts.out,
      ],
      { cwd },
    );
  } finally {
    rmSync(path.join(cwd, `${base}.ass`), { force: true });
  }
  return { layout, title };
}
