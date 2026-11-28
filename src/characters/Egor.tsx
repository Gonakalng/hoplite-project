import React from "react";
import { capGeometry } from "./cap";
import { CapLogo, SideBadge } from "./CapLogo";
import { Eye, Hand, Sneaker } from "./parts";
import { Crop, Figure, Line, mirror, Part, Pt, smooth, Soft } from "./svg";

export const EGOR_HEIGHT_CM = 185;

// Body units: floor at y = 0, crown of the head at -925. The head is drawn in
// head units (crown -205, chin 202) and scaled to 1/6.8 of his height.
const HEAD_K = 925 / 6.8 / 407;
const HEAD_Y = -925 + 205 * HEAD_K;

const skin = {
  base: "#efc4a2",
  shade: "#d49c7d",
  deep: "#b0765a",
  line: "#9c6449",
  blush: "#e39b86",
  lip: "#c98472",
};
const hair = {
  base: "#b48751",
  shade: "#8a6236",
  hi: "#d9b27c",
  line: "#5e4225",
};
const cap = {
  base: "#1c1c21",
  hi: "#45454f",
  seam: "#34343c",
  edge: "#0b0b0e",
};
const jacket = {
  base: "#262930",
  hi: "#4a505c",
  shade: "#121317",
  rib: "#1c1e23",
  lining: "#e57a2c",
  line: "#0d0e11",
};
const tee = { base: "#f3f1ec", shade: "#cfc9bf", line: "#b9b3a8" };
const jeans = {
  base: "#45618a",
  shade: "#2a3f5e",
  hi: "#7192bb",
  thread: "#c89a52",
  line: "#22324a",
};
const shoe = {
  upper: "#f4f3ef",
  shade: "#c9c6be",
  sole: "#ffffff",
  line: "#8f8b82",
};

// ---------- Head ----------

const FACE =
  "M 0 -205 C 84 -205 138 -152 140 -66 C 142 -10 140 34 132 80 C 124 126 100 166 58 194 C 38 207 -38 207 -58 194 C -100 166 -124 126 -132 80 C -140 34 -142 -10 -140 -66 C -138 -152 -84 -205 0 -205 Z";

const HAIR_BACK: Pt[] = [
  [-150, -130],
  [-164, -40],
  [-168, 40],
  [-160, 100],
  [-146, 130],
  [-126, 140],
  [-104, 120],
  [104, 120],
  [126, 140],
  [146, 130],
  [160, 100],
  [168, 40],
  [164, -40],
  [150, -130],
  [0, -200],
];
// Medium-length hair falling from under the cap to about the earlobe.
const SIDE_LOCK: Pt[] = [
  [-156, -100],
  [-166, -50],
  [-171, 0],
  [-169, 46],
  [-161, 84],
  [-151, 108],
  [-146, 88],
  [-138, 104],
  [-134, 74],
  [-128, 40],
  [-129, -10],
  [-133, -60],
  [-138, -100],
];
const FRINGE: Pt[] = [
  [-142, -92],
  [-130, -52],
  [-116, -68],
  [-102, -40],
  [-88, -64],
  [-72, -36],
  [-56, -60],
  [-40, -42],
  [-26, -68],
  [-6, -80],
  [-60, -96],
  [-120, -100],
];
const BROW: Pt[] = [
  [22, -36],
  [44, -46],
  [70, -48],
  [96, -40],
  [106, -33],
  [96, -35],
  [70, -40],
  [44, -38],
  [24, -29],
];

const CAP = capGeometry({
  radius: 158,
  height: 150,
  turnDeg: 40,
  elevationDeg: 8,
  baseY: -100,
  brimLength: 140,
});

const LOCK_STRANDS = [
  "M -158 -60 C -164 -10 -164 40 -156 96",
  "M -146 -64 C -150 -10 -150 40 -144 92",
  "M -136 -50 C -138 0 -136 40 -132 78",
];

const EgorHead: React.FC = () => (
  <g>
    <Part
      d={smooth(HAIR_BACK)}
      fill={hair.shade}
      line={hair.line}
      lineWidth={4}
    />

    <Part d={FACE} fill={skin.base} line={skin.line} lineWidth={4}>
      <Soft level="head">
        <ellipse
          cx={-104}
          cy={86}
          rx={22}
          ry={48}
          fill={skin.shade}
          opacity={0.45}
          transform="rotate(-14 -104 86)"
        />
        <ellipse
          cx={104}
          cy={86}
          rx={22}
          ry={48}
          fill={skin.deep}
          opacity={0.4}
          transform="rotate(14 104 86)"
        />
        <ellipse
          cx={-118}
          cy={-70}
          rx={20}
          ry={50}
          fill={skin.shade}
          opacity={0.4}
        />
        <path
          d={smooth([
            [14, -220],
            [72, -150],
            [92, -40],
            [88, 80],
            [62, 170],
            [0, 214],
            [230, 214],
            [230, -220],
          ])}
          fill={skin.shade}
          opacity={0.75}
        />
        <path
          d="M -200 -240 L 200 -240 L 200 -84 C 80 -56 -80 -56 -200 -84 Z"
          fill={skin.deep}
          opacity={0.45}
        />
        <ellipse
          cx={-58}
          cy={-6}
          rx={46}
          ry={24}
          fill={skin.shade}
          opacity={0.45}
        />
        <ellipse
          cx={58}
          cy={-6}
          rx={46}
          ry={24}
          fill={skin.shade}
          opacity={0.5}
        />
        <path
          d="M 10 -4 C 16 30 22 62 30 86 C 20 96 10 96 2 92 C 6 60 6 26 4 -4 Z"
          fill={skin.shade}
          opacity={0.8}
        />
        <ellipse
          cx={0}
          cy={112}
          rx={24}
          ry={8}
          fill={skin.deep}
          opacity={0.45}
        />
        <ellipse
          cx={-84}
          cy={62}
          rx={30}
          ry={16}
          fill={skin.blush}
          opacity={0.45}
        />
        <ellipse
          cx={84}
          cy={62}
          rx={30}
          ry={16}
          fill={skin.blush}
          opacity={0.3}
        />
        <ellipse
          cx={0}
          cy={170}
          rx={22}
          ry={8}
          fill={skin.shade}
          opacity={0.7}
        />
        <ellipse
          cx={-14}
          cy={186}
          rx={20}
          ry={9}
          fill="#ffffff"
          opacity={0.18}
        />
        <ellipse
          cx={-70}
          cy={30}
          rx={18}
          ry={10}
          fill="#ffffff"
          opacity={0.16}
        />
        <ellipse cx={-4} cy={80} rx={8} ry={16} fill="#ffffff" opacity={0.2} />
      </Soft>
    </Part>

    <Eye
      x={-58}
      y={6}
      side={-1}
      iris="#5b7d96"
      skin={skin.base}
      line={skin.line}
    />
    <Eye
      x={58}
      y={6}
      side={1}
      iris="#5b7d96"
      skin={skin.base}
      line={skin.line}
    />
    <path d={smooth(BROW)} fill={hair.shade} />
    <path d={smooth(mirror(BROW))} fill={hair.shade} />

    {/* Nose */}
    <Line
      d="M -24 80 C -36 86 -34 100 -21 103"
      color={skin.line}
      width={3.2}
      opacity={0.8}
    />
    <Line
      d="M 24 80 C 36 86 34 100 21 103"
      color={skin.line}
      width={3.2}
      opacity={0.8}
    />
    <ellipse
      cx={-11}
      cy={100}
      rx={7}
      ry={3.4}
      fill={skin.deep}
      opacity={0.75}
      transform="rotate(-12 -11 100)"
    />
    <ellipse
      cx={11}
      cy={100}
      rx={7}
      ry={3.4}
      fill={skin.deep}
      opacity={0.75}
      transform="rotate(12 11 100)"
    />
    {[
      [-30, 50],
      [-22, 58],
      [-38, 60],
      [32, 52],
      [24, 60],
      [40, 62],
    ].map(([x, y]) => (
      <circle
        key={`${x}${y}`}
        cx={x}
        cy={y}
        r={2.2}
        fill={skin.deep}
        opacity={0.28}
      />
    ))}

    {/* Mouth: a relaxed half smile */}
    <Part
      d="M -34 139 C -22 132 -12 129 -4 132 C -1 133 1 133 4 132 C 12 129 22 132 34 139 C 20 141 -20 141 -34 139 Z"
      fill={skin.lip}
    />
    <Part
      d="M -26 142 C -14 156 14 156 26 142 C 12 146 -12 146 -26 142 Z"
      fill="#d8988a"
    >
      <ellipse cx={4} cy={147} rx={9} ry={2.5} fill="#ffffff" opacity={0.35} />
    </Part>
    <Line d="M -38 137 C -20 144 18 144 38 135" color={skin.deep} width={3.4} />
    <Line
      d="M 36 134 C 40 136 41 139 40 141"
      color={skin.deep}
      width={2.4}
      opacity={0.6}
    />

    {/* Hair framing the face under the cap */}
    <Part d={smooth(SIDE_LOCK)} fill={hair.base} line={hair.line} lineWidth={3}>
      <Soft level="head">
        <path
          d="M -120 -110 L -120 120 L -140 120 L -140 -110 Z"
          fill={hair.shade}
          opacity={0.8}
        />
      </Soft>
      <Line
        d="M -152 -70 C -158 -20 -158 30 -152 80"
        color={hair.hi}
        width={4}
        opacity={0.8}
      />
      {LOCK_STRANDS.map((d) => (
        <Line key={d} d={d} color={hair.line} width={2} opacity={0.5} />
      ))}
    </Part>
    <Part
      d={smooth(mirror(SIDE_LOCK))}
      fill={hair.shade}
      line={hair.line}
      lineWidth={3}
    >
      <Line
        d="M 152 -70 C 158 -20 158 30 152 80"
        color={hair.base}
        width={3}
        opacity={0.7}
      />
      {LOCK_STRANDS.map((d) => (
        <g key={d} transform="scale(-1 1)">
          <Line d={d} color={hair.line} width={2} opacity={0.5} />
        </g>
      ))}
    </Part>
    <Part d={smooth(FRINGE)} fill={hair.base} line={hair.line} lineWidth={3}>
      <Soft level="head">
        <path
          d="M -160 -110 L 20 -110 L 20 -76 L -160 -76 Z"
          fill={hair.line}
          opacity={0.6}
        />
      </Soft>
      {[
        "M -110 -86 C -106 -72 -102 -58 -100 -46",
        "M -80 -86 C -76 -72 -72 -56 -70 -42",
        "M -50 -86 C -46 -74 -42 -62 -40 -48",
      ].map((d) => (
        <Line key={d} d={d} color={hair.line} width={2} opacity={0.55} />
      ))}
      <Line
        d="M -124 -78 C -121 -70 -119 -64 -116 -60"
        color={hair.hi}
        width={3}
        opacity={0.8}
      />
      <Line
        d="M -94 -78 C -91 -70 -89 -64 -86 -58"
        color={hair.hi}
        width={3}
        opacity={0.8}
      />
    </Part>

    {/* Black snapback, turned so the flat visor points off to the side */}
    <path d={CAP.brimEdge} fill={cap.edge} />
    <Part d={CAP.brimTop} fill={cap.base} line={cap.edge} lineWidth={3}>
      {CAP.brimStitches.map((d) => (
        <Line key={d} d={d} color={cap.seam} width={2} dash="5 4" />
      ))}
      <Soft level="head">
        <ellipse
          cx={20}
          cy={-66}
          rx={110}
          ry={14}
          fill={cap.hi}
          opacity={0.5}
        />
      </Soft>
    </Part>
    <Part d={CAP.crown} fill={cap.base} line={cap.edge} lineWidth={3}>
      <Soft level="head">
        <ellipse
          cx={-70}
          cy={-200}
          rx={70}
          ry={42}
          fill={cap.hi}
          opacity={0.8}
        />
        <rect
          x={80}
          y={-300}
          width={120}
          height={240}
          fill="#000000"
          opacity={0.45}
        />
      </Soft>
      {CAP.seams.map((d) => (
        <Line key={d} d={d} color={cap.seam} width={2.5} />
      ))}
      <Line d={CAP.bandStitch} color={cap.seam} width={2} dash="5 4" />
      {CAP.eyelets.map(({ at: [x, y], squash }) => (
        <ellipse
          key={`${x}`}
          cx={x}
          cy={y}
          rx={4.5 * squash}
          ry={4.5}
          fill={cap.edge}
          stroke={cap.seam}
          strokeWidth={1.5}
        />
      ))}
    </Part>
    <g transform={CAP.logo}>
      <CapLogo />
    </g>
    <g transform={CAP.sideBadge}>
      <SideBadge />
    </g>
    <ellipse
      cx={CAP.button[0]}
      cy={CAP.button[1]}
      rx={13}
      ry={7}
      fill={cap.base}
      stroke={cap.edge}
      strokeWidth={3}
    />
  </g>
);

// ---------- Body ----------

const SLEEVE: Pt[] = [
  [100, -746],
  [116, -742],
  [127, -724],
  [134, -688],
  [137, -640],
  [137, -590],
  [135, -540],
  [131, -494],
  [103, -494],
  [100, -540],
  [98, -592],
  [96, -642],
  [93, -690],
  [94, -726],
];

const JACKET_LEFT =
  "M -34 -750 C -60 -756 -96 -754 -112 -744 C -122 -724 -124 -690 -121 -650 C -118 -600 -112 -540 -108 -500 L -24 -500 C -27 -580 -31 -660 -34 -750 Z";
const JACKET_RIGHT =
  "M 34 -750 C 60 -756 96 -754 112 -744 C 122 -724 124 -690 121 -650 C 118 -600 112 -540 108 -500 L 24 -500 C 27 -580 31 -660 34 -750 Z";

const JEANS =
  "M -98 -470 L 98 -470 C 98 -420 96 -340 92 -260 C 88 -180 82 -100 76 -36 L 26 -36 C 22 -120 16 -220 12 -300 C 9 -360 4 -420 0 -440 C -4 -420 -9 -360 -12 -300 C -16 -220 -22 -120 -26 -36 L -76 -36 C -82 -100 -88 -180 -92 -260 C -96 -340 -98 -420 -98 -470 Z";

const ribLines = (from: number, to: number, top: number, bottom: number) =>
  Array.from({ length: Math.floor((to - from) / 7) }, (_, i) => {
    const x = from + 4 + i * 7;
    return (
      <Line
        key={x}
        d={`M ${x} ${top} L ${x} ${bottom}`}
        color="#000000"
        opacity={0.35}
      />
    );
  });

const Jeans: React.FC = () => (
  <Part d={JEANS} fill={jeans.base} line={jeans.line} lineWidth={1.8}>
    <Soft>
      <path
        d="M -70 -450 C -66 -350 -64 -250 -56 -120 L -44 -120 C -50 -250 -52 -350 -56 -450 Z"
        fill={jeans.hi}
        opacity={0.6}
      />
      <path
        d="M 40 -440 C 42 -350 44 -250 44 -140 L 52 -140 C 54 -250 52 -350 50 -440 Z"
        fill={jeans.hi}
        opacity={0.35}
      />
      <path
        d={smooth([
          [-30, -470],
          [-4, -446],
          [-12, -300],
          [-20, -160],
          [-26, -30],
          [-44, -30],
          [-36, -200],
          [-30, -340],
        ])}
        fill={jeans.shade}
        opacity={0.8}
      />
      <path
        d={smooth([
          [70, -470],
          [104, -470],
          [98, -300],
          [88, -140],
          [80, -30],
          [58, -30],
          [68, -160],
          [74, -320],
        ])}
        fill={jeans.shade}
        opacity={0.9}
      />
      <path
        d={smooth([
          [-16, -470],
          [16, -470],
          [8, -420],
          [0, -396],
          [-8, -420],
        ])}
        fill={jeans.shade}
        opacity={0.8}
      />
      <path
        d="M -110 -480 L 110 -480 L 110 -452 L -110 -452 Z"
        fill={jeans.shade}
        opacity={0.6}
      />
    </Soft>
    <Line
      d="M -40 -436 L -18 -444"
      color={jeans.hi}
      width={1.5}
      opacity={0.6}
    />
    <Line
      d="M -42 -426 L -20 -432"
      color={jeans.hi}
      width={1.5}
      opacity={0.6}
    />
    <Line d="M 40 -436 L 18 -444" color={jeans.hi} width={1.5} opacity={0.35} />
    <Line d="M 0 -470 L 0 -444" color={jeans.line} width={1.5} />
    <Line
      d="M 9 -470 L 9 -450 C 9 -444 5 -441 1 -442"
      color={jeans.thread}
      dash="3 2"
    />
    <Line
      d="M -94 -468 C -91 -360 -85 -200 -73 -40"
      color={jeans.thread}
      opacity={0.55}
      dash="3 2"
    />
    <Line
      d="M 94 -468 C 91 -360 85 -200 73 -40"
      color={jeans.thread}
      opacity={0.4}
      dash="3 2"
    />
    {[-1, 1].map((s) => (
      <g key={s} transform={`scale(${s} 1)`}>
        <Line
          d="M -76 -72 C -62 -64 -42 -66 -28 -74"
          color={jeans.shade}
          width={2}
        />
        <Line
          d="M -76 -54 C -60 -48 -42 -50 -27 -58"
          color={jeans.shade}
          width={2}
        />
        <Line
          d="M -70 -270 C -58 -264 -44 -266 -34 -272"
          color={jeans.shade}
          width={1.5}
          opacity={0.6}
        />
      </g>
    ))}
  </Part>
);

const Torso: React.FC = () => (
  <>
    <Part
      d="M -46 -750 C -36 -768 36 -768 46 -750 L 40 -742 C 28 -756 -28 -756 -40 -742 Z"
      fill={jacket.rib}
      line={jacket.line}
    />
    {/* Neck widening into the trapezius */}
    <Part
      d="M -21 -820 L -22 -782 C -24 -766 -42 -756 -62 -748 L 62 -748 C 42 -756 24 -766 22 -782 L 21 -820 Z"
      fill={skin.base}
      line={skin.line}
      lineWidth={1.3}
    >
      <Soft>
        <rect
          x={6}
          y={-830}
          width={70}
          height={90}
          fill={skin.shade}
          opacity={0.8}
        />
        <path
          d={smooth([
            [-26, -800],
            [0, -778],
            [26, -800],
            [26, -768],
            [0, -760],
            [-26, -770],
          ])}
          fill={skin.deep}
          opacity={0.6}
        />
      </Soft>
    </Part>
    <Part
      d="M -42 -746 L -25 -744 C -14 -728 14 -728 25 -744 L 42 -746 L 36 -468 L -36 -468 Z"
      fill={tee.base}
      line={tee.line}
    >
      <Soft>
        <rect
          x={10}
          y={-760}
          width={40}
          height={300}
          fill={tee.shade}
          opacity={0.8}
        />
        <rect
          x={-50}
          y={-760}
          width={18}
          height={300}
          fill={tee.shade}
          opacity={0.6}
        />
        <path
          d="M -40 -740 L 40 -740 L 40 -716 L -40 -716 Z"
          fill={tee.shade}
          opacity={0.5}
        />
      </Soft>
      <Line
        d="M -20 -640 C -12 -620 -10 -590 -14 -560"
        color={tee.line}
        opacity={0.5}
      />
      <Line
        d="M 4 -600 C 8 -580 6 -540 2 -510"
        color={tee.line}
        opacity={0.4}
      />
    </Part>
    <Line
      d="M -25 -744 C -14 -726 14 -726 25 -744"
      color={tee.line}
      width={3}
    />

    <Part d={JACKET_LEFT} fill={jacket.base} line={jacket.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -90 -730 C -84 -680 -80 -620 -82 -560 L -66 -560 C -64 -620 -66 -680 -72 -730 Z"
          fill={jacket.hi}
          opacity={0.75}
        />
        <rect
          x={-130}
          y={-720}
          width={18}
          height={220}
          fill={jacket.shade}
          opacity={0.8}
        />
        <rect
          x={-40}
          y={-760}
          width={14}
          height={260}
          fill={jacket.shade}
          opacity={0.6}
        />
      </Soft>
      <Line d="M -98 -548 L -58 -584" color={jacket.shade} width={7} />
      <Line
        d="M -97 -553 L -59 -588"
        color={jacket.hi}
        width={1.5}
        opacity={0.6}
      />
      <Line
        d="M -96 -506 C -92 -520 -88 -530 -84 -546"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M -60 -506 C -58 -520 -60 -536 -64 -548"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M -36 -740 C -60 -730 -90 -720 -112 -700"
        color={jacket.shade}
        width={2}
        opacity={0.7}
      />
    </Part>
    <Part
      d={JACKET_RIGHT}
      fill={jacket.base}
      line={jacket.line}
      lineWidth={1.8}
    >
      <Soft>
        <path
          d={smooth([
            [56, -770],
            [130, -750],
            [130, -480],
            [56, -480],
            [66, -640],
          ])}
          fill={jacket.shade}
          opacity={0.85}
        />
        <path
          d="M 40 -730 C 44 -680 46 -620 44 -560 L 54 -560 C 56 -620 54 -680 50 -730 Z"
          fill={jacket.hi}
          opacity={0.4}
        />
      </Soft>
      <Line d="M 98 -548 L 58 -584" color={jacket.line} width={7} />
      <Line
        d="M 96 -506 C 92 -520 88 -530 84 -546"
        color={jacket.line}
        width={2}
      />
      <Line
        d="M 36 -740 C 60 -730 90 -720 112 -700"
        color={jacket.line}
        width={2}
        opacity={0.7}
      />
    </Part>
    {[-1, 1].map((s) => (
      <g key={s} transform={`scale(${s} 1)`}>
        <path
          d="M -24 -500 C -27 -580 -31 -660 -34 -750 L -29 -750 C -26 -660 -22 -580 -19 -500 Z"
          fill={jacket.lining}
        />
        <Line
          d="M -25 -500 C -28 -580 -32 -660 -35 -748"
          color="#6b6f79"
          width={2}
          dash="2 1.5"
        />
      </g>
    ))}
    <Part
      d="M -109 -503 L -22 -503 L -21 -468 L -105 -468 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {ribLines(-110, -20, -503, -468)}
    </Part>
    <Part
      d="M 109 -503 L 22 -503 L 21 -468 L 105 -468 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {ribLines(20, 110, -503, -468)}
      <Soft>
        <rect
          x={50}
          y={-510}
          width={80}
          height={50}
          fill="#000000"
          opacity={0.4}
        />
      </Soft>
    </Part>
    <Part
      d="M -46 -752 C -52 -738 -46 -722 -36 -712 L -31 -738 C -34 -746 -40 -751 -46 -752 Z"
      fill={jacket.rib}
      line={jacket.line}
    />
    <Part
      d="M 46 -752 C 52 -738 46 -722 36 -712 L 31 -738 C 34 -746 40 -751 46 -752 Z"
      fill={jacket.rib}
      line={jacket.line}
    />
  </>
);

const Arms: React.FC = () => (
  <>
    <Part
      d={smooth(mirror(SLEEVE))}
      fill={jacket.base}
      line={jacket.line}
      lineWidth={1.8}
    >
      <Soft>
        <path
          d={smooth([
            [-132, -730],
            [-122, -730],
            [-126, -600],
            [-127, -510],
            [-134, -510],
            [-137, -600],
          ])}
          fill={jacket.hi}
          opacity={0.8}
        />
        <path
          d="M -106 -730 L -94 -730 L -98 -490 L -112 -490 Z"
          fill={jacket.shade}
          opacity={0.8}
        />
      </Soft>
      <Line
        d="M -99 -602 C -110 -597 -124 -599 -135 -606"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M -101 -578 C -112 -574 -124 -576 -135 -582"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M -104 -538 C -114 -535 -124 -536 -133 -540"
        color={jacket.shade}
        width={2}
      />
    </Part>
    <Part
      d={smooth(SLEEVE)}
      fill={jacket.base}
      line={jacket.line}
      lineWidth={1.8}
    >
      <Soft>
        <path
          d={smooth([
            [118, -760],
            [150, -760],
            [150, -480],
            [120, -480],
            [126, -600],
          ])}
          fill={jacket.shade}
          opacity={0.9}
        />
        <path
          d="M 102 -720 L 110 -720 L 108 -500 L 102 -500 Z"
          fill={jacket.hi}
          opacity={0.35}
        />
      </Soft>
      <Line
        d="M 99 -602 C 110 -597 124 -599 135 -606"
        color={jacket.line}
        width={2}
      />
      <Line
        d="M 101 -578 C 112 -574 124 -576 135 -582"
        color={jacket.line}
        width={2}
      />
      <Line
        d="M 104 -538 C 114 -535 124 -536 133 -540"
        color={jacket.line}
        width={2}
      />
      {/* MA-1 utility pocket */}
      <Part
        d="M 111 -704 L 130 -700 L 129 -668 L 110 -672 Z"
        fill={jacket.base}
        line={jacket.line}
        lineWidth={1.2}
      >
        <rect
          x={120}
          y={-710}
          width={14}
          height={50}
          fill={jacket.shade}
          opacity={0.5}
        />
      </Part>
      <Line d="M 112 -700 L 129 -697" color="#7a7d86" width={1.4} />
      <Line d="M 116 -688 L 116 -673" color={jacket.line} />
      <Line d="M 121 -687 L 121 -672" color={jacket.line} />
    </Part>
    {[-1, 1].map((s) => (
      <Part
        key={s}
        d={`M ${s * 102} -497 L ${s * 132} -497 L ${s * 129} -462 L ${s * 105} -462 Z`}
        fill={jacket.rib}
        line={jacket.line}
      >
        {ribLines(s > 0 ? 100 : -134, s > 0 ? 134 : -100, -497, -462)}
      </Part>
    ))}
    <Hand
      cx={-117}
      top={-466}
      side={-1}
      skin={skin.base}
      shade={skin.shade}
      line={skin.line}
    />
    <Hand
      cx={117}
      top={-466}
      side={1}
      skin={skin.base}
      shade={skin.shade}
      line={skin.line}
    />
  </>
);

export const Egor: React.FC<{ scale?: number; crop?: Crop }> = ({
  scale,
  crop,
}) => (
  <Figure heightCm={EGOR_HEIGHT_CM} scale={scale} crop={crop}>
    <Soft>
      <ellipse cx={0} cy={0} rx={130} ry={10} fill="#000000" opacity={0.22} />
    </Soft>
    <Sneaker cx={-51} {...shoe} />
    <Sneaker cx={51} {...shoe} />
    <Jeans />
    <g transform="scale(0.94 1)">
      <Torso />
      <Arms />
    </g>
    <g transform={`translate(0 ${HEAD_Y}) scale(${HEAD_K})`}>
      <EgorHead />
    </g>
  </Figure>
);
