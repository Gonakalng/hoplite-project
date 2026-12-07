import React, { useId } from "react";

export const PX_PER_CM = 5;

export type Pt = [number, number];
export type Crop = { x: number; y: number; width: number; height: number };
/** Turnaround view; three-quarter and side views face screen right. */
export type View = "front" | "threeQuarter" | "side" | "back";

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Smooth curve through the points (Catmull-Rom converted to cubic Béziers). */
export const smooth = (pts: Pt[], closed = true): string => {
  const n = pts.length;
  const at = (i: number): Pt =>
    closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M ${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${r1(c1x)} ${r1(c1y)} ${r1(c2x)} ${r1(c2y)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return closed ? `${d} Z` : d;
};

export const poly = (pts: Pt[], closed = true): string =>
  `M ${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join(" L ")}${closed ? " Z" : ""}`;

export const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]): Pt => [-x, y]);

export const shift = (pts: Pt[], dx: number, dy = 0): Pt[] =>
  pts.map(([x, y]): Pt => [x + dx, y + dy]);

const useClipId = () => `clip-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

/** Fills `d`, paints `children` clipped to it (shading, details), then outlines it. */
export const Part: React.FC<{
  d: string;
  fill: string;
  line?: string;
  lineWidth?: number;
  children?: React.ReactNode;
}> = ({ d, fill, line, lineWidth = 1.6, children }) => {
  const id = useClipId();
  return (
    <>
      <path d={d} fill={fill} />
      {children ? (
        <>
          <clipPath id={id}>
            <path d={d} />
          </clipPath>
          <g clipPath={`url(#${id})`}>{children}</g>
        </>
      ) : null}
      {line ? (
        <path
          d={d}
          fill="none"
          stroke={line}
          strokeWidth={lineWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ) : null}
    </>
  );
};

export const Line: React.FC<{
  d: string;
  color: string;
  width?: number;
  opacity?: number;
  dash?: string;
}> = ({ d, color, width = 1.2, opacity, dash }) => (
  <path
    d={d}
    fill="none"
    stroke={color}
    strokeWidth={width}
    strokeOpacity={opacity}
    strokeDasharray={dash}
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

const BlurIds = React.createContext({ body: "", head: "" });

/** Blurs its children so shading reads as soft light instead of flat shapes. */
export const Soft: React.FC<{
  level?: "body" | "head";
  children: React.ReactNode;
}> = ({ level = "body", children }) => {
  const ids = React.useContext(BlurIds);
  return <g filter={`url(#${ids[level]})`}>{children}</g>;
};

/**
 * SVG in body units: 1 cm = 5 units, the floor is y = 0 and up is negative.
 * `crop` shows only part of the figure, e.g. a head-and-shoulders portrait.
 */
export const Figure: React.FC<{
  heightCm: number;
  scale?: number;
  crop?: Crop;
  children: React.ReactNode;
}> = ({ heightCm, scale = 1, crop, children }) => {
  const base = useClipId();
  const h = heightCm * PX_PER_CM;
  const box = crop ?? { x: -230, y: -(h + 80), width: 460, height: h + 90 };
  // The head is drawn about 3× larger and scaled down, so it needs a wider blur.
  const ids = { body: `${base}-body`, head: `${base}-head` };
  return (
    <svg
      width={box.width * scale}
      height={box.height * scale}
      viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
      style={{ display: "block", overflow: crop ? "hidden" : "visible" }}
    >
      <defs>
        {(
          [
            [ids.body, 5],
            [ids.head, 14],
          ] as const
        ).map(([id, blur]) => (
          <filter key={id} id={id} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={blur} />
          </filter>
        ))}
      </defs>
      <BlurIds.Provider value={ids}>{children}</BlurIds.Provider>
    </svg>
  );
};
