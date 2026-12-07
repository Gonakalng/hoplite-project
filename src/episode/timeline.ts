import { CalculateMetadataFunction, staticFile } from "remotion";
import { LineVoiceover, VoiceoverManifest } from "../voiceover/types";
import { episode, EpisodeLine, EpisodeShot } from "./script";

export const FPS = 30;
const LEAD_IN_SECONDS = 0.5;
const GAP_SECONDS = 0.3;
const TAIL_SECONDS = 0.8;
// Used to time lines that have no audio yet.
const ESTIMATED_WORDS_PER_SECOND = 2.5;

export type TimedLine = EpisodeLine & {
  voiceover: LineVoiceover | null;
  /** Frame within the shot at which the line starts. */
  from: number;
  durationInFrames: number;
};

export type TimedShot = Omit<EpisodeShot, "lines"> & {
  lines: TimedLine[];
  durationInFrames: number;
};

export type EpisodeProps = {
  shots: TimedShot[];
};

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
    const manifest = await response.json();
    return Array.isArray(manifest.lines) ? manifest : null;
  } catch {
    return null;
  }
};

const spokenWords = (text: string) =>
  text
    .replace(/\[[^\]]*\]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;

const frames = (seconds: number) => Math.round(seconds * FPS);

// Every shot is as long as its voiceover, so the picture always follows the audio.
export const calculateEpisodeMetadata: CalculateMetadataFunction<
  EpisodeProps
> = async ({ abortSignal }) => {
  const manifest = await loadManifest(abortSignal);

  const shots = episode.map((shot): TimedShot => {
    let cursor = frames(shot.leadIn ?? LEAD_IN_SECONDS);
    const lines = shot.lines.map((line): TimedLine => {
      // Audio made from an older version of the text is ignored until `pnpm voiceover` runs again.
      const voiceover =
        manifest?.lines.find(
          (entry) => entry.id === line.id && entry.text === line.text,
        ) ?? null;
      const seconds = voiceover
        ? voiceover.durationInSeconds
        : spokenWords(line.text) / ESTIMATED_WORDS_PER_SECOND;
      const durationInFrames = Math.ceil(seconds * FPS);
      const timed = { ...line, voiceover, from: cursor, durationInFrames };
      cursor += durationInFrames + frames(GAP_SECONDS + (line.pauseAfter ?? 0));
      return timed;
    });

    return {
      ...shot,
      lines,
      durationInFrames: cursor + frames(shot.tail ?? TAIL_SECONDS),
    };
  });

  return {
    durationInFrames: shots.reduce(
      (total, shot) => total + shot.durationInFrames,
      0,
    ),
    props: { shots },
  };
};
