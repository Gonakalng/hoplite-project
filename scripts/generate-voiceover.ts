// Generates one MP3 per scene with ElevenLabs, plus a manifest holding each
// clip's duration and word-level captions for Remotion to read.
//
//   pnpm voiceover                         only scenes whose text or voice changed
//   pnpm voiceover --force                 regenerate everything
//   pnpm voiceover --import <id>=<source>  use existing audio (file path or URL) for a scene,
//                                          e.g. a take made with the ElevenLabs MCP server

import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Caption } from "@remotion/captions";
import { ALL_FORMATS, FilePathSource, Input } from "mediabunny";
import { scenes, voice } from "../src/voiceover/script.ts";
import type {
  SceneVoiceover,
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

const apiKey = process.env.ELEVENLABS_API_KEY;
const baseUrl = process.env.ELEVENLABS_BASE_URL || "https://api.elevenlabs.io";
const voiceId = process.env.ELEVENLABS_VOICE_ID || voice.voiceId;
const modelId = process.env.ELEVENLABS_MODEL_ID || voice.modelId;
const force = process.argv.includes("--force");

const synthesize = async (text: string): Promise<TimestampedSpeech> => {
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
const alignmentToCaptions = (alignment: Alignment): Caption[] => {
  const captions: Caption[] = [];
  let word = "";
  let startMs = 0;
  let endMs = 0;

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
    return JSON.parse(await readFile(MANIFEST_PATH, "utf8"));
  } catch {
    return null;
  }
};

const fileExists = (file: string) =>
  readFile(path.join(OUTPUT_DIR, "..", file)).then(
    () => true,
    () => false,
  );

const AUDIO_EXTENSIONS = [".mp3", ".wav", ".m4a", ".ogg", ".opus", ".flac"];

// `--import <sceneId>=<file path or URL>`, repeatable.
const parseImports = () => {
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
      throw new Error("Use --import <sceneId>=<file path or URL>.");
    }

    if (!scenes.some((scene) => scene.id === id)) {
      throw new Error(
        `--import: no scene with id "${id}" in src/voiceover/script.ts.`,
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
  const imports = parseImports();
  if (!apiKey && imports.size === 0) {
    throw new Error(
      "ELEVENLABS_API_KEY is not set. Copy .env.example to .env and add your key, or pass existing audio with --import <sceneId>=<file path or URL>.",
    );
  }

  const ids = scenes.map((scene) => scene.id);
  const duplicate = ids.find((id, i) => ids.indexOf(id) !== i);
  if (duplicate) {
    throw new Error(`Scene id "${duplicate}" is used more than once.`);
  }

  await mkdir(OUTPUT_DIR, { recursive: true });
  const previous = await readManifest();
  const manifest: VoiceoverManifest = { scenes: [] };

  // Entries of scenes not processed yet are kept, so a failure midway loses nothing.
  const saveManifest = async () => {
    const pending = (previous?.scenes ?? []).filter(
      (entry) =>
        ids.includes(entry.id) &&
        !manifest.scenes.some((done) => done.id === entry.id),
    );
    await writeFile(
      MANIFEST_PATH,
      JSON.stringify({ scenes: [...manifest.scenes, ...pending] }, null, 2) +
        "\n",
    );
  };

  for (const scene of scenes) {
    const hash = createHash("sha256")
      .update(JSON.stringify([scene.text, voiceId, modelId]))
      .digest("hex");
    const cached = previous?.scenes.find(
      (entry) => entry.id === scene.id && entry.hash === hash,
    );
    const importSource = imports.get(scene.id);

    if (!importSource && cached && !force && (await fileExists(cached.file))) {
      console.log(`✓ ${scene.id} (unchanged)`);
      manifest.scenes.push(cached);
      continue;
    }

    if (!importSource && !apiKey) {
      console.log(`– ${scene.id} (no audio: not imported, and no API key set)`);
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
      const speech = await synthesize(scene.text);
      audio = Buffer.from(speech.audio_base64, "base64");
      captions = speech.alignment ? alignmentToCaptions(speech.alignment) : [];
    }

    // The content hash in the name makes Studio pick up new audio instead of a cached file.
    const contentHash = createHash("sha256").update(audio).digest("hex");
    const fileName = `${scene.id}-${contentHash.slice(0, 8)}${extension}`;
    const filePath = path.join(OUTPUT_DIR, fileName);
    await writeFile(filePath, audio);

    let durationInSeconds: number;
    try {
      durationInSeconds = await getDurationInSeconds(filePath);
    } catch {
      await rm(filePath);
      throw new Error(
        `The audio for scene "${scene.id}" could not be read as an audio file.`,
      );
    }

    const entry: SceneVoiceover = {
      id: scene.id,
      text: scene.text,
      hash,
      file: `voiceover/${fileName}`,
      durationInSeconds,
      captions,
    };
    manifest.scenes.push(entry);
    console.log(
      `✓ ${scene.id} (${importSource ? "imported" : "generated"}, ${durationInSeconds.toFixed(2)}s)`,
    );

    // Save after every scene so a later failure does not waste the credits already spent.
    await saveManifest();
  }

  await saveManifest();

  const keep = new Set(
    manifest.scenes.map((entry) => path.basename(entry.file)),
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
