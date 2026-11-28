import React from "react";
import { Line, Part, Pt, shift, smooth, Soft } from "./svg";

// Head units: the face is about 300 wide, eyes sit on y ≈ 0.
const EYE = "M -31 4 C -20 -14 14 -18 31 -2 C 16 10 -14 14 -31 4 Z";

export const Eye: React.FC<{
  x: number;
  y: number;
  /** 1 for the eye on the viewer's right, -1 for the left one. */
  side: 1 | -1;
  iris: string;
  skin: string;
  line: string;
  /** 0 = wide open, 1 = closed. */
  lid?: number;
  /** Horizontal gaze in head units, positive = viewer's right. */
  look?: number;
}> = ({ x, y, side, iris, skin, line, lid = 0.1, look = 0 }) => {
  const ix = look * side;
  const a = -14 + 22 * lid;
  const b = -18 + 22 * lid;
  return (
    <g transform={`translate(${x} ${y}) scale(${side} 1)`}>
      <Part d={EYE} fill="#f1ece6">
        <path
          d="M -40 -30 L 40 -30 L 40 2 C 14 -8 -20 -6 -40 12 Z"
          fill="#000000"
          opacity={0.13}
        />
        <circle
          cx={ix}
          cy={1}
          r={12.5}
          fill={iris}
          stroke="rgba(0,0,0,0.45)"
          strokeWidth={2}
        />
        <circle cx={ix} cy={1} r={5.4} fill="#141010" />
        <circle cx={ix + 4} cy={-4} r={2.8} fill="#ffffff" opacity={0.9} />
        <path
          d={`M -40 -34 L 40 -34 L 40 -2 L 31 -2 C 14 ${b} -20 ${a} -31 4 L -40 4 Z`}
          fill={skin}
        />
      </Part>
      <Line
        d="M -26 -16 C -12 -31 14 -33 30 -17"
        color={line}
        width={2.4}
        opacity={0.5}
      />
      <Line
        d={`M -31 4 C -20 ${a} 14 ${b} 31 -2`}
        color="#2a1d18"
        width={4.5}
      />
      <Line d="M 29 -2 C 32 -3 34 -5 36 -7" color="#2a1d18" width={3} />
      <Line
        d="M -27 7 C -12 15 14 12 29 1"
        color={line}
        width={2}
        opacity={0.35}
      />
    </g>
  );
};

const SHOE: Pt[] = [
  [-29, -40],
  [-33, -24],
  [-33, -12],
  [31, -12],
  [32, -24],
  [29, -40],
  [15, -47],
  [0, -49],
  [-15, -47],
];

export const Sneaker: React.FC<{
  cx: number;
  upper: string;
  shade: string;
  sole: string;
  line: string;
}> = ({ cx, upper, shade, sole, line }) => (
  <>
    <Part d={smooth(shift(SHOE, cx))} fill={upper} line={line}>
      <Soft>
        <rect
          x={cx + 8}
          y={-60}
          width={40}
          height={60}
          fill={shade}
          opacity={0.7}
        />
      </Soft>
      <Line
        d={`M ${cx - 27} -22 C ${cx - 14} -31 ${cx + 14} -31 ${cx + 27} -22`}
        color={line}
        opacity={0.6}
      />
    </Part>
    <Part
      d={`M ${cx - 35} -14 Q ${cx - 36} -1 ${cx - 25} 0 L ${cx + 25} 0 Q ${cx + 36} -1 ${cx + 35} -14 Z`}
      fill={sole}
      line={line}
      lineWidth={1.4}
    >
      <rect
        x={cx - 40}
        y={-4}
        width={80}
        height={6}
        fill="#000000"
        opacity={0.12}
      />
    </Part>
  </>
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
const THUMB: Pt[] = [
  [-11, 8],
  [-17, 20],
  [-18, 34],
  [-14, 44],
  [-9, 40],
  [-8, 24],
];

/** A relaxed hand hanging at the side, thumb towards the body. */
export const Hand: React.FC<{
  cx: number;
  top: number;
  side: 1 | -1;
  skin: string;
  shade: string;
  line: string;
}> = ({ cx, top, side, skin, shade, line }) => {
  const place = (pts: Pt[]) =>
    pts.map(([x, y]): Pt => [cx + side * x * 1.15, top + y * 1.3]);
  return (
    <>
      <Part d={smooth(place(FINGERS))} fill={skin} line={line} lineWidth={1.3}>
        <Soft>
          <rect
            x={cx + 5}
            y={top}
            width={22}
            height={100}
            fill={shade}
            opacity={0.7}
          />
        </Soft>
        <Line
          d={`M ${cx - 9} ${top + 72} C ${cx - 3} ${top + 78} ${cx + 3} ${top + 78} ${cx + 10} ${top + 72}`}
          color={line}
          opacity={0.45}
        />
        <Line
          d={`M ${cx - 7} ${top + 82} C ${cx - 2} ${top + 86} ${cx + 3} ${top + 86} ${cx + 8} ${top + 82}`}
          color={line}
          opacity={0.35}
        />
        {/* Curled fingers */}
        {[-6, 0, 6].map((dx) => (
          <Line
            key={dx}
            d={`M ${cx + dx} ${top + 50} C ${cx + dx + 1} ${top + 66} ${cx + dx + 1} ${top + 80} ${cx + dx} ${top + 90}`}
            color={line}
            opacity={0.5}
          />
        ))}
      </Part>
      <Part d={smooth(place(THUMB))} fill={skin} line={line} lineWidth={1.3} />
    </>
  );
};

/** Two sports stripes running along an edge; render inside a clipped `Part`. */
export const StripeEdge: React.FC<{
  d: string;
  base: string;
  stripe: string;
}> = ({ d, base, stripe }) => (
  <>
    {(
      [
        [16, stripe],
        [11, base],
        [8, stripe],
        [4, base],
      ] as const
    ).map(([width, color]) => (
      <path
        key={width}
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinejoin="round"
      />
    ))}
  </>
);
