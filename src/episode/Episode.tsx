import { Audio } from "@remotion/media";
import React from "react";
import {
  AbsoluteFill,
  Sequence,
  Series,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { fontFamily } from "../fonts";
import { BottomShade, CutFlash } from "./fx";
import { cast } from "./script";
import { DIRECTORS, PlainShot } from "./shots";
import { Subtitle } from "./Subtitles";
import { EpisodeProps, TimedShot } from "./timeline";

const Shot: React.FC<{ shot: TimedShot; first: boolean }> = ({
  shot,
  first,
}) => {
  const Direct = DIRECTORS[shot.id] ?? PlainShot;

  return (
    <AbsoluteFill>
      <Direct shot={shot} />
      <BottomShade />
      {shot.lines.map((line) => (
        <Sequence
          key={line.id}
          name={`${cast[line.speaker].name}: ${line.id}`}
          from={line.from}
          durationInFrames={line.durationInFrames + 9}
        >
          {line.voiceover ? (
            <Audio src={staticFile(line.voiceover.file)} />
          ) : null}
          <Subtitle line={line} />
        </Sequence>
      ))}
      {first ? null : <CutFlash />}
    </AbsoluteFill>
  );
};

/** Thin bar along the bottom showing how far into the episode we are. */
const Progress: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        bottom: 0,
        height: 10,
        width: `${(frame / Math.max(1, durationInFrames - 1)) * 100}%`,
        backgroundColor: "#ffe14a",
      }}
    />
  );
};

export const Episode: React.FC<EpisodeProps> = ({ shots }) => (
  <AbsoluteFill style={{ backgroundColor: "#0e0c0b", fontFamily }}>
    <Series>
      {shots.map((shot, index) => (
        <Series.Sequence
          key={shot.id}
          name={shot.title}
          durationInFrames={shot.durationInFrames}
        >
          <Shot shot={shot} first={index === 0} />
        </Series.Sequence>
      ))}
    </Series>
    <Progress />
  </AbsoluteFill>
);
