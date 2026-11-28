import type { Caption } from "@remotion/captions";

export type SceneVoiceover = {
  id: string;
  /** The narration this audio was generated from. */
  text: string;
  /** Hash of text + voice + model, used to skip unchanged scenes. */
  hash: string;
  /** Path relative to `public/`, for `staticFile()`. */
  file: string;
  durationInSeconds: number;
  /** One caption per spoken word. */
  captions: Caption[];
};

/** Shape of `public/voiceover/manifest.json`, written by `pnpm voiceover`. */
export type VoiceoverManifest = {
  scenes: SceneVoiceover[];
};
