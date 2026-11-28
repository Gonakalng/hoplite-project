// Generates one MP3 per script line with ElevenLabs, in the voice of whoever
// speaks it, plus a manifest holding each clip's duration and word-level
// captions for Remotion to read.
//
//   pnpm voiceover                          only lines whose text or voice changed
//   pnpm voiceover --force                  regenerate everything
//   pnpm voiceover --only s2-02,s3-05       regenerate just these lines
//   pnpm voiceover --import <id>=<source>   use existing audio (file path or URL) for a line,
//                                           e.g. a take made with the ElevenLabs MCP server

import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Caption } from "@remotion/captions";
import { ALL_FORMATS, FilePathSource, Input } from "mediabunny";
import { allLines, MODEL_ID } from "../src/episode/script.ts";
import type {
  LineVoiceover,
  VoiceoverManifest,
} from "../src/voiceover/types.ts";

type Alignment = {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
};

type TimestampedSpeech = {
  audio_base64: string;
  alignment: Alignment | null;
};

const OUTPUT_DIR = path.join(import.meta.dirname, "..", "public", "voiceover");
const MANIFEST_PATH = path.join(OUTPUT_DIR, "manifest.json");
const AUDIO_EXTENSIONS = [".mp3", ".wav", ".m4a", ".ogg", ".opus", ".flac"];

const apiKey = process.env.ELEVENLABS_API_KEY;
const baseUrl = process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io";
const modelId = process.env.ELEVENLABS_MODEL_ID || MODEL_ID;
const force = process.argv.includes("--force");

const argValue = (flag: string) => {
  const i = process.argv.indexOf(flag);
  return i === -1 ? null : (process.argv[i + 1] ?? "");
};

const synthesize = async (
  text: string,
  voiceId: string,
): Promise<TimestampedSpeech> => {
  const url = `${baseUrl}/v1/text-to-speech/${voiceId}/with-timestamps?output_format=mp3_44100_128`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey ?? "",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text, model_id: modelId }),
  });

  if (!response.ok) {
    throw new Error(
      `ElevenLabs responded ${response.status}: ${await response.text()}`,
    );
  }

  return (await response.json()) as TimestampedSpeech;
};

// ElevenLabs times every character; captions want words. Each word keeps its
// leading space because @remotion/captions is whitespace-sensitive.
// Delivery cues such as "[whispers]" are not spoken, so they are skipped.
const alignmentToCaptions = (alignment: Alignment): Caption[] => {
  const captions: Caption[] = [];
  let word = "";
  let startMs = 0;
  let endMs = 0;
  let inCue = false;

  const flush = () => {
    if (word === "") {
      return;
    }

    captions.push({
      text: captions.length === 0 ? word : ` ${word}`,
      startMs,
      endMs,
      timestampMs: Math.round((startMs + endMs) / 2),
      confidence: null,
    });
    word = "";
  };

  alignment.characters.forEach((character, i) => {
    if (character === "[") {
      flush();
      inCue = true;
      return;
    }
    if (inCue) {
      inCue = character !== "]";
      return;
    }
    if (character.trim() === "") {
      flush();
      return;
    }

    if (word === "") {
      startMs = Math.round(alignment.character_start_times_seconds[i] * 1000);
    }

    endMs = Math.round(alignment.character_end_times_seconds[i] * 1000);
    word += character;
  });
  flush();

  return captions;
};

const getDurationInSeconds = async (filePath: string) => {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new FilePathSource(filePath),
  });

  try {
    return await input.computeDuration();
  } finally {
    input.dispose();
  }
};

const readManifest = async (): Promise<VoiceoverManifest | null> => {
  try {
    const manifest = JSON.parse(await readFile(MANIFEST_PATH, "utf8"));
    return Array.isArray(manifest.lines) ? manifest : null;
  } catch {
    return null;
  }
};

const fileExists = (file: string) =>
  readFile(path.join(OUTPUT_DIR, "..", file)).then(
    () => true,
    () => false,
  );

// `--import <lineId>=<file path or URL>`, repeatable.
const parseImports = (ids: string[]) => {
  const imports = new Map<string, string>();

  process.argv.forEach((arg, i) => {
    if (arg !== "--import") {
      return;
    }

    const value = process.argv[i + 1] ?? "";
    const separator = value.indexOf("=");
    const id = value.slice(0, separator);
    const source = value.slice(separator + 1);
    if (separator < 1 || source === "") {
      throw new Error("Use --import <lineId>=<file path or URL>.");
    }

    if (!ids.includes(id)) {
      throw new Error(
        `--import: no line with id "${id}" in src/episode/script.ts.`,
      );
    }

    imports.set(id, source);
  });

  return imports;
};

const readSource = async (source: string) => {
  if (!/^https?:\/\//.test(source)) {
    return { audio: await readFile(source), extension: path.extname(source) };
  }

  const response = await fetch(source);
  if (!response.ok) {
    throw new Error(`Could not download ${source}: HTTP ${response.status}`);
  }

  return {
    audio: Buffer.from(await response.arrayBuffer()),
    extension: path.extname(new URL(source).pathname),
  };
};

const main = async () => {
  const lines = allLines();
  const ids = lines.map((line) => line.id);
  const duplicate = ids.find((id, i) => ids.indexOf(id) !== i);
  if (duplicate) {
    throw new Error(`Line id "${duplicate}" is used more than once.`);
  }

  const imports = parseImports(ids);
  const only = argValue("--only")?.split(",").filter(Boolean) ?? null;
  const unknown = only?.find((id) => !ids.includes(id));
  if (unknown) {
    throw new Error(`--only: no line with id "${unknown}".`);
  }

  if (!apiKey && imports.size === 0) {
    throw new Error(
      "ELEVENLABS_API_KEY is not set. Copy .env.example to .env and add your key, or pass existing audio with --import <lineId>=<file path or URL>.",
    );
  }

  await mkdir(OUTPUT_DIR, { recursive: true });
  const previous = await readManifest();
  const manifest: VoiceoverManifest = { lines: [] };

  // Entries of lines not processed yet are kept, so a failure midway loses nothing.
  const saveManifest = async () => {
    const pending = (previous?.lines ?? []).filter(
      (entry) =>
        ids.includes(entry.id) &&
        !manifest.lines.some((done) => done.id === entry.id),
    );
    const ordered = [...manifest.lines, ...pending].sort(
      (a, b) => ids.indexOf(a.id) - ids.indexOf(b.id),
    );
    await writeFile(
      MANIFEST_PATH,
      JSON.stringify({ lines: ordered }, null, 2) + "\n",
    );
  };

  for (const line of lines) {
    const hash = createHash("sha256")
      .update(JSON.stringify([line.text, line.voiceId, modelId]))
      .digest("hex");
    const cached = previous?.lines.find(
      (entry) => entry.id === line.id && entry.hash === hash,
    );
    const importSource = imports.get(line.id);
    const requested = force || (only?.includes(line.id) ?? false);

    if (
      !importSource &&
      !requested &&
      cached &&
      (await fileExists(cached.file))
    ) {
      console.log(`✓ ${line.id} (unchanged)`);
      manifest.lines.push(cached);
      continue;
    }

    if (!importSource && (!apiKey || (only && !only.includes(line.id)))) {
      console.log(`– ${line.id} (skipped, no up-to-date audio)`);
      continue;
    }

    let audio: Buffer;
    let extension = ".mp3";
    let captions: Caption[] = [];
    if (importSource) {
      const source = await readSource(importSource);
      audio = source.audio;
      if (AUDIO_EXTENSIONS.includes(source.extension.toLowerCase())) {
        extension = source.extension.toLowerCase();
      }
    } else {
      const speech = await synthesize(line.text, line.voiceId);
      audio = Buffer.from(speech.audio_base64, "base64");
      captions = speech.alignment ? alignmentToCaptions(speech.alignment) : [];
    }

    // The content hash in the name makes Studio pick up new audio instead of a cached file.
    const contentHash = createHash("sha256").update(audio).digest("hex");
    const fileName = `${line.id}-${contentHash.slice(0, 8)}${extension}`;
    const filePath = path.join(OUTPUT_DIR, fileName);
    await writeFile(filePath, audio);

    let durationInSeconds: number;
    try {
      durationInSeconds = await getDurationInSeconds(filePath);
    } catch {
      await rm(filePath);
      throw new Error(
        `The audio for line "${line.id}" could not be read as an audio file.`,
      );
    }

    const entry: LineVoiceover = {
      id: line.id,
      text: line.text,
      hash,
      file: `voiceover/${fileName}`,
      durationInSeconds,
      captions,
    };
    manifest.lines.push(entry);
    console.log(
      `✓ ${line.id} (${importSource ? "imported" : "generated"}, ${durationInSeconds.toFixed(2)}s)`,
    );

    // Save after every line so a later failure does not waste the credits already spent.
    await saveManifest();
  }

  await saveManifest();

  const finalManifest = await readManifest();
  const keep = new Set(
    (finalManifest?.lines ?? []).map((entry) => path.basename(entry.file)),
  );
  for (const file of await readdir(OUTPUT_DIR)) {
    if (file !== "manifest.json" && !keep.has(file)) {
      await rm(path.join(OUTPUT_DIR, file));
    }
  }
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
