import { existsSync } from "node:fs";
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

// 1.5.5 is the release Remotion ships a Windows build for and that still
// builds with plain `make` on Linux and macOS.
const WHISPER_VERSION = "1.5.5";
const whisperPath = path.join(root, "tools", "whisper.cpp");

export const fontsDir = path.join(import.meta.dirname, "fonts");

export async function ensureWhisper(model: WhisperModel) {
  const exe = path.join(whisperPath, process.platform === "win32" ? "main.exe" : "main");
  if (!existsSync(exe)) {
    console.log("Устанавливаю whisper.cpp для субтитров (один раз, несколько минут)...");
    await installWhisperCpp({ to: whisperPath, version: WHISPER_VERSION, printOutput: false });
  }
  const { alreadyExisted } = await downloadWhisperModel({ model, folder: whisperPath, printOutput: false, onProgress: undefined });
  if (!alreadyExisted) console.log(`Скачал модель распознавания речи ${model}`);
}

// Whisper "hears" these on silence or music; they come from the subtitles of
// the videos it was trained on.
const HALLUCINATIONS = [
  /субтитр/i,
  /продолжение следует/i,
  /dimatorzok/i,
  /спасибо за (просмотр|внимание)/i,
  /подпис(ыв|)айтесь/i,
  /редактор/i,
  /корректор/i,
  /закомолдин/i,
  // Sound descriptions rather than speech: "(ЗВУК ЗВУКА)", "[музыка]".
  /^\s*[[(*][^\])*]*[\])*]?(\s*[[(*][^\])*]*[\])*]?)*\s*$/,
];

// Non-speech marks like [музыка], (смеётся), *крики*, [BLANK_AUDIO].
const SOUND_MARK = /^\s*[[(*][^\])*]*[\])*]?(\s*[[(*][^\])*]*[\])*]?)*\s*$/;

// Speech as words, plus the non-speech marks Whisper heard (laughter,
// shouting, shots), which help find the moment but never reach the screen.
export async function transcribeClip(wav: string, opts: Config["subtitles"]) {
  const output = await transcribe({
    inputPath: wav,
    whisperPath,
    whisperCppVersion: WHISPER_VERSION,
    model: opts.model,
    modelFolder: whisperPath,
    tokenLevelTimestamps: true,
    language: opts.language,
    printOutput: false,
    splitOnWord: true,
  });
  const sounds = output.transcription
    .filter((item) => SOUND_MARK.test(item.text) && !/BLANK_AUDIO/i.test(item.text))
    .map((item) => ({ startMs: item.offsets.from, endMs: item.offsets.to, text: item.text.trim() }));
  // Segment-level filtering: a hallucinated phrase is a whole segment.
  output.transcription = output.transcription.filter(
    (item) => !HALLUCINATIONS.some((re) => re.test(item.text)),
  );
  const captions: Caption[] = [];
  for (const c of toCaptions({ whisperCppOutput: output }).captions) {
    if (c.text.trim() === "") continue;
    if (/^\s*[[(*].*[\])*]\s*$/.test(c.text)) sounds.push({ startMs: c.startMs, endMs: c.endMs, text: c.text.trim() });
    else captions.push(c);
  }
  return { captions, sounds };
}

const escapeAss = (text: string) =>
  text.replace(/\\/g, "\\\\").replace(/[{}]/g, "").replace(/\n/g, " ");

const assTime = (ms: number) => {
  const cs = Math.max(0, Math.round(ms / 10));
  const h = Math.floor(cs / 360000);
  const m = Math.floor(cs / 6000) % 60;
  const s = Math.floor(cs / 100) % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
};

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

// ASS colours are &HAABBGGRR. The word being said is cyan and a bit bigger.
const HIGHLIGHT = "{\\c&H00FFE500&\\fscx112\\fscy112}";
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
    titleY: number;
  },
) {
  // Each phrase pops in slightly bigger than it settles.
  const pop = "{\\fscx88\\fscy88\\t(0,90,\\fscx106\\fscy106)\\t(90,160,\\fscx100\\fscy100)}";
  const lines: string[] = [];
  const highlight = opts.highlight !== false;
  // Shorter pages with highlighting: two or three words at a time.
  for (const page of captionPages(captions, highlight ? 22 : 30)) {
    if (!highlight) {
      lines.push(`Dialogue: 0,${assTime(page.startMs)},${assTime(page.endMs)},Caption,,0,0,0,,${pop}${escapeAss(page.text)}`);
      continue;
    }
    page.words.forEach((word, j) => {
      const start = j === 0 ? page.startMs : word.startMs;
      const end = j + 1 < page.words.length ? page.words[j + 1].startMs : page.endMs;
      if (end <= start) return;
      const text = page.words
        .map((w, k) => (k === j ? `${HIGHLIGHT}${escapeAss(w.text.trim())}${NORMAL}` : escapeAss(w.text.trim())))
        .join(" ");
      lines.push(`Dialogue: 0,${assTime(start)},${assTime(end)},Caption,,0,0,0,,${j === 0 ? pop : ""}${text}`);
    });
  }
  const titleSize = Math.round(opts.fontSize * 1.3);
  if (opts.title) {
    // One quick pop at the start, then it stays still: movement all clip long distracts.
    const pos = `\\an5\\pos(${OUT_W / 2},${opts.titleY})`;
    // A long title gets smaller letters so it stays within three lines.
    const size = opts.title.length > 26 ? `\\fs${Math.round(titleSize * Math.max(0.7, 26 / opts.title.length))}` : "";
    const spring = opts.titleAnimation === false ? "" : "\\fscx70\\fscy70\\t(0,160,\\fscx106\\fscy106)\\t(160,260,\\fscx100\\fscy100)";
    lines.unshift(
      `Dialogue: 1,${assTime(0)},${assTime(opts.durationMs)},Title,,0,0,0,,{${pos}${size}${spring}}${escapeAss(opts.title)}`,
    );
  }
  return [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${OUT_W}`,
    `PlayResY: ${opts.height}`,
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    // Classic TikTok captions: white with a thick black outline, centered low
    // on the game, above TikTok's own caption and buttons.
    `Style: Caption,${opts.font},${opts.fontSize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,${Math.max(3, Math.round(opts.fontSize / 12))},${Math.max(1, Math.round(opts.fontSize / 28))},2,90,90,${Math.round(opts.height * 0.24)},1`,
    // ASS colours are &HAABBGGRR: yellow title, as on stream-clip channels.
    `Style: Title,${opts.font},${titleSize},&H0000E5FF,&H0000E5FF,&H00000000,&H90000000,0,0,0,0,100,100,0,0,1,${Math.round(titleSize / 11)},${Math.round(titleSize / 25)},5,50,50,0,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...lines,
    "",
  ].join("\n");
}

export const writeAss = (file: string, content: string) => writeFile(file, content, "utf8");
