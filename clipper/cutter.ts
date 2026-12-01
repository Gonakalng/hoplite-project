import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { type Config, imagesDir } from "./config.ts";
import { facesInClip, findWebcamFaces, findWebcamRect, findWebcamRectByMotion, mergeRects, motionMap } from "./face.ts";
import { chooseLayout, IMAGE_H, type Layout, layoutFilter, OUT_H, titleY } from "./layout.ts";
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

type Source = {
  ffmpeg: string;
  segments: Segment[];
  // Everything recorded in this session, to tell the still webcam from the game.
  history: Segment[];
  from: number;
  to: number;
  config: Config;
  log: (msg: string) => void;
};

// ffmpeg runs inside the buffer folder and gets relative names: the concat:
// protocol and the ass filter both break on Windows drive letters. -ss goes
// before -i so timestamps start at 0 and line up with the subtitles.
function source(opts: Source) {
  const cwd = path.dirname(opts.segments[0].file);
  const offset = Math.max(0, (opts.from - opts.segments[0].wallStart) / 1000);
  const duration = (opts.to - opts.from) / 1000;
  const input = "concat:" + opts.segments.map((s) => path.basename(s.file)).join("|");
  return { cwd, offset, duration, input, seek: ["-ss", offset.toFixed(2), "-t", duration.toFixed(2), "-i", input] };
}

async function detectLayout(opts: Source): Promise<Layout> {
  const { config, log } = opts;
  if (config.clip.layout === "image") {
    if (imageFile(config)) {
      log("картинка вместо вебки, снизу игра");
      return { kind: "image", camH: IMAGE_H };
    }
    log("картинка вместо вебки не выбрана или удалена: весь кадр на размытом фоне");
    return { kind: "blur" };
  }
  const { cwd, offset, duration, input } = source(opts);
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
        : config.clip.layout === "auto"
          ? "вебка не найдена: весь кадр на размытом фоне"
          : "весь кадр на размытом фоне",
  );
  return layout;
}

function copyFonts(cwd: string) {
  mkdirSync(path.join(cwd, "fonts"), { recursive: true });
  for (const font of readdirSync(fontsDir)) {
    if (/\.(ttf|otf)$/i.test(font)) copyFileSync(path.join(fontsDir, font), path.join(cwd, "fonts", font));
  }
}

function imageFile(config: Config) {
  if (!config.clip.image) return null;
  const file = path.join(imagesDir(config), config.clip.image);
  return existsSync(file) ? file : null;
}

// The picture as a second input, as long as the clip: a single frame would
// end the stack before the stream's first frame arrives.
function imageInput(layout: Layout, config: Config, seconds: number) {
  if (layout.kind !== "image") return [];
  return ["-loop", "1", "-t", seconds.toFixed(2), "-i", imageFile(config)!];
}

export async function cutClip(
  opts: Source & {
    // When the moment happened (wall clock), for picking its name.
    at: number;
    out: string;
    onStage?: (stage: string) => void;
  },
) {
  const { config, log } = opts;
  const { cwd, duration, seek } = source(opts);
  const base = path.basename(opts.out, ".mp4");

  opts.onStage?.("ищу вебку");
  const layout = await detectLayout(opts);

  let subtitles: string | null = null;
  let title: string | null = null;
  if (config.subtitles.enabled || config.clip.title) {
    opts.onStage?.("распознаю речь");
    const wav = `${base}.wav`;
    try {
      await run(opts.ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", ...seek, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav], { cwd });
      const started = Date.now();
      const captions = await queued(() => transcribeClip(path.join(cwd, wav), config.subtitles));
      log(`речь распознана: ${captions.length} слов за ${Math.round((Date.now() - started) / 1000)} с`);
      if (config.clip.title) {
        title = momentTitle(captions, opts.at - opts.from);
        log(title ? `название: ${title}` : "в момент никто не говорил, клип без названия");
      }
      const shown = config.subtitles.enabled ? captions : [];
      if (shown.length > 0 || title) {
        copyFonts(cwd);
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

  opts.onStage?.("монтирую");
  try {
    await run(
      opts.ffmpeg,
      [
        "-hide_banner", "-loglevel", "error", "-y",
        ...seek,
        ...imageInput(layout, config, duration),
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
  return { layout, title, duration };
}

// One frame of what a clip would look like with the current settings, with
// sample title and captions, so settings can be judged without waiting for
// a real clip.
export async function previewFrame(opts: Source & { out: string }) {
  const { config } = opts;
  const { cwd, duration } = source(opts);
  const layout = await detectLayout(opts);
  const ass = `preview-${Date.now()}.ass`;
  copyFonts(cwd);
  const sample = [
    { text: " Так", startMs: 0, endMs: 300, timestampMs: null, confidence: 1 },
    { text: " будут", startMs: 300, endMs: 600, timestampMs: null, confidence: 1 },
    { text: " выглядеть", startMs: 600, endMs: 900, timestampMs: null, confidence: 1 },
    { text: " субтитры", startMs: 900, endMs: 60_000, timestampMs: null, confidence: 1 },
  ];
  await writeAss(
    path.join(cwd, ass),
    captionsToAss(config.subtitles.enabled ? sample : [], {
      font: config.subtitles.font,
      fontSize: config.subtitles.fontSize,
      height: OUT_H,
      durationMs: 60_000,
      title: config.clip.title ? "А ЗДЕСЬ БУДЕТ НАЗВАНИЕ МОМЕНТА" : null,
      titleY: titleY(layout),
    }),
  );
  try {
    await run(
      opts.ffmpeg,
      [
        "-hide_banner", "-loglevel", "error", "-y",
        "-ss", (source(opts).offset + duration / 2).toFixed(2),
        "-i", source(opts).input,
        ...imageInput(layout, config, duration),
        "-filter_complex", layoutFilter(layout, `ass=${ass}:fontsdir=fonts`),
        "-map", "[v]",
        "-frames:v", "1",
        "-q:v", "3",
        opts.out,
      ],
      { cwd },
    );
  } finally {
    rmSync(path.join(cwd, ass), { force: true });
  }
  return layout;
}
