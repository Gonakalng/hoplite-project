// Generates one MP3 per scene with ElevenLabs, plus a manifest holding each
// clip's duration and word-level captions for Remotion to read.
//
//   pnpm voiceover           only scenes whose text or voice changed
//   pnpm voiceover --force   regenerate everything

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

const main = async () => {
  if (!apiKey) {
    throw new Error(
      "ELEVENLABS_API_KEY is not set. Copy .env.example to .env and add your key.",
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

  for (const scene of scenes) {
    const hash = createHash("sha256")
      .update(JSON.stringify([scene.text, voiceId, modelId]))
      .digest("hex");
    const cached = previous?.scenes.find(
      (entry) => entry.id === scene.id && entry.hash === hash,
    );

    if (cached && !force && (await fileExists(cached.file))) {
      console.log(`✓ ${scene.id} (unchanged)`);
      manifest.scenes.push(cached);
      continue;
    }

    const speech = await synthesize(scene.text);
    // The hash in the name makes Studio pick up regenerated audio instead of a cached file.
    const fileName = `${scene.id}-${hash.slice(0, 8)}.mp3`;
    const filePath = path.join(OUTPUT_DIR, fileName);
    await writeFile(filePath, Buffer.from(speech.audio_base64, "base64"));

    const entry: SceneVoiceover = {
      id: scene.id,
      text: scene.text,
      hash,
      file: `voiceover/${fileName}`,
      durationInSeconds: await getDurationInSeconds(filePath),
      captions: speech.alignment ? alignmentToCaptions(speech.alignment) : [],
    };
    manifest.scenes.push(entry);
    console.log(
      `✓ ${scene.id} (generated, ${entry.durationInSeconds.toFixed(2)}s)`,
    );

    // Write after every scene so a later failure does not waste the credits already spent.
    await writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n");
  }

  await writeFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n");

  const keep = new Set(
    manifest.scenes.map((entry) => path.basename(entry.file)),
  );
  for (const file of await readdir(OUTPUT_DIR)) {
    if (file.endsWith(".mp3") && !keep.has(file)) {
      await rm(path.join(OUTPUT_DIR, file));
    }
  }
};

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
