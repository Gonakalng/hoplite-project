// Measures what this computer can do, so the speech model and the number of
// channels are chosen from numbers instead of guesses (docs/clipper-plan.md,
// section 4.5).
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { WhisperModel } from "@remotion/install-whisper-cpp";
import { type Config, root } from "./config.ts";
import { chatCompletion, localStatus } from "./llm.ts";
import { ensureWhisper, transcribeClip } from "./subtitles.ts";
import { run } from "./tools.ts";

export type Bench = {
  at: string;
  cpu: string;
  threads: number;
  // Seconds of speech recognised per second of work.
  whisper: { model: WhisperModel; speed: number | null; error: string | null }[];
  // How long the language model reads five minutes of stream.
  ai: { model: string | null; seconds: number | null; error: string | null };
  // Seconds of clip encoded per second, for every encoder that works here.
  encode: { encoder: string; speed: number }[];
  // From the streams recorded meanwhile; null when there was none.
  recordingGbPerHour: number | null;
  // A clip was being cut meanwhile, so the numbers came out lower.
  disturbed: boolean;
};

export const BENCH_MODELS: WhisperModel[] = ["base", "small"];
const ENCODERS: Record<string, string> = {
  libx264: "процессор",
  h264_amf: "видеокарта AMD",
  h264_nvenc: "видеокарта NVIDIA",
  h264_qsv: "графика Intel",
  h264_videotoolbox: "видеокарта Mac",
};
// The second pass reads the stream in five-minute windows, each starting four
// minutes after the one before.
const WINDOW_SECONDS = 300;
const WINDOW_STEP_SECONDS = 240;
// For "how many channels is that": a long stream day.
const STREAM_HOURS_A_DAY = 8;

const round = (v: number) => Math.round(v * 10) / 10;
// Speeds well below 1 need the second digit: 0.25 and 0.34 are far apart.
const speed = (seconds: number, took: number) => Math.round((seconds / took) * 100) / 100;
const reason = (error: unknown) => (error as Error).message.split("\n")[0].slice(0, 200);

type Line = { text: string; durationInSeconds: number; file: string };
const voiceover = () => {
  const dir = path.join(root, "public");
  const manifest = JSON.parse(readFileSync(path.join(dir, "voiceover", "manifest.json"), "utf8")) as { lines: Line[] };
  return manifest.lines.map((line) => ({ ...line, file: path.join(dir, line.file) })).filter((line) => existsSync(line.file));
};

// The show's own voice lines joined together, a minute and a half of clean
// Russian speech: the same sample every time, so runs can be compared.
// Returns its length in seconds.
export async function speechSample(ffmpeg: string, out: string) {
  const lines = voiceover();
  if (lines.length === 0) throw new Error("нет образца речи: папка public/voiceover пуста");
  await run(
    ffmpeg,
    [
      "-hide_banner", "-loglevel", "error", "-y",
      ...lines.flatMap((line) => ["-i", line.file]),
      "-filter_complex", `concat=n=${lines.length}:v=0:a=1`,
      "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", out,
    ],
    { timeoutMs: 120_000 },
  );
  return (statSync(out).size - 44) / (16_000 * 2);
}

async function benchWhisper(opts: {
  ffmpeg: string;
  dir: string;
  subtitles: Config["subtitles"];
  ensure: (model: WhisperModel) => Promise<unknown>;
  log: (msg: string) => void;
}): Promise<Bench["whisper"]> {
  const wav = path.join(opts.dir, "bench-speech.wav");
  let seconds: number;
  try {
    seconds = await speechSample(opts.ffmpeg, wav);
  } catch (error) {
    return BENCH_MODELS.map((model) => ({ model, speed: null, error: reason(error) }));
  }
  const results: Bench["whisper"] = [];
  for (const model of BENCH_MODELS) {
    opts.log(`Замер: распознаю ${Math.round(seconds)} с речи моделью ${model}`);
    try {
      await opts.ensure(model);
      const started = Date.now();
      const { captions } = await transcribeClip(wav, { ...opts.subtitles, model, language: "ru" });
      const took = (Date.now() - started) / 1000;
      // The sample has about 170 words; far fewer means it didn't really run.
      if (captions.length < 50) throw new Error(`распознано слов: ${captions.length}, должно быть не меньше 50`);
      results.push({ model, speed: speed(seconds, took), error: null });
    } catch (error) {
      results.push({ model, speed: null, error: reason(error) });
    }
  }
  rmSync(wav, { force: true });
  return results;
}

// Five minutes of stream the way the model gets them: what was said, with
// times, and what chat wrote.
export function sampleWindow() {
  const lines = voiceover();
  const chatLines = ["ахахах", "что это было", "ору", "КЕКВ", "жесть", "а что дальше?", "лол", "не верю", "клип", "хорош"];
  const said: string[] = [];
  let at = 0;
  for (let i = 0; lines.length && at < WINDOW_SECONDS; i++) {
    const line = lines[i % lines.length];
    const end = Math.min(WINDOW_SECONDS, at + line.durationInSeconds);
    said.push(`[${Math.round(at)}-${Math.round(end)}] ${line.text.replace(/\[[^\]]*\]\s*/g, "")}`);
    at = end + 0.5;
  }
  const chat = Array.from({ length: WINDOW_SECONDS / 4 }, (_, i) => `[${i * 4}] ${chatLines[i % chatLines.length]}`);
  return { said: said.join("\n"), chat: chat.join("\n") };
}

export async function benchAi(ai: Config["ai"], opts: { force: boolean; log: (msg: string) => void }): Promise<Bench["ai"]> {
  try {
    const status = await localStatus(ai);
    if (!status.ok) return { model: null, seconds: null, error: status.error };
    if (!ai.enabled && !opts.force && !status.model) {
      return { model: null, seconds: null, error: "нейросеть выключена, и её модель ещё не скачана (4,7 ГБ)" };
    }
    const ask = (system: string, user: string) =>
      chatCompletion(
        { ...ai, enabled: true },
        [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        { temperature: 0.3, timeoutMs: 15 * 60_000, log: opts.log },
      );
    opts.log("Замер: запускаю нейросеть");
    // Starting the model takes a while and happens once, not for every window.
    await ask("Ты помощник.", "Ответь одним словом: готов");
    opts.log("Замер: нейросеть читает пять минут стрима");
    const { said, chat } = sampleWindow();
    const started = Date.now();
    // The server caches the start of a prompt it has just read: a different
    // first line keeps a repeated run from skipping the reading being timed.
    const answer = await ask(
      `Замер ${Date.now()}-${randomBytes(3).toString("hex")}. ` +
        "Ты монтажёр TikTok-канала с нарезками стримов. Тебе дают пять минут стрима: речь стримера и чат, у каждой строки время в секундах. " +
        "Найди законченные истории, которые будут интересны человеку, не смотревшему стрим: завязка, событие, развязка. Если таких нет, верни пустой список. " +
        'Ответь только JSON: [{"start": секунда, "end": секунда, "score": число от 1 до 10, "title": "заголовок", "why": "почему интересно, до 10 слов"}]',
      `Речь стримера:\n${said}\n\nЧат:\n${chat}`,
    );
    const seconds = round((Date.now() - started) / 1000);
    if (!answer) return { model: status.model, seconds: null, error: "нейросеть ответила пусто" };
    return { model: status.model ?? (await localStatus(ai)).model, seconds, error: null };
  } catch (error) {
    return { model: null, seconds: null, error: reason(error) };
  }
}

// A moving test picture at the clip's size, encoded by every encoder this
// ffmpeg and this computer have. Real clips are slower: they are also
// decoded, laid out and captioned. It is there to compare the encoders.
export async function benchEncode(ffmpeg: string, seconds = 10): Promise<Bench["encode"]> {
  const listed = (await run(ffmpeg, ["-hide_banner", "-encoders"], { allowFailure: true, timeoutMs: 30_000 })).stdout.toString();
  const results: Bench["encode"] = [];
  for (const encoder of Object.keys(ENCODERS)) {
    if (!new RegExp(`\\s${encoder}\\s`).test(listed)) continue;
    const settings = encoder === "libx264" ? ["-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p"] : [];
    const started = Date.now();
    const { code } = await run(
      ffmpeg,
      ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-t", String(seconds), "-i", "testsrc2=size=1080x1920:rate=30", "-c:v", encoder, ...settings, "-f", "null", "-"],
      { allowFailure: true, timeoutMs: 120_000 },
    );
    // Listed but not working: no such card in this computer.
    if (code === 0) results.push({ encoder, speed: speed(seconds, (Date.now() - started) / 1000) });
  }
  return results;
}

export async function runBench(opts: {
  ffmpeg: string;
  config: Config;
  workDir: string;
  log: (msg: string) => void;
  // Measure the language model even when it is off and has to be downloaded.
  forceAi?: boolean;
  ensure?: (model: WhisperModel) => Promise<unknown>;
  // Whether a clip is being cut right now.
  busy?: () => boolean;
  recordingGbPerHour?: () => number | null;
}): Promise<Bench> {
  mkdirSync(opts.workDir, { recursive: true });
  let disturbed = opts.busy?.() ?? false;
  const watch = setInterval(() => (disturbed ||= opts.busy?.() ?? false), 2000);
  try {
    const whisper = await benchWhisper({ ffmpeg: opts.ffmpeg, dir: opts.workDir, subtitles: opts.config.subtitles, ensure: opts.ensure ?? ensureWhisper, log: opts.log });
    const ai = await benchAi(opts.config.ai, { force: opts.forceAi ?? false, log: opts.log });
    opts.log("Замер: кодирую тестовое видео");
    const encode = await benchEncode(opts.ffmpeg);
    return {
      at: new Date().toISOString(),
      cpu: os.cpus()[0]?.model.trim() ?? "неизвестный процессор",
      threads: os.cpus().length,
      whisper,
      ai,
      encode,
      recordingGbPerHour: opts.recordingGbPerHour?.() ?? null,
      disturbed,
    };
  } finally {
    clearInterval(watch);
  }
}

const num = (v: number) => (v >= 10 ? String(Math.round(v)) : round(v).toString().replace(".", ","));

const channels = (hours: number) => {
  const n = Math.floor(hours / STREAM_HOURS_A_DAY);
  if (n === 0) return `меньше одного канала, если он в эфире ${STREAM_HOURS_A_DAY} часов в день`;
  const word = n % 10 === 1 && n % 100 !== 11 ? "канал" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "канала" : "каналов";
  return `${n} ${word} по ${STREAM_HOURS_A_DAY} часов в день`;
};

// Hours of stream the second pass gets through in a day of non-stop work.
export function capacity(bench: Bench) {
  const ai = bench.ai.seconds ? ((24 * 3600) / bench.ai.seconds) * (WINDOW_STEP_SECONDS / 3600) : null;
  return bench.whisper
    .filter((w) => w.speed !== null)
    .map((w) => ({ model: w.model, hours: Math.min(24 * w.speed!, ai ?? Infinity), limitedByAi: ai !== null && ai < 24 * w.speed! }));
}

// The numbers in plain words, for the terminal and the panel.
export function benchSummary(bench: Bench): string[] {
  const lines = [`Процессор: ${bench.cpu}, потоков: ${bench.threads}.`];
  for (const w of bench.whisper) {
    lines.push(
      w.speed === null
        ? `Распознавание речи, модель ${w.model}: не измерено (${w.error}).`
        : `Распознавание речи, модель ${w.model}: минута стрима за ${num(60 / w.speed)} с. За сутки без остановки — ${num(24 * w.speed)} ч стрима.`,
    );
  }
  lines.push(
    bench.ai.seconds === null
      ? `Нейросеть: не измерена (${bench.ai.error}).`
      : `Нейросеть (${bench.ai.model ?? "модель неизвестна"}): пять минут стрима читает за ${num(bench.ai.seconds)} с. За сутки без остановки — ${num(((24 * 3600) / bench.ai.seconds) * (WINDOW_STEP_SECONDS / 3600))} ч стрима.`,
  );
  if (bench.encode.length) {
    lines.push(
      `Кодирование тестового видео: ${bench.encode.map((e) => `${ENCODERS[e.encoder] ?? e.encoder} — минута за ${num(60 / e.speed)} с`).join("; ")}. Настоящий клип собирается дольше, эти числа нужны, чтобы сравнить процессор с видеокартой.`,
    );
  }
  lines.push(
    bench.recordingGbPerHour === null
      ? "Место под запись: не измерено, во время замера ни один канал не был в эфире."
      : `Место под запись: ${num(bench.recordingGbPerHour)} ГБ на час стрима одного канала.`,
  );
  for (const c of capacity(bench)) {
    lines.push(
      `Второй проход с моделью ${c.model}: до ${num(c.hours)} ч стрима в сутки` +
        ` — это ${channels(c.hours)}` +
        (c.limitedByAi ? "; упирается в нейросеть" : bench.ai.seconds === null ? "; без учёта нейросети" : "") +
        ".",
    );
  }
  if (bench.disturbed) lines.push("Во время замера программа резала клип, поэтому числа занижены. Повторите замер, когда клипы не режутся.");
  return lines;
}

const file = (workDir: string) => path.join(workDir, "bench.json");

export function saveBench(workDir: string, bench: Bench) {
  writeFileSync(file(workDir), JSON.stringify(bench, null, 2));
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const isNumberOrNull = (v: unknown) => v === null || isNumber(v);

// A file from an older version, a truncated one or one edited by hand must
// not reach benchSummary, which would throw on every request of the panel.
function isBench(v: unknown): v is Bench {
  if (!isRecord(v)) return false;
  return (
    typeof v.cpu === "string" &&
    isNumber(v.threads) &&
    Array.isArray(v.whisper) &&
    v.whisper.every((w) => isRecord(w) && typeof w.model === "string" && isNumberOrNull(w.speed)) &&
    isRecord(v.ai) &&
    isNumberOrNull(v.ai.seconds) &&
    Array.isArray(v.encode) &&
    v.encode.every((e) => isRecord(e) && typeof e.encoder === "string" && isNumber(e.speed)) &&
    isNumberOrNull(v.recordingGbPerHour) &&
    typeof v.disturbed === "boolean"
  );
}

export function loadBench(workDir: string): Bench | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file(workDir), "utf8"));
    return isBench(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

// A run with no channel on the air measures no disk rate: the number from an
// earlier run stays instead of being overwritten with "not measured".
export const keepRecordingRate = (bench: Bench, previous: Bench | null): Bench =>
  bench.recordingGbPerHour === null && previous ? { ...bench, recordingGbPerHour: previous.recordingGbPerHour } : bench;
