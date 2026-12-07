import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Egor, EGOR_HEIGHT_CM } from "../characters/Egor";
import { Stepan, STEPAN_HEIGHT_CM } from "../characters/Stepan";
import { View } from "../characters/svg";
import { FPS, TimedLine } from "./timeline";

export const W = 1920;
export const H = 1080;

/** Pre-rendered sets in `public/backgrounds`, made by `pnpm backgrounds`. */
export type BgName =
  | "classroom"
  | "classroom-empty-desk"
  | "corridor"
  | "corridor-open"
  | "restroom"
  | "booth1"
  | "booth2"
  | "booth3"
  | "booth3-open"
  | "teacher-toilet";

export const Bg: React.FC<{ name: BgName }> = ({ name }) => (
  <Img
    src={staticFile(`backgrounds/${name}.jpg`)}
    style={{ position: "absolute", width: W, height: H }}
  />
);

export const tween = (
  frame: number,
  from: number,
  to: number,
  a: number,
  b: number,
  easing: (t: number) => number = Easing.inOut(Easing.cubic),
) =>
  interpolate(frame, [from, Math.max(to, from + 1)], [a, b], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing,
  });

export type Vec = [number, number];

/** A shake that starts at `start` and dies out over `duration` frames. */
export const shakeAt = (
  frame: number,
  start: number,
  duration: number,
  amplitude: number,
): Vec => {
  const t = frame - start;
  if (t < 0 || t > duration) {
    return [0, 0];
  }
  const k = amplitude * (1 - t / duration);
  return [Math.sin(t * 2.7) * k, Math.cos(t * 3.9) * k * 0.7];
};

export const addShake = (...shakes: Vec[]): Vec => [
  shakes.reduce((sum, s) => sum + s[0], 0),
  shakes.reduce((sum, s) => sum + s[1], 0),
];

export const endOf = (line: TimedLine) => line.from + line.durationInFrames;

/** Length of a sequence from `from` to `to`, never shorter than one frame. */
export const span = (from: number, to: number) => Math.max(1, to - from);

/** Frame within the shot at which a word of the line is spoken. */
export const cue = (line: TimedLine, word: string, fallback = 0.5) => {
  const caption = line.voiceover?.captions.find((c) =>
    c.text
      .toLowerCase()
      .replace(/[^a-zа-яё0-9]/g, "")
      .startsWith(word),
  );
  return (
    line.from +
    Math.round(
      caption
        ? (caption.startMs / 1000) * FPS
        : line.durationInFrames * fallback,
    )
  );
};

/**
 * Zooms and pans everything inside it. `fx`, `fy` is the point of the set kept
 * in the middle of the frame; the view never leaves the 1920×1080 set.
 */
export const Camera: React.FC<{
  zoom?: number;
  fx?: number;
  fy?: number;
  shake?: Vec;
  blur?: number;
  children: React.ReactNode;
}> = ({
  zoom = 1,
  fx = W / 2,
  fy = H / 2,
  shake = [0, 0],
  blur = 0,
  children,
}) => {
  // A little overscan leaves room for shakes without showing the edge of the set.
  const z = Math.max(zoom, 1.03);
  const clamp = (v: number, size: number) =>
    Math.min(-20, Math.max(size * (1 - z) + 20, v));
  const tx = clamp(W / 2 - fx * z, W) + shake[0];
  const ty = clamp(H / 2 - fy * z, H) + shake[1];

  return (
    <AbsoluteFill
      style={{
        transformOrigin: "0 0",
        translate: `${tx}px ${ty}px`,
        scale: z,
        filter: blur ? `blur(${blur}px)` : undefined,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

const CAST = {
  egor: { Body: Egor, heightCm: EGOR_HEIGHT_CM },
  stepan: { Body: Stepan, heightCm: STEPAN_HEIGHT_CM },
} as const;

export type Who = keyof typeof CAST;

// Memoised so the heavy character SVG is not rebuilt on every frame.
const Sprite = React.memo(function Sprite({
  who,
  view,
  scale,
  visible,
}: {
  who: Who;
  view: View;
  scale: number;
  visible: number;
}) {
  const { Body, heightCm } = CAST[who];
  return (
    <Body
      view={view}
      scale={scale}
      crop={{ x: -230, y: -(heightCm * 5 + 80), width: 460, height: visible }}
    />
  );
});

const speaking = (line: TimedLine | null | undefined, frame: number) => {
  if (!line || frame < line.from || frame > endOf(line)) {
    return 0;
  }
  const captions = line.voiceover?.captions ?? [];
  if (captions.length === 0) {
    return 1;
  }
  const ms = ((frame - line.from) / FPS) * 1000;
  return captions.some((c) => ms >= c.startMs - 40 && ms <= c.endMs + 60)
    ? 1
    : 0;
};

/** `floorY` for a close-up that puts the top of a head at `crownY`. */
export const closeUp = (crownY: number, heightCm: number, pxPerCm: number) =>
  crownY + heightCm * pxPerCm;

/**
 * A character standing with their feet at (`x`, `floorY`). While `talk` is
 * being spoken they bob on every word.
 */
export const Actor: React.FC<{
  who: Who;
  view?: View;
  x: number;
  floorY: number;
  pxPerCm: number;
  flip?: boolean;
  talk?: TimedLine | null;
  dx?: number;
  dy?: number;
  rotate?: number;
  scale?: number;
  opacity?: number;
  filter?: string;
}> = ({
  who,
  view = "front",
  x,
  floorY,
  pxPerCm,
  flip = false,
  talk,
  dx = 0,
  dy = 0,
  rotate = 0,
  scale = 1,
  opacity,
  filter,
}) => {
  const frame = useCurrentFrame();
  const k = pxPerCm / 5;
  const bodyHeight = CAST[who].heightCm * 5 + 80;
  const top = floorY - bodyHeight * k;
  // Only the part inside the frame is drawn; close-ups would otherwise paint a 2000px body.
  const visible = Math.max(
    10,
    Math.min(bodyHeight + 10, Math.ceil((H + 60 - top) / k)),
  );
  const amount =
    (speaking(talk, frame) +
      speaking(talk, frame - 1) +
      speaking(talk, frame - 2)) /
    3;
  const beat = Math.sin(frame * 0.55);
  const bob = Math.abs(beat) * amount * pxPerCm * 0.9;
  const breathe = Math.sin(frame * 0.08 + x) * 0.004;

  return (
    <div
      style={{
        position: "absolute",
        left: x - 230 * k,
        top,
        width: 460 * k,
        transformOrigin: `${230 * k}px ${Math.min(bodyHeight * k, H - top)}px`,
        translate: `${dx}px ${dy - bob}px`,
        rotate: `${rotate + beat * amount * 0.7}deg`,
        scale: scale * (1 + breathe + amount * 0.012),
        opacity,
        filter,
      }}
    >
      <div style={{ scale: flip ? "-1 1" : undefined }}>
        <Sprite who={who} view={view} scale={k} visible={visible} />
      </div>
    </div>
  );
};
