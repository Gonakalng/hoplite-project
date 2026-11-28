import React from "react";
import { Character, CharacterLook } from "./Character";

export const stepanLook: CharacterLook = {
  heightCm: 170,
  shoulderWidth: 192,
  skin: "#eebf98",
  top: "#3d3c49",
  topShade: "#292832",
  pants: "#6f7f9c",
  shoes: "#22212a",
};

const HAIR = "#17161d";

export const Stepan: React.FC<{ scale?: number }> = ({ scale }) => {
  return (
    <Character look={stepanLook} scale={scale} headTilt={-4}>
      {/* Short sides */}
      <path d="M -88 -34 C -92 -6 -90 12 -84 22 L -74 -38 Z" fill={HAIR} />
      <path d="M 88 -34 C 92 -6 90 12 84 22 L 74 -38 Z" fill={HAIR} />

      {/* Spiky top, swept to one side */}
      <path d="M -34 -126 L -12 -166 L 14 -134 Z" fill={HAIR} />
      <path d="M 12 -136 L 44 -174 L 58 -132 Z" fill={HAIR} />
      <path d="M 52 -128 L 92 -150 L 88 -108 Z" fill={HAIR} />
      <path
        d="M -94 -24 C -108 -84 -80 -128 -34 -130 C 0 -150 54 -146 82 -116 C 106 -96 104 -58 94 -24 C 88 -48 78 -62 62 -68 C 40 -50 4 -42 -30 -50 C -52 -54 -74 -48 -94 -24 Z"
        fill={HAIR}
      />

      {/* Half-closed eyes with a sideways look */}
      {[-36, 36].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={16} rx={19} ry={20} fill="#ffffff" />
          <circle cx={x + 6} cy={20} r={9} fill="#1c1722" stroke="none" />
          <path
            d={`M ${x - 21} 12 A 21 22 0 0 1 ${x + 21} 12 Z`}
            fill={stepanLook.skin}
            transform={`rotate(${x < 0 ? 10 : -10} ${x} 16)`}
          />
        </g>
      ))}

      {/* One brow low, one raised; the low one has a slit shaved into it */}
      <path d="M -62 -20 L -16 -6" stroke={HAIR} strokeWidth={11} fill="none" />
      <path
        d="M 16 -16 Q 40 -38 64 -24"
        stroke={HAIR}
        strokeWidth={11}
        fill="none"
      />
      <path
        d="M -48 -24 L -44 -8"
        stroke={stepanLook.skin}
        strokeWidth={6}
        fill="none"
      />

      <path d="M -6 38 Q 2 50 10 40" fill="none" />
      {/* Smirk */}
      <path d="M -22 66 Q 8 74 34 52" fill="none" />
      <path d="M 36 44 Q 45 52 39 60" fill="none" />

      {/* Plaster on the cheek */}
      <g transform="translate(-54 50) rotate(-25)">
        <rect
          x={-18}
          y={-8}
          width={36}
          height={16}
          rx={6}
          fill="#f6e3c3"
          strokeWidth={4}
        />
        <rect
          x={-6}
          y={-6}
          width={12}
          height={12}
          rx={2}
          fill="#e3c193"
          stroke="none"
        />
      </g>
    </Character>
  );
};
