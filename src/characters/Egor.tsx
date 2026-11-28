import React from "react";
import { Character, CharacterLook } from "./Character";

export const egorLook: CharacterLook = {
  heightCm: 185,
  shoulderWidth: 176,
  skin: "#f6c9a4",
  top: "#f4b63a",
  topShade: "#d9952a",
  pants: "#34507f",
  shoes: "#e5484d",
};

const HAIR = "#c69a5e";
const HAIR_DARK = "#8f6a3f";
const CAP = "#2f6fd6";
const CAP_DARK = "#1f4fa3";

export const Egor: React.FC<{
  scale?: number;
  /** Sideways lean of the cap, in degrees. */
  capTilt?: number;
}> = ({ scale, capTilt = 12 }) => {
  return (
    <Character
      look={egorLook}
      scale={scale}
      hairBack={
        // Medium-length hair reaching the jaw.
        <path
          d="M -102 -30 C -114 30 -108 70 -98 100 L -84 80 L -74 102 L -60 78 L 60 78 L 74 102 L 84 80 L 98 100 C 108 70 114 30 102 -30 C 100 -112 -100 -112 -102 -30 Z"
          fill={HAIR}
        />
      }
    >
      {/* Locks falling over the ears */}
      <path
        d="M -90 -34 C -108 10 -104 62 -90 88 C -84 60 -80 28 -76 -12 Z"
        fill={HAIR}
      />
      <path
        d="M 90 -34 C 108 10 104 62 90 88 C 84 60 80 28 76 -12 Z"
        fill={HAIR}
      />
      {/* Fringe */}
      <path
        d="M -90 -22 C -98 -112 98 -112 90 -22 L 74 -44 L 60 -24 L 46 -46 L 30 -26 L 12 -48 L -6 -28 L -24 -48 L -40 -26 L -56 -46 L -70 -24 Z"
        fill={HAIR}
      />

      {/* Face */}
      <path
        d="M -58 -8 Q -40 -22 -18 -20 M 58 -8 Q 40 -22 18 -20"
        stroke={HAIR_DARK}
        strokeWidth={8}
        fill="none"
      />
      {[-36, 36].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={18} rx={19} ry={22} fill="#ffffff" />
          <circle cx={x} cy={20} r={9} fill="#2b2233" stroke="none" />
          <circle cx={x + 3} cy={16} r={3.5} fill="#ffffff" stroke="none" />
        </g>
      ))}
      <path d="M -6 40 Q 2 52 10 42" fill="none" />
      <path d="M -24 64 Q 2 80 28 62" fill="none" />
      {[
        [-60, 46],
        [-50, 54],
        [-66, 56],
        [60, 46],
        [50, 54],
        [66, 56],
      ].map(([x, y]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r={3}
          fill="#d9966a"
          stroke="none"
        />
      ))}

      {/* Cap turned about 45° to the side: the visor sticks out past one ear instead of over the face */}
      <g transform={`rotate(${-capTilt} 0 -40)`}>
        <path
          d="M -4 -36 Q 50 -30 98 -50 Q 156 -50 182 -22 C 140 10 52 4 -4 -36 Z"
          fill={CAP_DARK}
        />
        <path
          d="M -98 -50 C -104 -152 104 -152 98 -50 Q 0 -26 -98 -50 Z"
          fill={CAP}
        />
        <path
          d="M 0 -126 Q 8 -84 0 -39"
          stroke={CAP_DARK}
          strokeWidth={4}
          fill="none"
        />
        <circle cx={0} cy={-127} r={8} fill="#ffffff" />
      </g>
    </Character>
  );
};
