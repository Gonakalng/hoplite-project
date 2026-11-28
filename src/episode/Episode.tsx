import { Audio } from "@remotion/media";
import React from "react";
import {
  AbsoluteFill,
  interpolate,
  Sequence,
  Series,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Captions } from "../Captions";
import { Egor } from "../characters/Egor";
import { Stepan } from "../characters/Stepan";
import { fontFamily } from "../fonts";
import { Backdrop } from "./Backdrop";
import { cast, SpeakerId } from "./script";
import { EpisodeProps, TimedLine, TimedShot } from "./timeline";

const ACCENT: Record<SpeakerId, string> = {
  narrator: "#e9e4da",
  egor: "#f2b441",
  stepan: "#e2574c",
  director: "#7fb3e6",
  teacher: "#b99be8",
};

const PORTRAIT = 260;

const Portrait: React.FC<{ speaker: SpeakerId }> = ({ speaker }) => {
  if (speaker === "egor") {
    return (
      <Egor
        scale={PORTRAIT / 254}
        crop={{ x: -117, y: -967, width: 254, height: 254 }}
      />
    );
  }
  if (speaker === "stepan") {
    return (
      <Stepan
        scale={PORTRAIT / 254}
        crop={{ x: -127, y: -885, width: 254, height: 254 }}
      />
    );
  }
  return (
    <div
      style={{
        width: PORTRAIT,
        height: PORTRAIT,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 120,
        fontWeight: 800,
        color: "rgba(255,255,255,0.85)",
      }}
    >
      {speaker === "narrator" ? "🎙" : cast[speaker].name[0]}
    </div>
  );
};

const Line: React.FC<{ line: TimedLine }> = ({ line }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({
    frame,
    fps,
    config: { damping: 200 },
    durationInFrames: 8,
  });
  const accent = ACCENT[line.speaker];

  return (
    <AbsoluteFill>
      {line.voiceover ? <Audio src={staticFile(line.voiceover.file)} /> : null}
      <div
        style={{
          position: "absolute",
          left: 70,
          bottom: 70,
          width: PORTRAIT,
          height: PORTRAIT,
          borderRadius: 28,
          overflow: "hidden",
          border: `6px solid ${accent}`,
          background: "linear-gradient(180deg, #d9d2c6 0%, #b9b0a1 100%)",
          opacity: enter,
          translate: `0px ${interpolate(enter, [0, 1], [24, 0])}px`,
        }}
      >
        <Portrait speaker={line.speaker} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 70,
          bottom: 70 + PORTRAIT + 14,
          padding: "6px 18px",
          borderRadius: 999,
          backgroundColor: accent,
          color: "#16120f",
          fontSize: 30,
          fontWeight: 800,
          opacity: enter,
        }}
      >
        {cast[line.speaker].name}
      </div>
      <AbsoluteFill style={{ left: 260, background: "none" }}>
        <Captions
          captions={line.voiceover?.captions ?? []}
          fallbackText={line.text.replace(/\[[^\]]*\]\s*/g, "")}
          highlightColor={accent}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Stamp: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const hit = spring({ frame, fps, config: { damping: 12, stiffness: 180 } });

  return (
    <AbsoluteFill style={{ alignItems: "center", paddingTop: 150 }}>
      <div
        style={{
          padding: "18px 40px",
          border: "8px solid #e23b2e",
          borderRadius: 14,
          color: "#e23b2e",
          backgroundColor: "rgba(255, 250, 240, 0.92)",
          fontSize: 76,
          fontWeight: 800,
          letterSpacing: 2,
          rotate: "-4deg",
          scale: interpolate(hit, [0, 1], [2.2, 1]),
          opacity: interpolate(hit, [0, 0.3], [0, 1], {
            extrapolateRight: "clamp",
          }),
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

const Shot: React.FC<{ shot: TimedShot; index: number }> = ({
  shot,
  index,
}) => {
  const { fps } = useVideoConfig();
  const lastLine = shot.lines[shot.lines.length - 1];

  return (
    <AbsoluteFill>
      <Backdrop location={shot.location} registerGone={shot.registerGone} />
      <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 70,
          top: 50,
          color: "#ffffff",
          fontSize: 34,
          fontWeight: 800,
          textShadow: "0 2px 10px rgba(0,0,0,0.6)",
        }}
      >
        {index + 1}. {shot.title}
        {shot.action ? (
          <span style={{ fontWeight: 500, opacity: 0.8 }}>
            {" "}
            · {shot.action}
          </span>
        ) : null}
      </div>
      {shot.onScreen ? (
        // Lands on the last line of the shot, where the joke pays off.
        <Sequence from={lastLine.from} name="Надпись">
          <Stamp text={shot.onScreen} />
        </Sequence>
      ) : null}
      {shot.lines.map((line) => (
        <Sequence
          key={line.id}
          name={`${cast[line.speaker].name}: ${line.id}`}
          from={line.from}
          durationInFrames={line.durationInFrames + Math.round(0.3 * fps)}
        >
          <Line line={line} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

export const Episode: React.FC<EpisodeProps> = ({ shots }) => (
  <AbsoluteFill style={{ backgroundColor: "#111111", fontFamily }}>
    <Series>
      {shots.map((shot, index) => (
        <Series.Sequence
          key={shot.id}
          name={shot.title}
          durationInFrames={shot.durationInFrames}
        >
          <Shot shot={shot} index={index} />
        </Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
);
