// The narration. Edit this file, then run `pnpm voiceover` to regenerate audio.
// Imported by both the Remotion bundle and the Node script, so keep it dependency-free.

export type SceneScript = {
  /** Stable identifier, used for the audio file name. */
  id: string;
  /** Shown on screen. */
  title: string;
  /** Spoken by ElevenLabs. */
  text: string;
};

// ELEVENLABS_VOICE_ID / ELEVENLABS_MODEL_ID override these when set.
export const voice = {
  voiceId: "JBFqnCBsd6RMkjVDRZzb",
  modelId: "eleven_multilingual_v2",
};

export const scenes: SceneScript[] = [
  {
    id: "intro",
    title: "Remotion + ElevenLabs",
    text: "This video is written in React and narrated by ElevenLabs.",
  },
  {
    id: "workflow",
    title: "One script, one command",
    text: "Edit the script, run one command, and every scene gets a fresh voiceover.",
  },
  {
    id: "sync",
    title: "Always in sync",
    text: "Scene lengths and captions follow the audio automatically.",
  },
];
