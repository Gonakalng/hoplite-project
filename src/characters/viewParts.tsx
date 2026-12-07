import React, { useId } from "react";
import { Line, Part, Pt, smooth, Soft } from "./svg";

/**
 * Fills `d` with `color` fading from `from` (opaque) to `to` (transparent);
 * used for the faded sides of a haircut.
 */
export const FadeFill: React.FC<{
  d: string;
  color: string;
  from: Pt;
  to: Pt;
  opacity?: number;
}> = ({ d, color, from, to, opacity = 1 }) => {
  const id = `fade-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      <defs>
        <linearGradient
          id={id}
          gradientUnits="userSpaceOnUse"
          x1={from[0]}
          y1={from[1]}
          x2={to[0]}
          y2={to[1]}
        >
          <stop offset={0} stopColor={color} stopOpacity={opacity} />
          <stop offset={0.45} stopColor={color} stopOpacity={opacity * 0.7} />
          <stop offset={1} stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={d} fill={`url(#${id})`} />
    </>
  );
};

type ShoeColors = {
  upper: string;
  shade: string;
  sole: string;
  line: string;
  /** Stitching and laces; defaults to `line`. */
  detail?: string;
};

/** Sneaker in profile, toe pointing screen right; `cx` is the ankle. */
export const SneakerSide: React.FC<
  ShoeColors & { cx: number; k?: number; kx?: number }
> = ({ cx, k = 1, kx = 1, upper, shade, sole, line, detail = line }) => (
  <g transform={`translate(${cx} 0) scale(${k * kx} ${k})`}>
    <Part
      d="M -40 -14 C -45 -22 -46 -36 -42 -46 C -40 -52 -32 -54 -24 -52 C -14 -48 -2 -46 8 -50 C 16 -54 24 -58 30 -56 C 34 -54 36 -50 40 -46 C 56 -38 74 -32 90 -27 C 102 -24 109 -20 110 -14 Z"
      fill={upper}
      line={line}
    >
      <Soft>
        <rect x={-60} y={-24} width={190} height={12} fill={shade} />
        <ellipse cx={-44} cy={-30} rx={8} ry={24} fill={shade} />
        <ellipse
          cx={70}
          cy={-34}
          rx={30}
          ry={6}
          fill="#ffffff"
          opacity={0.35}
        />
      </Soft>
      <Line d="M 78 -15 C 82 -24 92 -28 104 -24" color={detail} opacity={0.6} />
      <Line d="M 26 -50 C 40 -42 58 -35 78 -29" color={detail} opacity={0.55} />
      <Line
        d="M -38 -24 C -10 -30 30 -27 70 -18"
        color={detail}
        opacity={0.45}
        dash="3 2.5"
      />
      <Line
        d="M -24 -50 C -26 -40 -28 -30 -30 -20"
        color={detail}
        opacity={0.4}
      />
      {[34, 44, 54, 64].map((x, i) => (
        <React.Fragment key={x}>
          <circle cx={x} cy={-46 + i * 4} r={1.8} fill={detail} />
          <Line
            d={`M ${x - 3} ${-50 + i * 4} L ${x + 6} ${-48 + i * 4}`}
            color={detail}
            width={1.6}
            opacity={0.8}
          />
        </React.Fragment>
      ))}
    </Part>
    <Line
      d="M -41 -47 C -47 -42 -48 -32 -46 -24"
      color={detail}
      width={2.2}
      opacity={0.6}
    />
    <Part
      d="M -44 -15 L 111 -15 C 115 -12 114 -4 108 -1 C 104 0 100 0 96 0 L -38 0 C -46 0 -48 -8 -44 -15 Z"
      fill={sole}
      line={line}
      lineWidth={1.4}
    >
      <rect
        x={-60}
        y={-4}
        width={190}
        height={6}
        fill="#000000"
        opacity={0.14}
      />
      <Line d="M -42 -8 L 108 -8" color={line} opacity={0.25} />
    </Part>
  </g>
);

/** Sneaker seen from behind: heel counter over the wider forefoot. */
export const SneakerBack: React.FC<ShoeColors & { cx: number }> = ({
  cx,
  upper,
  shade,
  sole,
  line,
  detail = line,
}) => (
  <g transform={`translate(${cx} 0)`}>
    <Part
      d="M -33 -14 C -34 -22 -32 -28 -26 -32 L 26 -32 C 32 -28 34 -22 33 -14 Z"
      fill={shade}
      line={line}
    />
    <Part
      d="M -24 -14 C -27 -26 -26 -40 -20 -48 C -12 -54 12 -54 20 -48 C 26 -40 27 -26 24 -14 Z"
      fill={upper}
      line={line}
    >
      <Soft>
        <rect x={6} y={-60} width={30} height={60} fill={shade} />
        <ellipse
          cx={-10}
          cy={-38}
          rx={8}
          ry={12}
          fill="#ffffff"
          opacity={0.35}
        />
      </Soft>
      <Line
        d="M -22 -26 C -10 -30 10 -30 22 -26"
        color={detail}
        opacity={0.45}
        dash="3 2.5"
      />
      <Line d="M 0 -50 L 0 -16" color={detail} opacity={0.35} />
    </Part>
    <Part
      d="M -7 -54 C -7 -60 7 -60 7 -54 L 6 -40 L -6 -40 Z"
      fill={upper}
      line={line}
      lineWidth={1.2}
    >
      <rect x={0} y={-62} width={10} height={24} fill={shade} opacity={0.6} />
    </Part>
    <Part
      d="M -35 -15 Q -36 -1 -25 0 L 25 0 Q 36 -1 35 -15 Z"
      fill={sole}
      line={line}
      lineWidth={1.4}
    >
      <rect
        x={-40}
        y={-4}
        width={80}
        height={6}
        fill="#000000"
        opacity={0.14}
      />
    </Part>
  </g>
);

type SkinColors = { skin: string; shade: string; line: string };

/** Relaxed hanging hand seen from the outside, thumb towards screen right. */
export const HandSide: React.FC<SkinColors & { x: number; top: number }> = ({
  x,
  top,
  skin,
  shade,
  line,
}) => (
  <g transform={`translate(${x} ${top})`}>
    <Part
      d="M -12 0 L 14 0 C 18 14 20 28 20 44 C 20 64 16 80 8 90 C 2 96 -8 94 -12 86 C -18 70 -20 46 -18 24 C -17 12 -15 4 -12 0 Z"
      fill={skin}
      line={line}
      lineWidth={1.3}
    >
      <Soft>
        <rect
          x={6}
          y={-10}
          width={30}
          height={110}
          fill={shade}
          opacity={0.7}
        />
        <ellipse cx={-8} cy={30} rx={5} ry={16} fill="#ffffff" opacity={0.25} />
      </Soft>
      <Line d="M -17 44 C -8 48 6 48 18 44" color={line} opacity={0.45} />
      {[-9, -1, 7].map((dx) => (
        <Line
          key={dx}
          d={`M ${dx} 52 C ${dx + 1} 66 ${dx} 78 ${dx - 2} 88`}
          color={line}
          opacity={0.45}
        />
      ))}
    </Part>
    {/* Thumb lying along the front of the hand */}
    <Part
      d="M 8 8 C 16 14 22 26 22 40 C 22 50 20 58 15 61 C 10 62 7 56 7 48 C 7 36 6 20 8 8 Z"
      fill={skin}
      line={line}
      lineWidth={1.3}
    >
      <Soft>
        <rect x={16} y={0} width={20} height={70} fill={shade} opacity={0.6} />
      </Soft>
      <Line d="M 10 54 C 13 56 17 56 19 53" color={line} opacity={0.4} />
    </Part>
  </g>
);

const FINGERS: Pt[] = [
  [-13, 0],
  [-11, 24],
  [-10, 46],
  [-6, 64],
  [1, 72],
  [8, 68],
  [12, 52],
  [13, 28],
  [12, 0],
];

/** Back of a hanging hand (back view); the thumb is hidden in front. */
export const HandBack: React.FC<
  SkinColors & { cx: number; top: number; side: 1 | -1 }
> = ({ cx, top, side, skin, shade, line }) => {
  const place = (pts: Pt[]) =>
    pts.map(([x, y]): Pt => [cx - side * x * 1.15, top + y * 1.3]);
  return (
    <Part d={smooth(place(FINGERS))} fill={skin} line={line} lineWidth={1.3}>
      <Soft>
        <rect
          x={cx + 4}
          y={top}
          width={22}
          height={100}
          fill={shade}
          opacity={0.75}
        />
        <ellipse
          cx={cx - 5}
          cy={top + 30}
          rx={5}
          ry={18}
          fill="#ffffff"
          opacity={0.2}
        />
      </Soft>
      <Line
        d={`M ${cx - 12} ${top + 54} C ${cx - 4} ${top + 59} ${cx + 4} ${top + 59} ${cx + 12} ${top + 54}`}
        color={line}
        opacity={0.45}
      />
      {[-6, 0, 6].map((dx) => (
        <Line
          key={dx}
          d={`M ${cx + dx} ${top + 62} C ${cx + dx} ${top + 72} ${cx + dx} ${top + 82} ${cx + dx * 0.8} ${top + 90}`}
          color={line}
          opacity={0.45}
        />
      ))}
      <Line
        d={`M ${cx - 4} ${top + 10} C ${cx - 4} ${top + 24} ${cx - 3} ${top + 36} ${cx - 2} ${top + 48}`}
        color={line}
        opacity={0.2}
      />
    </Part>
  );
};

/**
 * Eye in profile (head units), looking screen right; `x` is the front of the
 * cornea. `lid` 0 = open, 1 = closed.
 */
export const ProfileEye: React.FC<{
  x: number;
  y: number;
  iris: string;
  skin: string;
  line: string;
  lid?: number;
}> = ({ x, y, iris, skin, line, lid = 0.1 }) => {
  const a = -12 + 14 * lid;
  const b = -15 + 15 * lid;
  const c = -7 + 8 * lid;
  return (
    <g transform={`translate(${x} ${y})`}>
      <Part
        d="M -30 -2 C -20 -13 -8 -16 1 -7 C 3 -3 2 2 0 5 C -8 10 -20 8 -30 -2 Z"
        fill="#f1ece6"
      >
        <path
          d="M -36 -20 L 6 -20 L 6 0 C -8 -6 -20 -6 -36 4 Z"
          fill="#000000"
          opacity={0.14}
        />
        <ellipse
          cx={-3}
          cy={-1}
          rx={5.5}
          ry={10.5}
          fill={iris}
          stroke="rgba(0,0,0,0.45)"
          strokeWidth={1.5}
        />
        <ellipse cx={-1} cy={-1} rx={2.6} ry={5.2} fill="#141010" />
        <circle cx={0} cy={-5} r={1.8} fill="#ffffff" opacity={0.9} />
        <path
          d={`M -40 -26 L 8 -26 L 8 ${c} L 1 ${c} C -8 ${b} -20 ${a} -30 -2 L -40 -2 Z`}
          fill={skin}
        />
      </Part>
      <Line
        d={`M -28 ${-12 + 6 * lid} C -18 ${-23 + 8 * lid} -6 ${-24 + 8 * lid} 4 ${-15 + 6 * lid}`}
        color={line}
        width={2.4}
        opacity={0.5}
      />
      <Line
        d={`M -30 -2 C -20 ${a} -8 ${b} 1 ${c}`}
        color="#2a1d18"
        width={4.5}
      />
      <Line
        d={`M 0 ${c} C 4 ${c - 2} 7 ${c - 5} 9 ${c - 8}`}
        color="#2a1d18"
        width={2.6}
      />
      <Line
        d="M -28 1 C -18 9 -8 10 0 5"
        color={line}
        width={2}
        opacity={0.4}
      />
    </g>
  );
};
