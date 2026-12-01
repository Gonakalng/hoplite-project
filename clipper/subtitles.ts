import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { createTikTokStyleCaptions, type Caption } from "@remotion/captions";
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
];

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
  // Segment-level filtering: a hallucinated phrase is a whole segment.
  output.transcription = output.transcription.filter(
    (item) => !HALLUCINATIONS.some((re) => re.test(item.text)),
  );
  return toCaptions({ whisperCppOutput: output }).captions.filter(
    // Non-speech markers like [музыка], (смеётся), [BLANK_AUDIO].
    (c) => c.text.trim() !== "" && !/^\s*[[(*].*[\])*]\s*$/.test(c.text),
  );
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

// TikTok-style captions: a few words at a time, big white capitals with a
// thick black outline, popping in at the seam between webcam and game.
export function captionsToAss(
  captions: Caption[],
  opts: { y: number; font: string; fontSize: number; height: number },
) {
  const { pages } = createTikTokStyleCaptions({
    captions,
    combineTokensWithinMilliseconds: 1300,
  });
  const lines = pages.map((page, i) => {
    const next = pages[i + 1]?.startMs ?? Infinity;
    const end = Math.min(page.startMs + Math.max(page.durationMs, 700), next);
    const text = escapeAss(page.text.trim().toUpperCase());
    const pop = `{\\pos(${OUT_W / 2},${opts.y})\\fscx80\\fscy80\\t(0,90,\\fscx105\\fscy105)\\t(90,160,\\fscx100\\fscy100)}`;
    return `Dialogue: 0,${assTime(page.startMs)},${assTime(end)},Caption,,0,0,0,,${pop}${text}`;
  });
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
    `Style: Caption,${opts.font},${opts.fontSize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,${Math.round(opts.fontSize / 13)},${Math.round(opts.fontSize / 30)},5,70,70,0,1`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...lines,
    "",
  ].join("\n");
}

export const writeAss = (file: string, content: string) => writeFile(file, content, "utf8");
