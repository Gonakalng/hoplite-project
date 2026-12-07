import React from "react";
import { Line, Part, Pt, smooth } from "./svg";

// Embroidered team crest from the reference cap: profile head, black hair,
// four feathers, yellow outer stitching. Local units, roughly 110 × 125.
const BORDER = "#e8b624";
const DARK = "#141414";

const HAIR = smooth([
  [-16, -56],
  [0, -66],
  [22, -62],
  [32, -46],
  [30, -20],
  [32, 10],
  [28, 40],
  [16, 56],
  [0, 60],
  [-10, 48],
  [2, 38],
  [4, 10],
  [0, -20],
  [-4, -44],
]);

const FACE = smooth([
  [-14, -52],
  [-26, -42],
  [-30, -28],
  [-42, -18],
  [-37, -10],
  [-35, -3],
  [-41, 4],
  [-34, 11],
  [-32, 23],
  [-25, 35],
  [-11, 43],
  [3, 38],
  [4, 10],
  [0, -20],
  [-4, -46],
]);

const leaf = (len: number, w: number): Pt[] => [
  [0, 0],
  [w * 0.5, len * 0.22],
  [w * 0.56, len * 0.58],
  [w * 0.2, len * 0.9],
  [0, len],
  [-w * 0.2, len * 0.9],
  [-w * 0.56, len * 0.58],
  [-w * 0.5, len * 0.22],
];

const FEATHERS = [
  { angle: 26, len: 74, color: "#c8302f" },
  { angle: 9, len: 80, color: "#2e8a3e" },
  { angle: -8, len: 80, color: "#efc12b" },
  { angle: -25, len: 72, color: "#e5772b" },
];

const featherTransform = (angle: number) =>
  `translate(34 -50) rotate(${angle})`;

export const CapLogo: React.FC = () => (
  <g transform="translate(-14 2)">
    <g stroke={BORDER} strokeWidth={8} strokeLinejoin="round" fill={BORDER}>
      <path d={HAIR} />
      <path d={FACE} />
      {FEATHERS.map((f) => (
        <path
          key={f.color}
          d={smooth(leaf(f.len, 19))}
          transform={featherTransform(f.angle)}
        />
      ))}
    </g>

    <Part d={HAIR} fill={DARK} />
    <Line d="M 6 -48 C 18 -52 22 -38 12 -30" color={BORDER} width={2.5} />
    <Line d="M 10 -10 C 22 -6 20 10 10 14" color={BORDER} width={2.5} />
    <Line d="M 4 30 C 14 36 16 48 6 52" color={BORDER} width={2.5} />

    {FEATHERS.map((f) => (
      <g key={f.color} transform={featherTransform(f.angle)}>
        <Part
          d={smooth(leaf(f.len, 19))}
          fill={f.color}
          line={DARK}
          lineWidth={2}
        >
          {[0.3, 0.45, 0.6, 0.75].map((k) => (
            <Line
              key={k}
              d={`M -10 ${f.len * k + 6} L 0 ${f.len * k} L 10 ${f.len * k + 6}`}
              color="#f7f2e6"
              width={1.3}
              opacity={0.8}
            />
          ))}
        </Part>
        <Line d={`M 0 4 L 0 ${f.len - 6}`} color="#f7f2e6" width={1.6} />
      </g>
    ))}
    <circle
      cx={34}
      cy={-52}
      r={5}
      fill="#2e8a3e"
      stroke={DARK}
      strokeWidth={1.5}
    />
    <circle
      cx={40}
      cy={-54}
      r={4}
      fill="#c8302f"
      stroke={DARK}
      strokeWidth={1.5}
    />

    <Part d={FACE} fill="#c8952d" line={DARK} lineWidth={2.5}>
      <path d="M -26 -8 L -8 -13 L -8 -6 L -26 -1 Z" fill="#c8302f" />
      <path d="M -26 1 L -8 -4 L -8 3 L -26 8 Z" fill="#f2f2f2" />
      <rect
        x={-2}
        y={-60}
        width={12}
        height={120}
        fill="#000000"
        opacity={0.15}
      />
    </Part>
    <Line d="M -27 -26 L -17 -25" color={DARK} width={2.2} />
    <Line d="M -38 5 L -30 6" color={DARK} width={2} />
  </g>
);

/** Small red maker's badge on the side panel. */
export const SideBadge: React.FC = () => (
  <g>
    <path
      d="M -10 -8 L 10 -8 L 10 8 L -10 8 Z"
      fill="none"
      stroke="#d62b2b"
      strokeWidth={2.5}
      strokeLinejoin="round"
    />
    <Line d="M -2 -6 L 3 0 L -3 0 L 2 6" color="#d62b2b" width={2} />
  </g>
);
