import childProcess, { type ChildProcess, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { Caption } from "@remotion/captions";
import {
  downloadWhisperModel,
  installWhisperCpp,
  toCaptions,
  transcribe,
  type WhisperModel,
} from "@remotion/install-whisper-cpp";
import { root, type Config } from "./config.ts";
import { OUT_W } from "./layout.ts";

// Linux and macOS: 1.5.5, which still builds with plain `make`.
// Windows: a recent official build. The 1.5.5 build Remotion offers needs
// AVX2 and crashes on older processors (exit code 0xC000001D, illegal
// instruction); recent builds pick the code for the processor they run on.
const WIN = process.platform === "win32";
const WHISPER_VERSION = WIN ? "1.9.6" : "1.5.5";
const WIN_BUILD_URL = "https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip";

// whisper.cpp on Windows opens files with ANSI paths, so a folder with
// Cyrillic letters ("C:\Users\Вася\Desktop\...") makes every transcription
// fail. There it lives, reads and writes in an ASCII-only folder instead.
const nonAscii = (p: string) => /[^\x20-\x7e]/.test(p);
const asciiBase = [process.env.PUBLIC, process.env.ProgramData, "C:\\Users\\Public"].find(
  (p): p is string => typeof p === "string" && p !== "" && !nonAscii(p),
);
const whisperHome = WIN && nonAscii(root) && asciiBase ? path.join(asciiBase, "egor-clipper") : root;
// Models stay here across program updates; the program itself goes in build/bin on Windows.
const whisperPath = path.join(whisperHome, "tools", "whisper.cpp");
const whisperBin = WIN ? path.join(whisperPath, "build", "bin") : whisperPath;
const whisperExe = path.join(whisperBin, WIN ? "whisper-cli.exe" : "main");
// Copies of the audio being transcribed, and whisper's own output (Remotion
// writes it to <cwd>/tmp).
const whisperWork = path.join(whisperHome, "tools", "whisper-work");

export const fontsDir = path.join(import.meta.dirname, "fonts");

async function installForWindows() {
  const zip = path.join(whisperHome, "tools", "whisper-bin-x64.zip");
  const unpacked = path.join(whisperPath, "build", "unpacked");
  rmSync(path.join(whisperPath, "build"), { recursive: true, force: true });
  mkdirSync(unpacked, { recursive: true });
  try {
    const response = await fetch(WIN_BUILD_URL);
    if (!response.ok) throw new Error(`не скачалось распознавание речи: ${response.status}`);
    writeFileSync(zip, Buffer.from(await response.arrayBuffer()));
    const result = spawnSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", "Expand-Archive -Force -LiteralPath $env:WHISPER_ZIP -DestinationPath $env:WHISPER_TO -ErrorAction Stop"],
      { env: { ...process.env, WHISPER_ZIP: zip, WHISPER_TO: unpacked }, windowsHide: true, encoding: "utf8" },
    );
    if (result.status !== 0) throw new Error(`не распаковалось распознавание речи: ${(result.stderr || String(result.error)).slice(0, 200)}`);
    const inner = path.join(unpacked, "Release");
    renameSync(existsSync(inner) ? inner : unpacked, whisperBin);
  } finally {
    rmSync(zip, { force: true });
    rmSync(unpacked, { recursive: true, force: true });
  }
}

export const modelFiles = (names: string[]) => names.filter((name) => /^ggml-.+\.bin$/i.test(name));

// The installer clones into a folder that must not exist, but the models in it
// are up to 3 GB: they wait next door while the folder is rebuilt.
export async function reinstallKeepingModels(dir: string, install: () => Promise<void>) {
  const keep = `${dir}-models`;
  mkdirSync(keep, { recursive: true });
  if (existsSync(dir)) for (const name of modelFiles(readdirSync(dir))) renameSync(path.join(dir, name), path.join(keep, name));
  try {
    rmSync(dir, { recursive: true, force: true });
    await install();
  } finally {
    mkdirSync(dir, { recursive: true });
    for (const name of readdirSync(keep)) renameSync(path.join(keep, name), path.join(dir, name));
    rmSync(keep, { recursive: true, force: true });
  }
}

// A delete that fails (an antivirus holding the file) must not fail a finished job.
function forget(file: string) {
  try {
    rmSync(file, { force: true });
  } catch {
    // Left for the next cleanup.
  }
}

// Remotion streams a model straight into ggml-<model>.bin and removes it only
// when the download throws. Closing the program mid-download leaves a short
// file, and every later start would fail with "already exists ... but the size
// is": the file goes and the download starts over, once.
export async function downloadModel(
  model: WhisperModel,
  opts: { folder?: string; download?: typeof downloadWhisperModel; log?: (msg: string) => void } = {},
) {
  const { folder = whisperPath, download = downloadWhisperModel, log = console.log } = opts;
  const get = () => download({ model, folder, printOutput: false, onProgress: undefined });
  try {
    return await get();
  } catch (error) {
    if (!/already exists at .+, but the size is \d+ bytes/.test((error as Error).message)) throw error;
    log(`Модель распознавания речи ${model} скачана не до конца: удаляю её и качаю заново`);
    rmSync(path.join(folder, `ggml-${model}.bin`), { force: true });
    return get();
  }
}

export async function ensureWhisper(model: WhisperModel) {
  if (!existsSync(whisperExe)) {
    console.log("Устанавливаю whisper.cpp для субтитров (один раз, несколько минут)...");
    if (WIN) {
      await installForWindows();
      // The old 1.5.5 program is no longer used; downloaded models stay.
      for (const old of ["main.exe", "whisper.dll"]) rmSync(path.join(whisperPath, old), { force: true });
    } else {
      // An install cut short leaves the folder without the program, and the
      // installer skips a folder that exists.
      mkdirSync(path.dirname(whisperPath), { recursive: true });
      await reinstallKeepingModels(whisperPath, () =>
        installWhisperCpp({ to: whisperPath, version: WHISPER_VERSION, printOutput: false }).then(() => undefined),
      );
    }
  }
  const { alreadyExisted } = await downloadModel(model);
  if (!alreadyExisted) console.log(`Скачал модель распознавания речи ${model}`);
  mkdirSync(whisperWork, { recursive: true });
  if (whisperHome !== root) {
    // Remotion's transcribe() puts whisper's output under the current folder.
    process.chdir(whisperHome);
    console.log(`В пути к программе есть русские буквы: распознавание речи работает из ${whisperHome}`);
  }
}

// Remotion spawns whisper without an error handler, so a program that can't
// start (deleted, blocked by an antivirus) would crash the whole clipper.
// Checked before each run instead, with a readable reason.
function assertWhisperRuns() {
  const result = spawnSync(whisperExe, ["--help"], { cwd: whisperBin, windowsHide: true, timeout: 30_000 });
  if (result.error) {
    const code = (result.error as NodeJS.ErrnoException).code;
    throw new Error(
      code === "ENOENT"
        ? `нет программы ${whisperExe}: удалите папку ${whisperPath} и перезапустите, она скачается заново`
        : `не запускается ${whisperExe} (${code ?? result.error.message}): возможно, её блокирует антивирус`,
    );
  }
  // 0xC000001D: built for a newer processor than this one.
  if (result.status === 3221225501 || result.status === -1073741795) {
    throw new Error("программа распознавания речи не поддерживает этот процессор: удалите папку tools\\whisper.cpp\\build и перезапустите");
  }
}

// Runs whisper on a second of silence: an error here means every clip would
// come out without captions or a title.
export async function checkWhisper(opts: Config["subtitles"]) {
  const wav = path.join(whisperWork, "check.wav");
  const rate = 16000;
  const data = Buffer.alloc(rate * 2);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "latin1");
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8, "latin1");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36, "latin1");
  header.writeUInt32LE(data.length, 40);
  writeFileSync(wav, Buffer.concat([header, data]));
  try {
    await transcribeClip(wav, opts);
  } finally {
    forget(wav);
  }
}

// Whisper "hears" these lines on silence or music; they come from the
// subtitles of the videos it was trained on. Matched against a whole phrase
// (lower case, no punctuation): a real sentence may contain "редактор" or
// "подписывайтесь".
const HALLUCINATIONS = [
  /^продолжение следует$/,
  /^(всем )?спасибо за (просмотр|внимание)$/,
  /^субтитры (сделал|создавал|делал|создал|подогнал|добавил) [\p{L}\p{N}_]+$/u,
  /^(субтитры )?(dimatorzok|закомолдин)$/,
  /^спасибо за субтитры( \p{L}+){0,3}$/u,
  /^редактор субтитров( \p{L} \p{L}{2,})?( корректор \p{L} \p{L}{2,})?$/u,
  /^корректор \p{L} \p{L}{2,}$/u,
  /^(не забудьте |пожалуйста )?(подписывайтесь|подпишитесь|подписывайся|подпишись) на (мой |наш |этот )?канал( и (ставьте|ставь) (лайки|лайк))?$/,
];

const phraseKey = (text: string) =>
  text.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}_]+/gu, " ").trim();

const MARK_CLOSE: Record<string, string> = { "[": "]", "(": ")", "*": "*" };
// Longest sound mark in words, and the pause that ends a phrase.
const MARK_ITEMS = 8;
const PHRASE_PAUSE_MS = 1000;

// With one word per item, the clean-up works on phrases: a sound mark like
// "*Звук выстрела*" or "(громкий смех)" is one sound however many items it
// spans and never reaches the captions; a phrase is dropped only when it is
// one of the invented lines as a whole.
export function cleanSpeech<T extends { text: string; offsets: { from: number; to: number } }>(items: T[]) {
  const words: T[] = [];
  const sounds: { startMs: number; endMs: number; text: string }[] = [];
  let phrase: T[] = [];
  const flush = () => {
    const key = phraseKey(phrase.map((w) => w.text).join(""));
    if (phrase.length && !HALLUCINATIONS.some((re) => re.test(key))) words.push(...phrase);
    phrase = [];
  };
  const markEnd = (from: number, close: string) => {
    for (let j = from; j < Math.min(items.length, from + MARK_ITEMS); j++) {
      if (j > from && items[j].offsets.from - items[j - 1].offsets.to > PHRASE_PAUSE_MS) break;
      if (items[j].text.trim().indexOf(close, j === from ? 1 : 0) >= 0) return j;
    }
    return -1;
  };
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const text = item.text.trim();
    if (!text) continue;
    const close = MARK_CLOSE[text[0]];
    if (close) {
      flush();
      const found = markEnd(i, close);
      const last = found < 0 ? i : found;
      const mark = items
        .slice(i, last + 1)
        .map((w) => w.text)
        .join("")
        .trim();
      if (mark.length > 1 && !/BLANK_AUDIO/i.test(mark)) sounds.push({ startMs: item.offsets.from, endMs: items[last].offsets.to, text: mark });
      i = last;
      continue;
    }
    if (phrase.length && item.offsets.from - phrase.at(-1)!.offsets.to > PHRASE_PAUSE_MS) flush();
    phrase.push(item);
    // "А." in "Редактор субтитров А. Семкин" is an initial, not the end of a sentence.
    if (/[.!?…]["»”)]*$/.test(text) && !/^\p{L}\.$/u.test(text)) flush();
  }
  flush();
  return { words, sounds };
}

// Remotion's transcribe() takes an AbortSignal, but on abort Node emits an
// 'error' on the whisper process that nobody listens to, and that crashes the
// whole program (checked on 4.0.547). So the process is caught as it starts
// and killed here, and the caller gets an error instead of waiting forever.
export function withDeadline<T>(exe: string, ms: number, task: () => Promise<T>): Promise<T> {
  const original = childProcess.spawn;
  let child: ChildProcess | undefined;
  let timer: NodeJS.Timeout | undefined;
  return new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      child?.kill();
      reject(new Error(`распознавание речи не закончилось за ${Math.round(ms / 60_000)} мин и было остановлено`));
    }, ms);
    childProcess.spawn = ((command: string, ...rest: unknown[]) => {
      const spawned = (original as (...args: unknown[]) => ChildProcess)(command, ...rest);
      // Whatever Remotion starts from whisper's folder: the program's name
      // differs between whisper versions and systems.
      if (path.dirname(path.resolve(command)) === path.dirname(path.resolve(exe))) {
        child = spawned;
        spawned.on("error", reject);
      }
      return spawned;
    }) as typeof original;
    task().then(resolve, reject);
  }).finally(() => {
    clearTimeout(timer);
    childProcess.spawn = original;
  });
}

// Generous for a slow computer: eight times the length of the audio, at least three minutes.
export const whisperDeadlineMs = (audioSeconds: number) => Math.max(3 * 60_000, 8 * audioSeconds * 1000);

// Runs the tasks it is given one after another; a failed task doesn't stop the line.
export function oneAtATime() {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>) => {
    const result = tail.then(task);
    tail = result.catch(() => undefined);
    return result;
  };
}

// Whisper is CPU-heavy, and Remotion writes every result to the same file
// (<cwd>/tmp.json), so runs go one at a time, whoever asks.
const whisperTurn = oneAtATime();

// Speech as words, plus the non-speech marks Whisper heard (laughter,
// shouting, shots), which help find the moment but never reach the screen.
export const transcribeClip = (wav: string, opts: Config["subtitles"]) => whisperTurn(() => transcribeNow(wav, opts));

async function transcribeNow(wav: string, opts: Config["subtitles"]) {
  assertWhisperRuns();
  let input = wav;
  if (whisperHome !== root && nonAscii(wav)) {
    input = path.join(whisperWork, `${Date.now()}.wav`);
    copyFileSync(wav, input);
  }
  // Remotion deletes the result only after a successful run, and takes any
  // file already there for its own: a stopped run's leftover would be read
  // as this one's speech.
  const result = path.join(process.cwd(), "tmp.json");
  forget(result);
  let output: Awaited<ReturnType<typeof transcribe<true>>>;
  try {
    // 16 kHz mono 16-bit: 32,000 bytes a second after the header.
    const seconds = existsSync(input) ? Math.max(0, (statSync(input).size - 44) / 32_000) : 0;
    output = await withDeadline(whisperExe, whisperDeadlineMs(seconds), () =>
      transcribe({
        inputPath: input,
        whisperPath,
        whisperCppVersion: WHISPER_VERSION,
        model: opts.model,
        modelFolder: whisperPath,
        tokenLevelTimestamps: true,
        language: opts.language,
        printOutput: false,
        // Remotion passes splitOnWord as "--split-on-word true"; whisper takes
        // the flag alone and reads "true" as a second input file.
        additionalArgs: ["--split-on-word"],
      }),
    );
  } catch (error) {
    forget(result);
    throw error;
  } finally {
    if (input !== wav) forget(input);
  }
  const { words, sounds } = cleanSpeech(output.transcription);
  output.transcription = words;
  const captions: Caption[] = toCaptions({ whisperCppOutput: output }).captions.filter((c) => c.text.trim() !== "");
  return { captions, sounds };
}

// libass reads "\\N" as a line break too; a zero-width space after a typed
// backslash keeps it from forming "\N", "\n" or "\h".
const escapeAss = (text: string) =>
  text.replace(/\\/g, "\\\u200b").replace(/[{}]/g, "").replace(/\n/g, " ");

const assTime = (ms: number) => {
  const cs = Math.max(0, Math.round(ms / 10));
  const h = Math.floor(cs / 360000);
  const m = Math.floor(cs / 6000) % 60;
  const s = Math.floor(cs / 100) % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
};

// Advance widths of Russo One in em, rounded up; other characters count as 0.8.
const GLYPH_EM = new Map<string, number>(
  (
    [
      [0.25, ".,:;'"],
      [0.3, " j!"],
      [0.35, "il()"],
      [0.4, '"'],
      [0.45, "Ift1"],
      [0.5, "гJr-*/_"],
      [0.55, "зстэcxz+"],
      [0.6, "авеёкухьaeksvy257?"],
      [0.65, "ГЕЁЗСТЭбийлнопрчяCEFLTZbdghnopqu3469–«»"],
      [0.7, "КУХдцъGKSXY08"],
      [0.75, "АБВИЙЛНОПРЧЬЯABDHNOPQRUV…&#"],
      [0.8, "ДЦЪмф—@"],
      [0.85, "ю"],
      [0.9, "МФжшщыMw%"],
      [0.95, "m"],
      [1.0, "ШЫЮW"],
      [1.05, "ЖЩ"],
    ] as [number, string][]
  ).flatMap(([em, chars]) => [...chars].map((c): [string, number] => [c, em])),
);
const emWidth = (text: string) => [...text].reduce((sum, c) => sum + (GLYPH_EM.get(c) ?? 0.8), 0);

// Text, outline included, stays this far from both edges of the frame.
const FIT_W = OUT_W - 60;

// Breaks words into at most `maxLines` lines of about equal width, the fewest
// that fit in `maxW` px; when even the most lines don't fit, the letters get
// smaller (scale < 1). ASS font size is the line height, which for Russo One
// is 1.2 em, so an em is 0.83 of it; widths also allow for a highlighted word
// that grows by `grow` and, unless `pop` is 1, the 6% pop-in of the phrase.
function breakLines(words: string[], size: number, maxW: number, maxLines: number, spacing = 0, grow = 0, pop = 1.06) {
  const width = (ws: string[]) => {
    const text = ws.join(" ");
    return (emWidth(text) + grow * Math.max(0, ...ws.map(emWidth))) * size * 0.83 * pop + text.length * spacing;
  };
  const n = words.length;
  let lines: string[][] = [words];
  for (let k = 1; k <= Math.max(1, Math.min(maxLines, n)); k++) {
    // best[m][j]: the narrowest widest line when the first j words take m lines.
    const best = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(Infinity));
    const cut = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(0));
    best[0][0] = 0;
    for (let m = 1; m <= k; m++) {
      for (let j = m; j <= n; j++) {
        for (let i = m - 1; i < j; i++) {
          const v = Math.max(best[m - 1][i], width(words.slice(i, j)));
          if (v < best[m][j]) {
            best[m][j] = v;
            cut[m][j] = i;
          }
        }
      }
    }
    lines = [];
    for (let m = k, j = n; m > 0; m--) {
      lines.unshift(words.slice(cut[m][j], j));
      j = cut[m][j];
    }
    if (best[k][n] <= maxW) return { lines, scale: 1 };
  }
  return { lines, scale: maxW / Math.max(...lines.map(width)) };
}

const fontTag = (size: number, scale: number) => (scale < 1 ? `\\fs${Math.floor(size * scale)}` : "");

export type Sentence = { text: string; startMs: number; endMs: number };

export function sentences(captions: Caption[]): Sentence[] {
  const result: Sentence[] = [];
  let words: Caption[] = [];
  const flush = () => {
    if (words.length === 0) return;
    result.push({
      text: words.map((w) => w.text).join("").trim(),
      startMs: words[0].startMs,
      endMs: words.at(-1)!.endMs,
    });
    words = [];
  };
  for (const word of captions) {
    // A long pause also ends a phrase: streamers rarely speak in full stops.
    if (words.length && word.startMs - words.at(-1)!.endMs > 1200) flush();
    words.push(word);
    if (/[.!?…]["»]?\s*$/.test(word.text)) flush();
  }
  flush();
  return result;
}

// The clip's name: what the streamer said right at the moment, as stream-clip
// channels do. `atMs` is the moment's time within the clip.
export function momentTitle(captions: Caption[], atMs: number, maxWords = 7, maxChars = 30) {
  let best: { s: Sentence; score: number } | null = null;
  for (const s of sentences(captions)) {
    const words = s.text.split(/\s+/).length;
    if (words < 2) continue;
    // Chat and loudness react a few seconds after the line that caused them.
    const distance = s.endMs <= atMs ? (atMs - s.endMs) / 1000 : ((s.startMs - atMs) / 1000) * 2;
    if (distance > 12 || s.startMs > atMs + 4000) continue;
    let score = -Math.max(0, distance);
    if (words >= 3 && words <= 10) score += 3;
    if (/[!?]/.test(s.text)) score += 2;
    if (!best || score > best.score) best = { s, score };
  }
  if (!best) return null;
  // At most ~2 lines at title size, as on stream-clip channels.
  const words = best.s.text.split(/\s+/);
  const kept: string[] = [];
  for (const word of words.slice(0, maxWords)) {
    if (kept.length && [...kept, word].join(" ").length > maxChars) break;
    kept.push(word);
  }
  const text = kept.join(" ").replace(/[.,;:—-]+$/, "");
  return (kept.length < words.length ? `${text}...` : text).toUpperCase();
}

type Page = { text: string; startMs: number; endMs: number; words: Caption[] };

// Caption pages that read like phrases: a page ends at the end of a sentence,
// at a pause, after a comma once it has a few words, or when it would no
// longer fit on one line.
export function captionPages(captions: Caption[], maxChars = 30): Page[] {
  const pages: { words: Caption[] }[] = [];
  let words: Caption[] = [];
  const flush = () => {
    if (words.length) pages.push({ words });
    words = [];
  };
  for (const word of captions) {
    const text = word.text.trim();
    if (!text) continue;
    const length = words.reduce((n, w) => n + w.text.trim().length + 1, 0);
    if (words.length && (word.startMs - words.at(-1)!.endMs > 700 || length + text.length > maxChars)) flush();
    words.push(word);
    if (/[.!?…]["»]?$/.test(text) || (/[,;:—]$/.test(text) && words.length >= 3)) flush();
  }
  flush();
  return pages.map(({ words }, i) => {
    const next = pages[i + 1]?.words[0].startMs ?? Infinity;
    const startMs = words[0].startMs;
    const endMs = Math.min(next, Math.max(words.at(-1)!.endMs + 600, startMs + 900));
    return { text: words.map((w) => w.text.trim()).join(" "), startMs, endMs, words };
  });
}

// ASS colours are &HAABBGGRR. The word being said takes the title's colour
// and gets a bit bigger, so captions and title read as one design.
const highlightTag = (colour: string) => `{\\c${colour}\\fscx112\\fscy112}`;
const NORMAL = "{\\r}";

// Captions go low on the game, centered, in white with a black outline.
// The moment's name stays for the whole clip in big outlined capitals.
export function captionsToAss(
  captions: Caption[],
  opts: {
    font: string;
    fontSize: number;
    height: number;
    durationMs: number;
    title: string | null;
    // Default on; false = the title just appears, no pop.
    titleAnimation?: boolean;
    // Default on: the word being said is highlighted, karaoke style.
    highlight?: boolean;
    // Default "plate": two labels under the seam.
    titleStyle?: "plate" | "duo" | "yellow";
    // The title hangs below titleY (the webcam/game seam) instead of centring on it.
    titleBelow?: boolean;
    titleY: number;
    // Small "@channel" signature in the corner; "" or missing = none.
    watermark?: string;
  },
) {
  // Each phrase pops in slightly bigger than it settles.
  const pop = (size = "") => `{\\fscx88\\fscy88\\t(0,90,\\fscx106\\fscy106)\\t(90,160,\\fscx100\\fscy100)${size}}`;
  const lines: string[] = [];
  const highlight = opts.highlight !== false;
  const style = opts.titleStyle ?? "plate";
  const HIGHLIGHT = highlightTag(style === "yellow" ? "&H0000E5FF&" : DUO_GREEN);
  // WrapStyle 2 never wraps, so a page too wide for the frame gets its own
  // line break (two lines at most) and, if that is not enough, smaller letters.
  const captionOutline = Math.max(4, Math.round(opts.fontSize / 10));
  // Shorter pages with highlighting: two or three words at a time, in
  // capitals as on clip channels.
  for (const page of captionPages(captions, highlight ? 22 : 30)) {
    const shown = page.words.map((w) => (highlight ? w.text.trim().toUpperCase() : w.text.trim()));
    const { lines: rows, scale } = breakLines(shown, opts.fontSize, FIT_W - 2 * captionOutline, 2, 1, highlight ? 0.12 : 0, highlight ? 1 : 1.06);
    const size = fontTag(opts.fontSize, scale);
    // Index of the first word of each line after the first.
    const breaks = new Set(rows.slice(0, -1).map((_, r) => rows.slice(0, r + 1).reduce((n, row) => n + row.length, 0)));
    const joined = (parts: string[]) => parts.map((w, k) => (k === 0 ? w : breaks.has(k) ? `\\N${w}` : ` ${w}`)).join("");
    if (!highlight) {
      lines.push(`Dialogue: 0,${assTime(page.startMs)},${assTime(page.endMs)},Caption,,0,0,0,,${pop(size)}${joined(shown.map(escapeAss))}`);
      continue;
    }
    const normal = scale < 1 ? `{\\r${size}}` : NORMAL;
    page.words.forEach((word, j) => {
      const start = j === 0 ? page.startMs : word.startMs;
      const end = j + 1 < page.words.length ? page.words[j + 1].startMs : page.endMs;
      if (end <= start) return;
      const text = joined(shown.map(escapeAss).map((w, k) => (k === j ? `${HIGHLIGHT}${w}${normal}` : w)));
      const prefix = j === 0 ? pop(size) : size ? `{${size}}` : "";
      lines.push(`Dialogue: 0,${assTime(start)},${assTime(end)},Caption,,0,0,0,,${prefix}${text}`);
    });
  }
  const titleSize = Math.round(opts.fontSize * 1.3);
  const duo = style === "duo";
  const plate = style === "plate";
  const duoSize = Math.round(opts.fontSize * 1.2);
  const plateSize = Math.round(opts.fontSize * 1.05);
  const platePad = Math.round(plateSize * 0.24);
  if (opts.title && plate) {
    // Two labels hanging under the seam, slightly tilted: black on green,
    // then white on black. Each line is its own event so the boxes can touch.
    const [first, second] = splitTitle(opts.title);
    const longest = Math.max(first.length, second.length);
    const fs = Math.round(plateSize * Math.min(1, Math.max(0.66, PLATE_LINE / longest)));
    const pad = Math.round(fs * 0.24);
    const top = opts.titleBelow ? opts.titleY + pad + 30 : opts.titleY - fs * 2.3;
    const spring = (delay: number) =>
      opts.titleAnimation === false
        ? ""
        : `\\alpha&HFF&\\t(${delay},${delay + 1},\\alpha&H00&)\\fscx60\\fscy60\\t(${delay},${delay + 150},\\fscx98\\fscy116)\\t(${delay + 150},${delay + 250},\\fscx92\\fscy110)`;
    const line = (text: string, y: number, style: string, delay: number) =>
      `Dialogue: 1,${assTime(0)},${assTime(opts.durationMs)},${style},,0,0,0,,{\\an8\\pos(${OUT_W / 2},${Math.round(y)})\\fs${fs}\\frz2${spring(delay)}}${escapeAss(text)}`;
    if (second) lines.unshift(line(second, top + fs * 1.1 + pad * 1.5, "TitlePlateB", 90));
    lines.unshift(line(first, top, "TitlePlateA", 0));
  } else if (opts.title) {
    const spring = opts.titleAnimation === false ? "" : "\\fscx70\\fscy70\\t(0,160,\\fscx106\\fscy106)\\t(160,260,\\fscx100\\fscy100)";
    // The duo style is condensed and tall, so its pop scales back to that shape.
    const duoSpring = opts.titleAnimation === false ? "" : "\\fscx57\\fscy83\\t(0,160,\\fscx87\\fscy125)\\t(160,260,\\fscx82\\fscy118)";
    if (duo) {
      // Two lines hanging just under the seam: green, then white, set as two
      // events so the lines can sit tighter than the font's own spacing.
      const [first, second] = splitTitle(opts.title);
      const longest = Math.max(first.length, second.length);
      const fs = Math.round(duoSize * Math.min(1, Math.max(0.68, DUO_LINE / longest)));
      const top = opts.titleBelow ? opts.titleY + 26 : opts.titleY - fs;
      const line = (text: string, y: number, colour: string) =>
        `Dialogue: 1,${assTime(0)},${assTime(opts.durationMs)},TitleDuo,,0,0,0,,{\\an8\\pos(${OUT_W / 2},${y})\\fs${fs}\\c${colour}${duoSpring}}${escapeAss(text)}`;
      if (second) lines.unshift(line(second, Math.round(top + fs * 0.98), "&H00FFFFFF&"));
      lines.unshift(line(first, top, DUO_GREEN));
    } else {
      // One quick pop at the start, then it stays still: movement all clip long distracts.
      const pos = `\\an5\\pos(${OUT_W / 2},${opts.titleY})`;
      // At most three lines, broken between words; a long title also gets smaller letters.
      const { lines: rows, scale } = breakLines(opts.title.replace(/[{}]/g, "").trim().split(/\s+/), titleSize, FIT_W - 2 * Math.round(titleSize / 11), 3);
      const size = fontTag(titleSize, scale);
      lines.unshift(
        `Dialogue: 1,${assTime(0)},${assTime(opts.durationMs)},Title,,0,0,0,,{${pos}${size}${spring}}${rows.map((row) => escapeAss(row.join(" "))).join("\\N")}`,
      );
    }
  }
  if (opts.watermark) {
    // Small, just under the captions: credits the streamer without covering anything.
    lines.push(
      `Dialogue: 2,${assTime(0)},${assTime(opts.durationMs)},Mark,,0,0,0,,{\\an8\\pos(${OUT_W / 2},${opts.height - Math.round(opts.height * 0.24) + 14})}${escapeAss(`@${opts.watermark.replace(/^@/, "")}`)}`,
    );
  }
  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${OUT_W}`,
    `PlayResY: ${opts.height}`,
    "WrapStyle: 2",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    // Classic TikTok captions: white with a thick black outline and a soft
    // drop shadow, centered low on the game, above TikTok's own caption and buttons.
    `Style: Caption,${opts.font},${opts.fontSize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,1,0,1,${Math.max(4, Math.round(opts.fontSize / 10))},${Math.max(2, Math.round(opts.fontSize / 20))},2,80,80,${Math.round(opts.height * 0.24)},1`,
    // ASS colours are &HAABBGGRR: yellow title, as on stream-clip channels.
    `Style: Title,${opts.font},${titleSize},&H0000E5FF,&H0000E5FF,&H00000000,&H90000000,0,0,0,0,100,100,0,0,1,${Math.round(titleSize / 11)},${Math.round(titleSize / 25)},5,50,50,0,1`,
    // Heavy italic with a thick black outline, as on CS2 clip channels.
    `Style: TitleDuo,${DUO_FONT},${duoSize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H99000000,0,1,0,0,82,118,0,0,1,${Math.round(duoSize / 11)},${Math.round(duoSize / 24)},8,30,30,0,1`,
    // Labels: BorderStyle 3 fills a box in the outline colour, the outline
    // width is the padding around the letters.
    `Style: TitlePlateA,${DUO_FONT},${plateSize},&H00101010,&H00101010,${DUO_GREEN.slice(0, -1)},&H00000000,0,1,0,0,92,110,0,0,3,${platePad},0,8,30,30,0,1`,
    `Style: TitlePlateB,${DUO_FONT},${plateSize},&H00FFFFFF,&H00FFFFFF,&H00101010,&H00000000,0,1,0,0,92,110,0,0,3,${platePad},0,8,30,30,0,1`,
    `Style: Mark,${DUO_FONT},32,&H30FFFFFF,&H30FFFFFF,&H60000000,&H00000000,0,1,0,0,100,100,1,0,1,2,0,8,0,0,0,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...lines,
    "",
  ].join("\n");
}

const DUO_FONT = "Rubik Black";
const DUO_GREEN = "&H0014FF39&";
// Characters per line before the letters get smaller.
const DUO_LINE = 22;
// Characters per plate line before the letters shrink.
const PLATE_LINE = 18;

// A title as two lines of about equal length, broken between words; a short
// one stays on one line.
export function splitTitle(title: string): [string, string] {
  const words = title.trim().split(/\s+/);
  if (title.length <= 16 || words.length < 2) return [title.trim(), ""];
  let best = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ").length;
    const b = words.slice(i).join(" ").length;
    const last = words[i - 1];
    // A longer first line reads better, as on clip channels; break after a
    // comma when there is one, never right after "не", "в", "и".
    const diff =
      Math.abs(a - b) + (b > a ? 6 : 0) + (/[,;:!?—]$/.test(last) ? -4 : 0) + (last.replace(/\P{L}/gu, "").length <= 2 ? 4 : 0);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
}

export const writeAss = (file: string, content: string) => writeFile(file, content, "utf8");
