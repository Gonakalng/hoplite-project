import React from "react";
import { AbsoluteFill } from "remotion";
import { fontFamily } from "../../fonts";
import { PX_PER_CM, View } from "../svg";

const INK = "#24211d";
const MUTED = "#6f675c";
const FLOOR_Y = 960;
export const TURNAROUND_SCALE = 0.8;

const LABELS: Record<View, string> = {
  front: "спереди",
  threeQuarter: "3/4",
  side: "сбоку",
  back: "сзади",
};

export type Guide = { label: string; y: number };

/** Model sheet: the given views side by side on one floor line. */
export const TurnaroundSheet: React.FC<{
  name: string;
  heightCm: number;
  views: View[];
  /** Proportion guides in body units (negative = above the floor). */
  guides: Guide[];
  renderView: (view: View, scale: number) => React.ReactNode;
}> = ({ name, heightCm, views, guides, renderView }) => {
  const s = TURNAROUND_SCALE;
  const h = heightCm * PX_PER_CM;
  const gap = 1640 / views.length;
  const centers = views.map((_, i) => 140 + gap * (i + 0.5));
  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(180deg, #efeae1 0%, #ddd5c8 100%)",
        fontFamily,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: FLOOR_Y,
          bottom: 0,
          background: "linear-gradient(180deg, #cbc2b3 0%, #bfb5a5 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 70,
          top: 44,
          fontSize: 40,
          fontWeight: 800,
          letterSpacing: 2,
          color: INK,
        }}
      >
        {name}
        <span style={{ fontWeight: 500, color: MUTED }}> · разворот</span>
      </div>

      {[{ label: `${heightCm} см`, y: -h }, ...guides].map(
        ({ label, y }, i) => (
          <div
            key={label}
            style={{
              position: "absolute",
              left: 70,
              right: 70,
              top: FLOOR_Y + y * s,
              borderTop: `${i === 0 ? 3 : 2}px dashed ${MUTED}`,
              opacity: i === 0 ? 0.6 : 0.32,
            }}
          >
            <div
              style={{
                position: "absolute",
                left: 0,
                bottom: 6,
                fontSize: i === 0 ? 24 : 18,
                fontWeight: i === 0 ? 800 : 500,
                color: MUTED,
              }}
            >
              {label}
            </div>
          </div>
        ),
      )}

      {views.map((view, i) => (
        <div
          key={view}
          style={{
            position: "absolute",
            left: centers[i] - 230 * s,
            top: FLOOR_Y - (h + 80) * s,
          }}
        >
          {renderView(view, s)}
        </div>
      ))}

      {views.map((view, i) => (
        <div
          key={view}
          style={{
            position: "absolute",
            left: centers[i] - 150,
            width: 300,
            top: FLOOR_Y + 30,
            textAlign: "center",
            fontSize: 34,
            fontWeight: 800,
            color: INK,
          }}
        >
          {LABELS[view]}
        </div>
      ))}
    </AbsoluteFill>
  );
};
