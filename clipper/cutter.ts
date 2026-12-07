import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import type { Caption } from "@remotion/captions";
import { type Config, imagesDir } from "./config.ts";
import { facesInClip, findWebcamFaces, findWebcamRect, findWebcamRectByMotion, mergeRects, motionMap } from "./face.ts";
import { decodes, ENCODE_MS, finishClip, probe } from "./finish.ts";
import { type AiEdit, aiEdit, combine, judgeMoment, type Judgement, withViewers } from "./judge.ts";
import { chooseLayout, fidgetLayout, IMAGE_H, type Layout, layoutFilter, OUT_H, OUT_W, titleY } from "./layout.ts";
import { renderFidget } from "./fidget.ts";
import type { Box } from "./face.ts";
import type { Segment } from "./recorder.ts";
import { aiTitle, type AudioFrames, type ChatLine, isSwear, type Loudness, maskSwears, mapTime, pcmFrames, planEdit, type Sound, storyTitle } from "./story.ts";
import { captionsToAss, fontsDir, transcribeClip, writeAss } from "./subtitles.ts";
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
  // Streamer name for the small signature under the captions.
  channel?: string;
};

// ffmpeg runs inside the buffer folder and gets relative names: the concat:
// protocol and the ass filter both break on Windows drive letters. Timestamps
// must start at 0 at `from` to line up with the subtitles, so the first
// `offset` seconds are cut inside the filter graph (see `cutStart`). An input
// -ss can't do it: in MPEG-TS the audio starts at the offset but the video
// only at the next keyframe, and the gap becomes a frozen first frame.
function source(opts: Source) {
  // Start from the segment that holds `from`: it begins on a keyframe, and
  // earlier ones would only be decoded for nothing.
  let first = 0;
  while (first + 1 < opts.segments.length && opts.segments[first + 1].wallStart <= opts.from) first++;
  const segments = opts.segments.slice(first);
  const cwd = path.dirname(segments[0].file);
  const offset = Math.max(0, (opts.from - segments[0].wallStart) / 1000);
  const duration = (opts.to - opts.from) / 1000;
  const input = "concat:" + segments.map((s) => path.basename(s.file)).join("|");
  return { cwd, offset, duration, input };
}

// Filters that keep `duration` seconds after the first `offset` and restart
// the clock at 0; "a" for audio.
const cutStart = (kind: "" | "a", offset: number, duration: number) =>
  `${kind}trim=start=${offset.toFixed(3)}:duration=${duration.toFixed(3)},${kind}setpts=PTS-${offset.toFixed(3)}/TB`;

async function detectLayout(opts: Source): Promise<Layout> {
  const { config, log } = opts;
  if (config.clip.layout === "image") {
    const picture = imageFile(config);
    if (picture && (await decodes(opts.ffmpeg, picture))) {
      log("картинка вместо вебки, снизу игра");
      return { kind: "image", camH: IMAGE_H };
    }
    log(
      picture
        ? "картинка вместо вебки повреждена и не открывается: весь кадр на размытом фоне"
        : "картинка вместо вебки не выбрана или удалена: весь кадр на размытом фоне",
    );
    return { kind: "blur" };
  }
  const { cwd, offset, duration, input } = source(opts);
  if (config.clip.layout === "fidget") {
    let faces: Box[] = [];
    let aspect = 16 / 9;
    try {
      const found = await facesInClip({ ffmpeg: opts.ffmpeg, cwd, input, offset, duration });
      faces = findWebcamFaces(found.frames);
      aspect = found.aspect;
    } catch (error) {
      log(`не удалось найти лицо: ${(error as Error).message}`);
    }
    log(faces.length ? "сверху камера по лицу, снизу залипалка" : "лицо не найдено: сверху середина кадра, снизу залипалка");
    return fidgetLayout(faces, aspect);
  }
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
  // Videos are for banners; the webcam stand-in is a still picture.
  if (!config.clip.image || /\.(mp4|webm|mov)$/i.test(config.clip.image)) return null;
  const file = path.join(imagesDir(config), config.clip.image);
  return existsSync(file) ? file : null;
}

// The picture (or the animation) as a second input, as long as the clip: a
// single frame would end the stack before the stream's first frame arrives.
function imageInput(layout: Layout, config: Config, seconds: number, fidget: string | null = null) {
  if (layout.kind === "fidget" && fidget) return ["-i", fidget];
  if (layout.kind !== "image") return [];
  return ["-loop", "1", "-t", seconds.toFixed(2), "-i", imageFile(config)!];
}

// The animation under a webcam-only stream, as a file in the buffer folder.
async function makeFidget(opts: Source, layout: Layout, name: string, seconds: number, seed: number, timeAt?: (s: number) => number) {
  if (layout.kind !== "fidget") return null;
  const { cwd } = source(opts);
  const started = Date.now();
  await renderFidget({
    ffmpeg: opts.ffmpeg,
    cwd,
    out: name,
    width: OUT_W,
    height: OUT_H - layout.camH,
    seconds,
    style: opts.config.clip.fidget,
    seed,
    timeAt,
  });
  opts.log(`залипалка готова за ${Math.round((Date.now() - started) / 1000)} с`);
  return name;
}

export async function cutClip(
  opts: Source & {
    // When the moment happened (wall clock), for picking its name.
    at: number;
    out: string;
    // Asked for from the panel: never dropped for a low score.
    manual?: boolean;
    // What chat wrote and how loud the stream was (wall clock), for editing.
    chat?: { at: number; text: string }[];
    loudness?: { at: number; db: number }[];
    // How many viewers made their own clip of this stretch.
    viewers?: number;
    onStage?: (stage: string) => void;
    // Whether speech recognition worked: null, or why it failed.
    onSpeech?: (error: string | null) => void;
  },
) {
  const { config, log } = opts;
  const { cwd } = source(opts);
  const base = path.basename(opts.out, ".mp4");
  const windowMs = opts.to - opts.from;
  const chat: ChatLine[] = (opts.chat ?? []).map((c) => ({ atMs: c.at - opts.from, text: c.text }));
  const loudness: Loudness[] = (opts.loudness ?? []).map((l) => ({ atMs: l.at - opts.from, db: l.db }));

  opts.onStage?.("ищу вебку");
  const layout = await detectLayout(opts);

  // Speech and sound over the whole window: the edit is chosen from them.
  let captions: Caption[] = [];
  let sounds: Sound[] = [];
  let audio: AudioFrames | null = null;
  let heard = false;
  if (config.subtitles.enabled || config.clip.title || config.clip.smartCut || config.select.enabled) {
    opts.onStage?.("распознаю речь");
    const wav = `${base}.wav`;
    try {
      const win = source(opts);
      await run(
        opts.ffmpeg,
        ["-hide_banner", "-loglevel", "error", "-y", "-i", win.input, "-vn", "-af", cutStart("a", win.offset, win.duration), "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wav],
        { cwd, timeoutMs: ENCODE_MS / 2 },
      );
      audio = readWavFrames(path.join(cwd, wav));
      const started = Date.now();
      ({ captions, sounds } = await queued(() => transcribeClip(path.join(cwd, wav), config.subtitles)));
      heard = true;
      opts.onSpeech?.(null);
      log(`речь распознана: ${captions.length} слов за ${Math.round((Date.now() - started) / 1000)} с`);
    } catch (error) {
      log(`речь не распознана: ${(error as Error).message.split("\n")[0].slice(0, 200)}`);
      opts.onSpeech?.((error as Error).message);
    } finally {
      rmSync(path.join(cwd, wav), { force: true });
    }
  }

  opts.onStage?.("выбираю самое интересное");
  const planInput = {
    windowMs,
    atMs: opts.at - opts.from,
    captions,
    chat,
    loudness,
    sounds,
    audio,
    focus: config.clip.focus,
    minSeconds: config.clip.minSeconds,
    maxSeconds: config.clip.maxSeconds,
    smart: config.clip.smartCut,
  };
  let plan = planEdit(planInput);

  // With the model on, it is the editor: it reads the whole recording and
  // picks where the story starts and ends, scores it and names it.
  let edit: AiEdit | null = null;
  if (config.ai.enabled) {
    opts.onStage?.("нейросеть смотрит момент");
    const started = Date.now();
    edit = await aiEdit({
      ai: config.ai,
      windowMs,
      peakMs: plan.peakMs,
      captions,
      chat,
      minSeconds: config.clip.minSeconds,
      maxSeconds: config.clip.maxSeconds,
      wantTitle: config.clip.title && !config.clip.titleText,
      log,
    });
    if (edit) {
      log(
        `нейросеть (${Math.round((Date.now() - started) / 1000)} с): клип ${Math.round(edit.startMs / 1000)}–${Math.round(edit.endMs / 1000)} с, ` +
          `оценка ${edit.score}${edit.title ? `, «${edit.title}»` : ""}${edit.why ? ` — ${edit.why}` : ""}`,
      );
      plan = planEdit({ ...planInput, bounds: [edit.startMs, edit.endMs] });
    }
  }
  if (config.clip.smartCut) {
    const pauses = plan.keep.length - 1;
    log(
      `монтаж: ${Math.round((plan.endMs - plan.startMs) / 1000)} с вокруг пика` +
        (plan.reasons.length ? ` (${plan.reasons.join(", ")})` : "") +
        (pauses ? `, вырезаю паузы: ${pauses}` : ""),
    );
  }

  // Judged before encoding, so a weak moment costs no encoding time.
  let judgement: Judgement | null = null;
  if (config.select.enabled) {
    opts.onStage?.("оцениваю момент");
    const auto = judgeMoment({ plan, windowMs, captions: heard ? captions : null, sounds, chat });
    judgement = withViewers(combine(auto, edit ? { score: edit.score, why: edit.why } : null), opts.viewers ?? 0);
    log(`оценка момента: ${judgement.score}/10` + (judgement.why.length ? ` (${judgement.why.join(", ")})` : ""));
    if (!opts.manual && judgement.score < config.select.minScore) {
      return { rejected: true as const, judgement };
    }
  }

  // From here on, times are in the clip's own time.
  const shift = (ms: number) => ms - plan.startMs;
  const clipCaptions = captions
    .filter((c) => c.startMs >= plan.startMs && c.endMs <= plan.endMs)
    .map((c) => ({ ...c, startMs: shift(c.startMs), endMs: shift(c.endMs) }));
  const clip = source({ ...opts, from: opts.from + plan.startMs, to: opts.from + plan.endMs });
  const { duration } = clip;
  const censor = config.subtitles.censor;
  const bleeps = censor ? clipCaptions.filter((c) => isSwear(c.text)).map((c) => [c.startMs / 1000, c.endMs / 1000]) : [];

  let title: string | null = null;
  if (config.clip.title && config.clip.titleText) {
    title = config.clip.titleText.toUpperCase();
  } else if (config.clip.title) {
    // One or two words ("ПИАРЩИКИ") don't say what happened.
    title = edit?.title && edit.title.split(/\s+/).length >= 3 ? edit.title : null;
    if (!title && !config.ai.enabled) {
      // No local model: OpenAI names it when there is a key.
      try {
        title = await aiTitle({ captions, chat, peakMs: plan.peakMs, language: config.subtitles.language });
        if (title) log(`название (OpenAI): ${title}`);
      } catch (error) {
        log(`OpenAI не ответил, придумываю сам: ${(error as Error).message.slice(0, 120)}`);
      }
    }
    if (!title) {
      const named = storyTitle({ windowMs, captions, chat, loudness, sounds, audio, focus: config.clip.focus, peakMs: plan.peakMs, mood: plan.mood });
      title = named.title;
      log(`название: ${title} (${named.why})`);
    }
  }
  if (title && censor) title = maskSwears(title);

  let subtitles: string | null = null;
  const shown = config.subtitles.enabled
    ? clipCaptions.map((c) => (censor ? { ...c, text: maskSwears(c.text) } : c))
    : [];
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
        titleAnimation: config.clip.titleAnimation,
        highlight: config.subtitles.highlight,
        titleStyle: config.clip.titleStyle,
        watermark: config.clip.watermark ? opts.channel : undefined,
        titleBelow: layout.kind === "split" || layout.kind === "image" || layout.kind === "fidget",
        titleY: titleY(layout),
      }),
    );
    subtitles = `ass=${base}.ass:fontsdir=fonts`;
  }

  let banner = bannerFile(config);
  if (banner && !(await decodes(opts.ffmpeg, banner))) {
    log("баннер повреждён и не открывается: делаю клип без него");
    banner = null;
  }
  const finishing = config.clip.smartCut || banner !== null;
  const bodyFile = finishing ? path.join(cwd, `${base}.body.mp4`) : opts.out;
  if (bleeps.length) log(`закрываю мат: ${bleeps.length}`);
  // A stream without sound has no audio to cut or map.
  const hasAudio = (await probe(opts.ffmpeg, clip.input, clip.cwd)).audio;
  // Swears muted and covered by a beep.
  const during = bleeps.map(([a, b]) => `between(t,${a.toFixed(2)},${b.toFixed(2)})`).join("+");
  const audioGraph = !hasAudio
    ? ""
    : `;[0:a:0]${cutStart("a", clip.offset, duration)}[ta]` +
      (bleeps.length
        ? `;[ta]volume=0:enable='${during}'[am];` +
          `sine=frequency=1000:sample_rate=48000:duration=${duration.toFixed(2)},volume='if(${during},0.25,0)':eval=frame[bp];` +
          "[am][bp]amix=inputs=2:duration=first:normalize=0[a]"
        : "");

  opts.onStage?.("монтирую");
  const fidgetFile = `${base}.fidget.mp4`;
  let fidget: string | null = null;
  try {
    if (layout.kind === "fidget") {
      opts.onStage?.("рисую залипалку");
      // Continuous over the pauses cut later: each frame shows the animation
      // at the time it will have in the finished clip.
      const kept = plan.keep.map(([a, b]) => [shift(a), shift(b)] as [number, number]);
      const timeAt = config.clip.smartCut ? (s: number) => mapTime(kept, s * 1000) / 1000 : undefined;
      fidget = await makeFidget(opts, layout, fidgetFile, duration, opts.at % 2147483647, timeAt);
      opts.onStage?.("монтирую");
    }
    await run(
      opts.ffmpeg,
      [
        "-hide_banner", "-loglevel", "error", "-y",
        "-i", clip.input,
        ...imageInput(layout, config, duration, fidget),
        "-filter_complex", `[0:v]${cutStart("", clip.offset, duration)}[tv];` + layoutFilter(layout, subtitles, "[tv]") + audioGraph,
        "-map", "[v]",
        ...(hasAudio ? ["-map", bleeps.length ? "[a]" : "[ta]"] : []),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", finishing ? "16" : "20", "-pix_fmt", "yuv420p",
        "-r", "30",
        "-c:a", "aac", "-b:a", finishing ? "192k" : "160k",
        "-t", duration.toFixed(3),
        "-movflags", "+faststart",
        bodyFile,
      ],
      { cwd, timeoutMs: ENCODE_MS },
    );
  } catch (error) {
    rmSync(bodyFile, { force: true });
    throw error;
  } finally {
    rmSync(path.join(cwd, `${base}.ass`), { force: true });
    rmSync(path.join(cwd, fidgetFile), { force: true });
  }

  let total = duration;
  if (finishing) {
    opts.onStage?.("вырезаю паузы и добавляю баннер");
    try {
      total = await finishClip({
        ffmpeg: opts.ffmpeg,
        body: bodyFile,
        out: opts.out,
        keep: plan.keep.map(([a, b]) => [shift(a), shift(b)]),
        peakMs: shift(plan.peakMs),
        punch: config.clip.smartCut && config.clip.punchIn,
        banner,
        bannerSeconds: config.clip.bannerSeconds,
        log,
      });
    } catch (error) {
      // The encoded clip is good; pauses and banner are extras.
      log(`не удалось вырезать паузы и добавить баннер, оставляю клип как есть: ${(error as Error).message.split("\n")[0].slice(0, 200)}`);
      try {
        copyFileSync(bodyFile, opts.out);
      } catch (copyError) {
        rmSync(opts.out, { force: true });
        throw copyError;
      }
      const real = (await probe(opts.ffmpeg, opts.out)).seconds;
      total = Number.isFinite(real) ? real : duration;
    } finally {
      rmSync(bodyFile, { force: true });
    }
  }
  return { rejected: false as const, layout, title, duration: total, judgement };
}

// The 16 kHz mono speech track as loudness frames, for finding shouts and hits.
function readWavFrames(file: string): AudioFrames | null {
  const buf = readFileSync(file);
  const data = buf.indexOf("data", 12, "latin1");
  if (data < 0) return null;
  const start = data + 8;
  const pcm = new Int16Array(buf.buffer.slice(buf.byteOffset + start, buf.byteOffset + start + ((buf.length - start) & ~1)));
  return pcmFrames(pcm, 16000, 100);
}

function bannerFile(config: Config) {
  if (!config.clip.banner) return null;
  const file = path.join(imagesDir(config), config.clip.banner);
  return existsSync(file) ? file : null;
}

// One frame of what a clip would look like with the current settings, with
// sample title and captions, so settings can be judged without waiting for
// a real clip.
export async function previewFrame(opts: Source & { out: string }) {
  const { config } = opts;
  const clip = source(opts);
  const { cwd, duration } = clip;
  // Decoding starts at the segment that holds the middle, not at the first one.
  const mid = source({ ...opts, from: (opts.from + opts.to) / 2 });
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
      titleAnimation: config.clip.titleAnimation,
      titleStyle: config.clip.titleStyle,
      watermark: config.clip.watermark ? opts.channel : undefined,
      titleBelow: layout.kind === "split" || layout.kind === "image" || layout.kind === "fidget",
      titleY: titleY(layout),
    }),
  );
  const fidgetFile = `preview-${Date.now()}.fidget.mp4`;
  let fidget: string | null = null;
  try {
    // A few seconds in, so the preview shows the ball moving, not the start.
    fidget = await makeFidget(opts, layout, fidgetFile, 1, Date.now() % 2147483647, (s) => s + 4);
    await run(
      opts.ffmpeg,
      [
        "-hide_banner", "-loglevel", "error", "-y",
        "-i", mid.input,
        ...imageInput(layout, config, duration, fidget),
        // A picture from the middle, cut as in the clip: after an input -ss the fidget stack got no frame.
        "-filter_complex", `[0:v]${cutStart("", mid.offset, 1)}[tv];` + layoutFilter(layout, `ass=${ass}:fontsdir=fonts`, "[tv]"),
        "-map", "[v]",
        "-frames:v", "1",
        "-q:v", "3",
        opts.out,
      ],
      { cwd, timeoutMs: ENCODE_MS / 5 },
    );
  } finally {
    rmSync(path.join(cwd, ass), { force: true });
    rmSync(path.join(cwd, fidgetFile), { force: true });
  }
  return layout;
}
