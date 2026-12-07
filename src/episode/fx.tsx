import React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  random,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Stepan } from "../characters/Stepan";
import { Actor } from "./stage";

// Overlays and gags. Each one animates from frame 0 of the <Sequence> it is put in.

const INK = "#16120f";
const CREAM = "#fffdf5";
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const at = (x: number, y: number): React.CSSProperties => ({
  position: "absolute",
  left: x,
  top: y,
  translate: "-50% -50%",
});

const useIn = (delay = 0, damping = 12, stiffness = 170) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: frame - delay, fps, config: { damping, stiffness } });
};

/** 1 → 0 over the last frames of the enclosing sequence. */
const useOut = (tail = 6) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  return interpolate(
    frame,
    [durationInFrames - tail, durationInFrames],
    [1, 0],
    CLAMP,
  );
};

export const Tint: React.FC<{ color: string; opacity: number }> = ({
  color,
  opacity,
}) => <AbsoluteFill style={{ backgroundColor: color, opacity }} />;

/** Darkens the bottom of the frame so subtitles stay readable. */
export const BottomShade: React.FC = () => (
  <AbsoluteFill
    style={{
      background:
        "linear-gradient(180deg, rgba(0,0,0,0) 62%, rgba(0,0,0,0.5) 100%), radial-gradient(ellipse at 50% 45%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.3) 100%)",
    }}
  />
);

export const CutFlash: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#fff",
        opacity: interpolate(frame, [0, 5], [0.7, 0], CLAMP),
      }}
    />
  );
};

export const Stamp: React.FC<{
  text: string;
  x: number;
  y: number;
  size?: number;
  color?: string;
  rotate?: number;
}> = ({ text, x, y, size = 72, color = "#e23b2e", rotate = -4 }) => {
  const hit = useIn(0, 12, 180);
  const out = useOut();
  return (
    <div
      style={{
        ...at(x, y),
        rotate: `${rotate}deg`,
        scale: interpolate(hit, [0, 1], [2.4, 1]),
        opacity: Math.min(interpolate(hit, [0, 0.3], [0, 1], CLAMP), out),
        padding: "14px 36px",
        border: `8px solid ${color}`,
        borderRadius: 14,
        color,
        backgroundColor: "rgba(255, 250, 240, 0.95)",
        fontSize: size,
        fontWeight: 800,
        letterSpacing: 2,
        whiteSpace: "nowrap",
        boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
      }}
    >
      {text}
    </div>
  );
};

/** Comic-book impact word. */
export const Impact: React.FC<{
  text: string;
  x: number;
  y: number;
  size?: number;
  color?: string;
  rotate?: number;
}> = ({ text, x, y, size = 150, color = "#ffe14a", rotate = -8 }) => {
  const frame = useCurrentFrame();
  const pop = useIn(0, 8, 220);
  const out = useOut(5);
  return (
    <div
      style={{
        ...at(x, y),
        rotate: `${rotate + Math.sin(frame * 0.9) * 1.5}deg`,
        scale: interpolate(pop, [0, 1], [0.3, 1]),
        opacity: out,
        fontSize: size,
        fontWeight: 800,
        lineHeight: 1,
        color,
        WebkitTextStroke: `${size * 0.1}px ${INK}`,
        paintOrder: "stroke fill",
        textShadow: `0 ${size * 0.07}px 0 ${INK}`,
        whiteSpace: "nowrap",
      }}
    >
      {text}
    </div>
  );
};

/** Freeze-frame character intro: "ИМЯ. РОЛЬ. ХАРАКТЕРИСТИКА". */
export const IntroCard: React.FC<{ text: string; x: number; y: number }> = ({
  text,
  x,
  y,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const out = useOut();
  const parts = text
    .split(".")
    .map((part) => part.trim())
    .filter(Boolean);
  return (
    <div
      style={{
        ...at(x, y),
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10,
        opacity: out,
      }}
    >
      {parts.map((part, i) => {
        const pop = spring({
          frame: frame - i * 14,
          fps,
          config: { damping: 11, stiffness: 190 },
        });
        return (
          <div
            key={part}
            style={{
              scale: interpolate(pop, [0, 1], [1.8, 1]),
              opacity: interpolate(pop, [0, 0.3], [0, 1], CLAMP),
              rotate: `${i % 2 === 0 ? -2 : 1.5}deg`,
              padding: i === 0 ? "6px 40px" : "4px 28px",
              backgroundColor: i === 0 ? "#ffe14a" : INK,
              color: i === 0 ? INK : "#fff",
              border: `6px solid ${INK}`,
              fontSize: i === 0 ? 124 : 66,
              fontWeight: 800,
              lineHeight: 1.1,
              whiteSpace: "nowrap",
              boxShadow: "0 10px 0 rgba(0,0,0,0.35)",
            }}
          >
            {part}
          </div>
        );
      })}
    </div>
  );
};

export const TitleSting: React.FC<{ title: string; subtitle: string }> = ({
  title,
  subtitle,
}) => {
  const pop = useIn(3, 9, 200);
  const sub = useIn(14, 14);
  return (
    <AbsoluteFill style={{ backgroundColor: "rgba(20, 10, 8, 0.45)" }}>
      <div
        style={{
          ...at(960, 450),
          scale: interpolate(pop, [0, 1], [3, 1]),
          opacity: interpolate(pop, [0, 0.25], [0, 1], CLAMP),
          rotate: "-3deg",
          fontSize: 220,
          fontWeight: 800,
          color: "#fff",
          textShadow: `12px 12px 0 #c8201a, 12px 12px 0 ${INK}`,
          WebkitTextStroke: `10px ${INK}`,
          paintOrder: "stroke fill",
          whiteSpace: "nowrap",
        }}
      >
        {title}
      </div>
      <div
        style={{
          ...at(960, 640),
          scale: sub,
          padding: "10px 34px",
          borderRadius: 999,
          backgroundColor: "#ffe14a",
          border: `6px solid ${INK}`,
          color: INK,
          fontSize: 50,
          fontWeight: 800,
          whiteSpace: "nowrap",
        }}
      >
        {subtitle}
      </div>
    </AbsoluteFill>
  );
};

export const LocationCard: React.FC<{ title: string; note: string }> = ({
  title,
  note,
}) => {
  const slide = useIn(4, 16, 140);
  return (
    <div
      style={{
        position: "absolute",
        left: 70,
        top: 70,
        translate: `${(slide - 1) * 900}px 0px`,
        padding: "14px 34px 16px",
        backgroundColor: INK,
        borderLeft: "16px solid #ffe14a",
        color: "#fff",
      }}
    >
      <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05 }}>
        {title}
      </div>
      <div style={{ fontSize: 38, fontWeight: 500, color: "#ffe14a" }}>
        {note}
      </div>
    </div>
  );
};

export const BoothTitle: React.FC<{ n: number }> = ({ n }) => {
  const pop = useIn(1, 10, 210);
  const out = useOut();
  return (
    <div
      style={{
        ...at(960, 190),
        scale: interpolate(pop, [0, 1], [2.6, 1]) * out,
        opacity: out,
        rotate: "-2deg",
        padding: 14,
        background:
          "repeating-linear-gradient(45deg, #ffe14a 0 34px, #16120f 34px 68px)",
        boxShadow: "0 14px 0 rgba(0,0,0,0.4)",
      }}
    >
      <div
        style={{
          padding: "4px 54px 10px",
          backgroundColor: INK,
          color: "#fff",
          fontSize: 130,
          fontWeight: 800,
          lineHeight: 1.1,
          whiteSpace: "nowrap",
        }}
      >
        КАБИНКА <span style={{ color: "#ffe14a" }}>№{n}</span>
      </div>
    </div>
  );
};

export const NameTag: React.FC<{
  text: string;
  note?: string;
  x: number;
  y: number;
}> = ({ text, note, x, y }) => {
  const pop = useIn(0, 11, 200);
  const out = useOut();
  return (
    <div
      style={{
        ...at(x, y),
        scale: pop * out,
        rotate: "3deg",
        padding: "8px 30px 10px",
        backgroundColor: "#ffe14a",
        border: `6px solid ${INK}`,
        borderRadius: 16,
        color: INK,
        textAlign: "center",
        boxShadow: "0 8px 0 rgba(0,0,0,0.35)",
      }}
    >
      <div style={{ fontSize: 80, fontWeight: 800, lineHeight: 1.05 }}>
        {text}
      </div>
      {note ? (
        <div style={{ fontSize: 34, fontWeight: 500 }}>{note}</div>
      ) : null}
    </div>
  );
};

/** The cafeteria cutlet, in a round inset. */
export const CutletInset: React.FC<{ x: number; y: number }> = ({ x, y }) => {
  const frame = useCurrentFrame();
  const pop = useIn(0, 10, 190);
  const out = useOut();
  const wobble = Math.sin(frame * 0.5) * 3;
  return (
    <div style={{ ...at(x, y), scale: pop * out }}>
      <div
        style={{
          width: 360,
          height: 360,
          borderRadius: "50%",
          overflow: "hidden",
          background: "radial-gradient(circle at 50% 40%, #fff7df, #e9cf96)",
          border: `9px solid ${INK}`,
          boxShadow: "0 14px 0 rgba(0,0,0,0.35)",
        }}
      >
        <svg viewBox="0 0 360 360" width={360} height={360}>
          {[110, 180, 250].map((sx, i) => (
            <path
              key={sx}
              d={`M ${sx} 120 q 18 -22 0 -44 q -18 -22 0 -44`}
              stroke="#b9a37a"
              strokeWidth={8}
              strokeLinecap="round"
              fill="none"
              opacity={0.5 + 0.4 * Math.sin(frame * 0.2 + i)}
              transform={`translate(0 ${-((frame * 1.5 + i * 12) % 30)})`}
            />
          ))}
          <ellipse
            cx={180}
            cy={258}
            rx={150}
            ry={52}
            fill="#eef1f5"
            stroke={INK}
            strokeWidth={6}
          />
          <ellipse cx={180} cy={250} rx={112} ry={32} fill="#d3dae2" />
          <g transform={`rotate(${wobble} 180 220)`}>
            <path
              d="M 84 226 C 76 160 132 132 182 134 C 240 132 284 168 272 226 C 264 262 96 266 84 226 Z"
              fill="#7b4a22"
              stroke={INK}
              strokeWidth={6}
            />
            <ellipse cx={150} cy={160} rx={36} ry={12} fill="#a26a37" />
            {[
              [120, 220],
              [226, 232],
              [250, 190],
              [200, 250],
            ].map(([cx, cy]) => (
              <circle key={cx} cx={cx} cy={cy} r={7} fill="#5a3413" />
            ))}
            <ellipse cx={150} cy={196} rx={17} ry={19} fill="#fff" />
            <ellipse cx={210} cy={196} rx={17} ry={19} fill="#fff" />
            <circle cx={154} cy={200} r={8} fill={INK} />
            <circle cx={206} cy={200} r={8} fill={INK} />
            <path
              d="M 124 170 L 168 186 M 236 170 L 192 186"
              stroke={INK}
              strokeWidth={8}
              strokeLinecap="round"
            />
            <path
              d="M 146 232 Q 180 250 214 232 Q 180 240 146 232 Z"
              fill="#fff"
              stroke={INK}
              strokeWidth={5}
              strokeLinejoin="round"
            />
          </g>
        </svg>
      </div>
      <div
        style={{
          margin: "-26px auto 0",
          width: "fit-content",
          position: "relative",
          padding: "6px 24px",
          borderRadius: 999,
          backgroundColor: INK,
          color: "#fff",
          fontSize: 34,
          fontWeight: 800,
          whiteSpace: "nowrap",
        }}
      >
        столовская котлета
      </div>
    </div>
  );
};

export const ThreatMeter: React.FC<{
  x: number;
  y: number;
  label: string;
  value: string;
  /** Frame at which the verdict lands. */
  valueAt: number;
}> = ({ x, y, label, value, valueAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = useIn(0, 14);
  const fill = interpolate(frame, [4, 26], [0.08, 1], {
    ...CLAMP,
    easing: Easing.out(Easing.cubic),
  });
  const hit = spring({
    frame: frame - valueAt,
    fps,
    config: { damping: 10, stiffness: 200 },
  });
  return (
    <div
      style={{
        ...at(x, y),
        width: 600,
        scale: pop,
        padding: "20px 26px 22px",
        borderRadius: 24,
        backgroundColor: "rgba(20, 16, 14, 0.9)",
        border: "6px solid #fff",
        color: "#fff",
      }}
    >
      <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: 2 }}>
        {label}
      </div>
      <div
        style={{
          marginTop: 12,
          height: 46,
          borderRadius: 23,
          backgroundColor: "#3a332e",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${fill * 100}%`,
            height: "100%",
            background:
              "linear-gradient(90deg, #3fbf5a 0px, #f2c230 250px, #e2372b 440px, #8b0f0f 550px)",
            translate: `${frame > 26 ? Math.sin(frame * 2) * 2 : 0}px 0px`,
          }}
        />
      </div>
      <div
        style={{
          marginTop: 10,
          fontSize: 104,
          fontWeight: 800,
          lineHeight: 1,
          color: "#ff4a3d",
          opacity: frame >= valueAt ? 1 : 0,
          scale: interpolate(hit, [0, 1], [2.2, 1]),
          transformOrigin: "left center",
          rotate: "-3deg",
        }}
      >
        {value}
      </div>
    </div>
  );
};

export const Sweat: React.FC<{ x: number; y: number; n?: number }> = ({
  x,
  y,
  n = 7,
}) => {
  const frame = useCurrentFrame();
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const t = ((frame + i * 5) % 22) / 22;
        const angle = -Math.PI / 2 + (random(`sweat-${i}`) - 0.5) * 2.6;
        const reach = 150 + t * 170;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x + Math.cos(angle) * reach,
              top: y + Math.sin(angle) * reach + t * t * 70,
              width: 20,
              height: 30,
              borderRadius: "50% 50% 50% 50% / 64% 64% 36% 36%",
              backgroundColor: "#8fd3ff",
              border: `3px solid ${INK}`,
              opacity: 1 - t,
              rotate: `${((angle + Math.PI / 2) * 180) / Math.PI}deg`,
            }}
          />
        );
      })}
    </>
  );
};

/** Lines rushing in from the edges, for shouting. */
export const SpeedLines: React.FC = () => {
  const frame = useCurrentFrame();
  const out = useOut();
  const mask = "radial-gradient(ellipse at 50% 55%, transparent 48%, #000 80%)";
  return (
    <AbsoluteFill
      style={{
        background: `repeating-conic-gradient(from ${(frame % 3) * 7}deg at 50% 55%, rgba(255,255,255,0.9) 0deg 1.1deg, transparent 1.1deg 8deg)`,
        WebkitMaskImage: mask,
        maskImage: mask,
        opacity: out * 0.75,
      }}
    />
  );
};

/** Dashed outline where the cubicle door should be. Lives in set coordinates. */
export const MissingDoor: React.FC<{
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
}> = ({ x, y, width, height, label }) => {
  const frame = useCurrentFrame();
  const pop = useIn(4, 11);
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          width,
          height,
          boxSizing: "border-box",
          border: "10px dashed #ff3b30",
          borderRadius: 8,
          opacity: 0.45 + 0.45 * Math.abs(Math.sin(frame * 0.25)),
        }}
      />
      <div
        style={{
          ...at(x + width / 2, y + 110),
          scale: pop,
          rotate: "-3deg",
          padding: "8px 28px",
          backgroundColor: "#ff3b30",
          border: `6px solid ${INK}`,
          color: "#fff",
          fontSize: 62,
          fontWeight: 800,
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </div>
    </>
  );
};

/** Yellow "wet floor" sign; (`x`, `y`) is where it stands. */
export const WetSign: React.FC<{ x: number; y: number }> = ({ x, y }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const drop = spring({ frame, fps, config: { damping: 8, stiffness: 160 } });
  return (
    <svg
      width={200}
      height={280}
      viewBox="0 0 200 280"
      style={{
        position: "absolute",
        left: x - 100,
        top: y - 280,
        transformOrigin: "50% 100%",
        translate: `0px ${(drop - 1) * 500}px`,
        rotate: `${(1 - drop) * 20}deg`,
      }}
    >
      <ellipse cx={100} cy={270} rx={86} ry={10} fill="#000" opacity={0.25} />
      <path
        d="M 70 14 L 130 14 L 186 266 L 14 266 Z"
        fill="#ffd21f"
        stroke={INK}
        strokeWidth={7}
        strokeLinejoin="round"
      />
      <rect x={84} y={4} width={32} height={18} rx={6} fill={INK} />
      <path
        d="M 100 62 L 136 130 L 64 130 Z"
        fill="none"
        stroke={INK}
        strokeWidth={7}
        strokeLinejoin="round"
      />
      <rect x={96} y={84} width={8} height={24} rx={3} fill={INK} />
      <circle cx={100} cy={118} r={5} fill={INK} />
      <text
        x={100}
        y={184}
        textAnchor="middle"
        fontSize={34}
        fontWeight={800}
        fill={INK}
      >
        МОКРО
      </text>
      <text
        x={100}
        y={222}
        textAnchor="middle"
        fontSize={22}
        fontWeight={800}
        fill={INK}
      >
        ОЧЕНЬ
      </text>
    </svg>
  );
};

/** Green cloud rolling out of cubicle three. */
export const Stink: React.FC<{ x: number; y: number }> = ({ x, y }) => {
  const frame = useCurrentFrame();
  const grow = interpolate(frame, [0, 12], [0, 1], CLAMP);
  return (
    <AbsoluteFill style={{ filter: "blur(16px)" }}>
      {Array.from({ length: 12 }, (_, i) => {
        const t = (frame / 46 + i / 12) % 1;
        const size = (150 + t * 330) * grow;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left:
                x + (random(`stink-${i}`) - 0.5) * 760 * (0.25 + t) - size / 2,
              top: y - t * 620 - size / 2,
              width: size,
              height: size,
              borderRadius: "50%",
              background:
                "radial-gradient(circle, rgba(172,214,60,0.95) 0%, rgba(96,150,30,0.55) 55%, rgba(96,150,30,0) 75%)",
              opacity: Math.sin(Math.PI * t) * 0.85,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

export const Flies: React.FC<{ x: number; y: number; n?: number }> = ({
  x,
  y,
  n = 7,
}) => {
  const frame = useCurrentFrame();
  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: x + Math.cos(frame * 0.21 + i * 2.1) * (110 + i * 46),
            top: y + Math.sin(frame * 0.33 + i * 1.3) * (80 + i * 34),
            width: 18,
            height: 14,
            borderRadius: "50%",
            backgroundColor: INK,
            boxShadow: `${frame % 2 ? -9 : 9}px -8px 0 -3px rgba(255,255,255,0.8)`,
          }}
        />
      ))}
    </>
  );
};

/** Heavenly rays around something special. Lives in set coordinates. */
export const GodRays: React.FC<{ x: number; y: number; r: number }> = ({
  x,
  y,
  r,
}) => {
  const frame = useCurrentFrame();
  const fadeIn = interpolate(frame, [0, 12], [0, 1], CLAMP);
  const out = useOut(10);
  const mask = "radial-gradient(circle, #000 12%, transparent 68%)";
  return (
    <div
      style={{
        position: "absolute",
        left: x - r,
        top: y - r,
        width: r * 2,
        height: r * 2,
        borderRadius: "50%",
        background: `repeating-conic-gradient(from ${frame * 0.9}deg, rgba(255,226,130,0.9) 0deg 7deg, rgba(255,226,130,0) 7deg 18deg)`,
        WebkitMaskImage: mask,
        maskImage: mask,
        mixBlendMode: "screen",
        opacity: fadeIn * out,
      }}
    />
  );
};

export const Sparkles: React.FC<{
  /** x, y, width, height of the area to fill. */
  box: [number, number, number, number];
  n?: number;
}> = ({ box, n = 10 }) => {
  const frame = useCurrentFrame();
  return (
    <>
      {Array.from({ length: n }, (_, i) => {
        const twinkle = Math.abs(Math.sin(frame * 0.16 + i * 1.7));
        const size = 26 + random(`spark-size-${i}`) * 44;
        return (
          <svg
            key={i}
            width={size}
            height={size}
            viewBox="-10 -10 20 20"
            style={{
              position: "absolute",
              left: box[0] + random(`spark-x-${i}`) * box[2],
              top: box[1] + random(`spark-y-${i}`) * box[3],
              scale: twinkle,
              rotate: `${frame * 2 + i * 30}deg`,
            }}
          >
            <path
              d="M 0 -10 L 2.4 -2.4 L 10 0 L 2.4 2.4 L 0 10 L -2.4 2.4 L -10 0 L -2.4 -2.4 Z"
              fill="#fff6c9"
              stroke="#f2c230"
              strokeWidth={1}
            />
          </svg>
        );
      })}
    </>
  );
};

export const Check: React.FC<{ text: string; x: number; y: number }> = ({
  text,
  x,
  y,
}) => {
  const pop = useIn(0, 10, 200);
  const out = useOut();
  return (
    <div
      style={{
        ...at(x, y),
        scale: pop * out,
        display: "flex",
        alignItems: "center",
        gap: 16,
        padding: "10px 30px 10px 12px",
        borderRadius: 999,
        backgroundColor: CREAM,
        border: `6px solid ${INK}`,
        color: INK,
        fontSize: 50,
        fontWeight: 800,
        whiteSpace: "nowrap",
        boxShadow: "0 8px 0 rgba(0,0,0,0.3)",
      }}
    >
      <svg width={56} height={56} viewBox="0 0 44 44">
        <circle cx={22} cy={22} r={22} fill="#2e9e4f" />
        <path
          d="M 11 23 L 19 31 L 33 14"
          stroke="#fff"
          strokeWidth={6}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {text}
    </div>
  );
};

/** Counts four "seconds" of happiness, one every `tick` frames. */
export const HappyTimer: React.FC<{ x: number; y: number; tick: number }> = ({
  x,
  y,
  tick,
}) => {
  const frame = useCurrentFrame();
  const pop = useIn(0, 11);
  const left = Math.max(0, 4 - Math.floor(frame / tick));
  const fraction = Math.max(0, 1 - frame / (tick * 4));
  const beat = 1 + 0.18 * Math.max(0, 1 - (frame % tick) / 5);
  const over = left === 0;
  const length = 2 * Math.PI * 118;
  return (
    <div style={{ ...at(x, y), scale: pop, textAlign: "center" }}>
      <svg width={300} height={300} viewBox="0 0 300 300">
        <circle cx={150} cy={150} r={138} fill="rgba(20,16,14,0.88)" />
        <circle
          cx={150}
          cy={150}
          r={118}
          fill="none"
          stroke="#4a4038"
          strokeWidth={18}
        />
        <circle
          cx={150}
          cy={150}
          r={118}
          fill="none"
          stroke={over ? "#e2372b" : "#ffd21f"}
          strokeWidth={18}
          strokeLinecap="round"
          strokeDasharray={`${length * fraction} ${length}`}
          transform="rotate(-90 150 150)"
        />
        <text
          x={150}
          y={200}
          textAnchor="middle"
          fontSize={150}
          fontWeight={800}
          fill={over ? "#ff4a3d" : "#fff"}
          transform={`translate(150 150) scale(${beat}) translate(-150 -150)`}
        >
          {left}
        </text>
      </svg>
      <div
        style={{
          margin: "-18px auto 0",
          width: "fit-content",
          padding: "4px 26px",
          borderRadius: 999,
          backgroundColor: over ? "#e2372b" : "#ffd21f",
          border: `6px solid ${INK}`,
          color: over ? "#fff" : INK,
          fontSize: 44,
          fontWeight: 800,
          whiteSpace: "nowrap",
        }}
      >
        {over ? "СЧАСТЬЕ КОНЧИЛОСЬ" : "СЧАСТЬЕ"}
      </div>
    </div>
  );
};

export const Halo: React.FC<{ x: number; y: number; opacity: number }> = ({
  x,
  y,
  opacity,
}) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        ...at(x, y + Math.sin(frame * 0.12) * 8),
        width: 330,
        height: 74,
        borderRadius: "50%",
        border: "16px solid #ffe27a",
        boxShadow:
          "0 0 40px 12px rgba(255,214,90,0.8), inset 0 0 18px rgba(255,214,90,0.8)",
        opacity,
      }}
    />
  );
};

/** The headmaster from behind, knocking. `knock` 0–1 swings the fist. */
export const Headmaster: React.FC<{ x: number; knock: number }> = ({
  x,
  knock,
}) => (
  <svg
    width={820}
    height={1000}
    viewBox="0 0 820 1000"
    style={{
      position: "absolute",
      left: x - 410,
      top: 150,
      overflow: "visible",
      filter: "drop-shadow(0 0 40px rgba(0,0,0,0.5))",
    }}
  >
    <path
      d="M 40 1000 C 40 620 90 520 250 480 L 470 480 C 630 520 680 620 680 1000 Z"
      fill="#1b2130"
    />
    <path d="M 360 500 L 360 1000" stroke="#10141e" strokeWidth={6} />
    <path
      d="M 250 480 C 300 520 420 520 470 480 L 450 448 L 270 448 Z"
      fill="#f2f0ea"
    />
    <rect x={300} y={390} width={120} height={84} fill="#c99773" />
    <ellipse cx={218} cy={300} rx={26} ry={44} fill="#c99773" />
    <ellipse cx={502} cy={300} rx={26} ry={44} fill="#c99773" />
    <ellipse cx={360} cy={270} rx={145} ry={170} fill="#d9a886" />
    <path
      d="M 218 290 C 214 400 280 446 360 448 C 440 446 506 400 502 290 C 470 350 420 372 360 372 C 300 372 250 350 218 290 Z"
      fill="#8a8a92"
    />
    <ellipse cx={330} cy={170} rx={62} ry={30} fill="#fff" opacity={0.2} />
    <g transform={`translate(${knock * 46} ${-knock * 10})`}>
      <path
        d="M 600 620 C 660 560 700 470 720 380 L 790 400 C 770 520 720 620 660 700 Z"
        fill="#1b2130"
      />
      <circle
        cx={770}
        cy={360}
        r={52}
        fill="#d9a886"
        stroke="#93603f"
        strokeWidth={4}
      />
    </g>
  </svg>
);

/** Pulsing ring with a label, to point something out. */
export const Callout: React.FC<{
  x: number;
  y: number;
  label: string;
}> = ({ x, y, label }) => {
  const frame = useCurrentFrame();
  const pop = useIn(0, 10, 200);
  const out = useOut();
  const pulse = 1 + 0.08 * Math.sin(frame * 0.4);
  return (
    <div style={{ opacity: out }}>
      <div
        style={{
          ...at(x, y),
          width: 220,
          height: 220,
          borderRadius: "50%",
          border: "12px solid #ff3b30",
          boxShadow: "0 0 0 6px rgba(255,255,255,0.9)",
          scale: pop * pulse,
        }}
      />
      <div
        style={{
          ...at(x, y - 170),
          scale: pop,
          rotate: "-3deg",
          padding: "6px 28px",
          backgroundColor: "#ff3b30",
          border: `6px solid ${INK}`,
          color: "#fff",
          fontSize: 64,
          fontWeight: 800,
          whiteSpace: "nowrap",
        }}
      >
        {label}
      </div>
    </div>
  );
};

/** Stepan talking from the other side of the door. */
export const DoorVoice: React.FC<{ x: number; y: number }> = ({ x, y }) => {
  const frame = useCurrentFrame();
  const pop = useIn(0, 11, 200);
  const out = useOut();
  return (
    <div style={{ ...at(x, y), scale: pop * out, textAlign: "center" }}>
      <div
        style={{
          width: 210,
          height: 210,
          margin: "0 auto",
          borderRadius: "50%",
          overflow: "hidden",
          border: `8px solid ${INK}`,
          background: "linear-gradient(180deg, #d9d2c6, #b9b0a1)",
          boxShadow: `0 0 0 ${8 + (frame % 10)}px rgba(255, 90, 77, ${0.5 - (frame % 10) / 22})`,
        }}
      >
        <Stepan
          scale={210 / 254}
          crop={{ x: -127, y: -885, width: 254, height: 254 }}
        />
      </div>
      <div
        style={{
          margin: "-22px auto 0",
          width: "fit-content",
          position: "relative",
          padding: "4px 22px",
          borderRadius: 999,
          backgroundColor: INK,
          color: "#fff",
          fontSize: 34,
          fontWeight: 800,
          whiteSpace: "nowrap",
        }}
      >
        из-за двери
      </div>
    </div>
  );
};

/** The class register, as a hero prop. */
export const Register: React.FC<{
  x: number;
  y: number;
  rotate: number;
  scale: number;
}> = ({ x, y, rotate, scale }) => (
  <div
    style={{
      ...at(x, y),
      width: 300,
      height: 390,
      boxSizing: "border-box",
      rotate: `${rotate}deg`,
      scale,
      borderRadius: "6px 18px 18px 6px",
      background: "linear-gradient(100deg, #1c2f52 0 9%, #2c4a7c 9% 100%)",
      border: `6px solid ${INK}`,
      boxShadow: "14px 18px 0 rgba(0,0,0,0.35)",
    }}
  >
    <div
      style={{
        margin: "70px 26px 0 50px",
        padding: "14px 6px",
        backgroundColor: CREAM,
        border: `4px solid ${INK}`,
        color: INK,
        textAlign: "center",
        fontWeight: 800,
        lineHeight: 1.15,
      }}
    >
      <div style={{ fontSize: 34 }}>КЛАССНЫЙ</div>
      <div style={{ fontSize: 40 }}>ЖУРНАЛ</div>
      <div style={{ fontSize: 30, fontWeight: 500 }}>7 «Б»</div>
    </div>
  </div>
);

export const Grades: React.FC<{ x: number; y: number }> = ({ x, y }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = useIn(0, 11);
  const out = useOut();
  return (
    <div
      style={{
        ...at(x, y),
        scale: pop * out,
        rotate: "4deg",
        padding: "16px 28px 20px",
        backgroundColor: CREAM,
        border: `6px solid ${INK}`,
        color: INK,
        boxShadow: "10px 12px 0 rgba(0,0,0,0.35)",
      }}
    >
      <div style={{ fontSize: 44, fontWeight: 800 }}>ЕГОР · оценки</div>
      <div style={{ display: "flex", gap: 12, marginTop: 6 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            style={{
              fontSize: 96,
              fontWeight: 800,
              lineHeight: 1,
              color: "#e2372b",
              scale: spring({
                frame: frame - 4 - i * 4,
                fps,
                config: { damping: 9, stiffness: 220 },
              }),
              rotate: `${i % 2 ? 6 : -5}deg`,
            }}
          >
            2
          </div>
        ))}
      </div>
    </div>
  );
};

/** "A carefully weighed decision". */
export const Decision: React.FC<{ x: number; y: number }> = ({ x, y }) => {
  const pop = useIn(0, 12);
  const tick = useIn(18, 8, 240);
  const out = useOut();
  const row = (text: string, checked: boolean) => (
    <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
      <div
        style={{
          width: 66,
          height: 66,
          boxSizing: "border-box",
          border: `7px solid ${INK}`,
          borderRadius: 12,
          backgroundColor: "#fff",
          color: "#2e9e4f",
          fontSize: 86,
          fontWeight: 800,
          lineHeight: "48px",
          textAlign: "center",
        }}
      >
        {checked ? (
          <span style={{ scale: tick, display: "block" }}>✓</span>
        ) : null}
      </div>
      <span
        style={{
          textDecoration: checked ? undefined : "line-through",
          opacity: checked ? 1 : 0.55,
        }}
      >
        {text}
      </span>
    </div>
  );
  return (
    <div
      style={{
        ...at(x, y),
        scale: pop * out,
        rotate: "-2deg",
        display: "flex",
        flexDirection: "column",
        gap: 16,
        padding: "22px 36px 26px",
        backgroundColor: CREAM,
        border: `6px solid ${INK}`,
        color: INK,
        fontSize: 60,
        fontWeight: 800,
        whiteSpace: "nowrap",
        boxShadow: "10px 12px 0 rgba(0,0,0,0.35)",
      }}
    >
      {row("достоинство", false)}
      {row("журнал", true)}
    </div>
  );
};

/** Torn-out pages flying across a dark screen. */
export const Pages: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      {Array.from({ length: 12 }, (_, i) => {
        const t = frame / 26 - i * 0.07;
        const lane = random(`page-${i}`);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: -360 + t * 2700,
              top: 80 + lane * 760 + Math.sin(t * 6 + i) * 60,
              width: 250,
              height: 330,
              rotate: `${t * 420 + i * 40}deg`,
              backgroundColor: CREAM,
              border: `5px solid ${INK}`,
              backgroundImage:
                "repeating-linear-gradient(180deg, transparent 0 34px, #9db4d6 34px 38px)",
              color: "#e2372b",
              fontSize: 110,
              fontWeight: 800,
              textAlign: "center",
              lineHeight: "320px",
            }}
          >
            2
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/** Innocent whistling. */
export const Notes: React.FC<{ x: number; y: number }> = ({ x, y }) => {
  const frame = useCurrentFrame();
  return (
    <>
      {[0, 1, 2].map((i) => {
        const t = ((frame + i * 14) % 42) / 42;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x + t * 150 + Math.sin(t * 9 + i) * 26,
              top: y - t * 230,
              fontSize: 110,
              fontWeight: 800,
              color: "#fff",
              WebkitTextStroke: `10px ${INK}`,
              paintOrder: "stroke fill",
              opacity: Math.sin(Math.PI * t),
              rotate: `${Math.sin(t * 7 + i) * 18}deg`,
            }}
          >
            {i % 2 ? "♫" : "♪"}
          </div>
        );
      })}
    </>
  );
};

export const Question: React.FC<{ x: number; y: number }> = ({ x, y }) => {
  const frame = useCurrentFrame();
  const pop = useIn(0, 8, 220);
  return (
    <div
      style={{
        ...at(x, y),
        scale: pop,
        rotate: `${Math.sin(frame * 0.3) * 8}deg`,
        fontSize: 150,
        fontWeight: 800,
        lineHeight: 1,
        color: "#ff3b30",
        WebkitTextStroke: `12px #fff`,
        paintOrder: "stroke fill",
      }}
    >
      ?
    </div>
  );
};

/** Foreground school desk, so close-ups read as "sitting in class". */
export const Desk: React.FC = () => (
  <div
    style={{
      position: "absolute",
      left: -40,
      right: -40,
      bottom: -30,
      height: 200,
      borderRadius: "36px 36px 0 0",
      borderTop: "8px solid #5c3d1e",
      background:
        "linear-gradient(180deg, #d0a36b 0%, #b98a4f 34%, #8a5f33 35%, #74502a 100%)",
    }}
  >
    <div
      style={{
        position: "absolute",
        left: "80%",
        top: -34,
        width: 300,
        height: 70,
        rotate: "-4deg",
        backgroundColor: "#f7f5ee",
        border: "5px solid #5c3d1e",
        backgroundImage:
          "repeating-linear-gradient(180deg, transparent 0 14px, #9db4d6 14px 17px)",
      }}
    />
  </div>
);

export const EndCard: React.FC<{ subscribeAt: number }> = ({ subscribeAt }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const up = spring({ frame, fps, config: { damping: 18, stiffness: 130 } });
  const logo = spring({
    frame: frame - 6,
    fps,
    config: { damping: 10, stiffness: 160 },
  });
  const button = spring({
    frame: frame - subscribeAt,
    fps,
    config: { damping: 9, stiffness: 180 },
  });
  const pulse =
    frame > subscribeAt + 12
      ? 1 + Math.sin((frame - subscribeAt) * 0.35) * 0.04
      : 1;
  return (
    <AbsoluteFill
      style={{
        translate: `0px ${(1 - up) * 1080}px`,
        background:
          "radial-gradient(circle at 50% 40%, #cf3a2e 0%, #7d120d 78%)",
      }}
    >
      <AbsoluteFill
        style={{
          background: `repeating-conic-gradient(from ${frame * 0.4}deg at 50% 42%, rgba(255,255,255,0.08) 0deg 8deg, transparent 8deg 16deg)`,
        }}
      />
      <Actor who="egor" x={310} floorY={1070} pxPerCm={4.3} />
      <Actor who="stepan" x={1610} floorY={1070} pxPerCm={4.3} />
      <div
        style={{
          ...at(960, 250),
          scale: logo,
          rotate: "-3deg",
          fontSize: 176,
          fontWeight: 800,
          color: "#fff",
          WebkitTextStroke: `10px ${INK}`,
          paintOrder: "stroke fill",
          textShadow: `12px 12px 0 ${INK}`,
          whiteSpace: "nowrap",
        }}
      >
        ЕГОР ДЕЛАЕТ
      </div>
      <div
        style={{
          ...at(960, 560),
          scale: button * pulse,
          padding: "22px 64px",
          borderRadius: 28,
          backgroundColor: "#fff",
          color: "#c8201a",
          fontSize: 84,
          fontWeight: 800,
          boxShadow: `0 14px 0 ${INK}`,
          whiteSpace: "nowrap",
        }}
      >
        ПОДПИСАТЬСЯ
      </div>
    </AbsoluteFill>
  );
};
