import {
  CalculateMetadataFunction,
  Composition,
  staticFile,
  Still,
} from "remotion";
import { CharacterSheet } from "./characters/CharacterSheet";
import { TurnaroundStills } from "./characters/turnaround";
import { LocationStills } from "./locations";
import { Main, MainProps } from "./Main";
import { scenes } from "./voiceover/script";
import { VoiceoverManifest } from "./voiceover/types";

const FPS = 30;
// Breathing room after each scene's narration.
const SCENE_PADDING_SECONDS = 0.6;
// Used to time scenes that have no audio yet.
const ESTIMATED_WORDS_PER_SECOND = 2.5;

const loadManifest = async (
  abortSignal: AbortSignal,
): Promise<VoiceoverManifest | null> => {
  const response = await fetch(staticFile("voiceover/manifest.json"), {
    signal: abortSignal,
  });
  if (!response.ok) {
    return null;
  }

  try {
    return await response.json();
  } catch {
    return null;
  }
};

const calculateMetadata: CalculateMetadataFunction<MainProps> = async ({
  abortSignal,
}) => {
  const manifest = await loadManifest(abortSignal);

  const timedScenes = scenes.map((scene) => {
    // Audio generated from an older version of the text is ignored until `pnpm voiceover` runs again.
    const voiceover =
      manifest?.scenes.find(
        (entry) => entry.id === scene.id && entry.text === scene.text,
      ) ?? null;
    const seconds = voiceover
      ? voiceover.durationInSeconds
      : scene.text.split(/\s+/).length / ESTIMATED_WORDS_PER_SECOND;

    return {
      ...scene,
      voiceover,
      durationInFrames: Math.ceil((seconds + SCENE_PADDING_SECONDS) * FPS),
    };
  });

  return {
    durationInFrames: timedScenes.reduce(
      (total, scene) => total + scene.durationInFrames,
      0,
    ),
    props: { scenes: timedScenes },
  };
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Main"
        component={Main}
        durationInFrames={1}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{ scenes: [] }}
        calculateMetadata={calculateMetadata}
      />
      <Still
        id="Characters"
        component={CharacterSheet}
        width={1920}
        height={1080}
      />
      <TurnaroundStills />
      <LocationStills />
    </>
  );
};
