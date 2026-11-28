import React from "react";
import { capGeometry } from "../cap";
import { Eye, Hand } from "../parts";
import { Line, Part, Pt, smooth, Soft } from "../svg";
import { HandSide, SneakerSide } from "../viewParts";
import {
  hair,
  HEAD_K,
  HEAD_Y,
  jacket,
  jeans,
  shoe,
  skin,
  tee,
} from "./palette";
import { Snapback } from "./Snapback";

// Turned 40° towards screen right. Key points come from the front and side
// views projected with x' = x·cos40° + z·sin40° (z = towards the viewer in
// the front view), so the face midline sits at x' ≈ 94 head units.
const HEAD_X = 13.4 * Math.sin((40 * Math.PI) / 180);

const CAP = capGeometry({
  radius: 158,
  height: 150,
  turnDeg: 40 + 40,
  elevationDeg: 8,
  baseY: -100,
  brimLength: 140,
});

const FACE =
  "M 0 -205 C 80 -206 132 -160 140 -80 C 143 -50 142 -30 138 -14 C 136 -4 138 10 140 24 C 142 44 140 70 132 96 C 124 130 112 160 100 182 C 94 194 88 204 78 207 C 50 210 10 196 -30 176 C -60 160 -84 146 -94 134 C -108 116 -118 100 -124 84 L -150 40 C -168 -60 -110 -200 0 -205 Z";

const EAR =
  "M -112 -20 C -124 -32 -150 -30 -158 -8 C -164 12 -160 44 -152 66 C -146 84 -136 98 -124 100 C -116 100 -112 92 -114 82 C -116 70 -112 60 -112 46 C -110 28 -106 -6 -112 -20 Z";

const HAIR_BACK: Pt[] = [
  [-150, -150],
  [-180, -60],
  [-188, 20],
  [-182, 90],
  [-168, 132],
  [-148, 118],
  [-130, 142],
  [-110, 120],
  [-90, 126],
  [0, 60],
  [120, 110],
  [146, 100],
  [156, 40],
  [154, -40],
  [140, -130],
  [0, -200],
];

const NEAR_LOCK: Pt[] = [
  [-36, -106],
  [-46, -66],
  [-56, -26],
  [-64, 12],
  [-70, 44],
  [-80, 24],
  [-98, 18],
  [-118, 22],
  [-140, 28],
  [-160, 44],
  [-164, 84],
  [-170, 126],
  [-178, 108],
  [-186, 70],
  [-190, 10],
  [-184, -60],
  [-162, -120],
  [-100, -140],
  [0, -132],
];

const FAR_LOCK: Pt[] = [
  [126, -106],
  [146, -102],
  [156, -60],
  [160, 0],
  [157, 50],
  [151, 98],
  [144, 112],
  [140, 92],
  [134, 104],
  [134, 62],
  [137, 14],
  [137, -40],
  [130, -90],
];

const FRINGE: Pt[] = [
  [-109, -92],
  [-64, -52],
  [-35, -68],
  [-12, -40],
  [8, -64],
  [28, -36],
  [45, -60],
  [62, -42],
  [75, -68],
  [92, -80],
  [41, -96],
  [-42, -100],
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
const NEAR_BROW = BROW.map(([x, y]): Pt => [38 - (x - 64) * 0.85, y]);
const FAR_BROW = BROW.map(([x, y]): Pt => [123 + (x - 64) * 0.42, y + 2]);

const squash = (cx: number, k: number) =>
  `translate(${cx} 0) scale(${k} 1) translate(${-cx} 0)`;

const EgorHeadThreeQuarter: React.FC = () => (
  <g>
    <Part
      d={smooth(HAIR_BACK)}
      fill={hair.shade}
      line={hair.line}
      lineWidth={4}
    >
      <Soft level="head">
        <path
          d="M -200 60 L 0 60 L 0 160 L -200 160 Z"
          fill={hair.line}
          opacity={0.5}
        />
      </Soft>
    </Part>

    <Part d={FACE} fill={skin.base} line={skin.line} lineWidth={4}>
      <Soft level="head">
        <path
          d="M -200 -240 L 220 -240 L 220 -84 C 100 -60 -100 -60 -200 -84 Z"
          fill={skin.deep}
          opacity={0.45}
        />
        {/* Far side of the face turns away from the light */}
        <path
          d={smooth([
            [112, -150],
            [128, -40],
            [126, 60],
            [112, 150],
            [80, 214],
            [200, 214],
            [200, -150],
          ])}
          fill={skin.shade}
          opacity={0.75}
        />
        <path
          d={smooth([
            [-110, 120],
            [-20, 186],
            [80, 214],
            [80, 240],
            [-110, 240],
          ])}
          fill={skin.deep}
          opacity={0.5}
        />
        <ellipse
          cx={-70}
          cy={-20}
          rx={24}
          ry={70}
          fill={skin.shade}
          opacity={0.5}
        />
        <ellipse
          cx={36}
          cy={-4}
          rx={42}
          ry={22}
          fill={skin.shade}
          opacity={0.45}
        />
        <ellipse
          cx={118}
          cy={-6}
          rx={20}
          ry={20}
          fill={skin.shade}
          opacity={0.6}
        />
        {/* Shadow side of the nose */}
        <path
          d={smooth([
            [100, -4],
            [116, 50],
            [124, 92],
            [134, 96],
            [130, 40],
            [116, -4],
          ])}
          fill={skin.shade}
          opacity={0.8}
        />
        <ellipse
          cx={104}
          cy={110}
          rx={18}
          ry={7}
          fill={skin.deep}
          opacity={0.5}
        />
        <ellipse
          cx={86}
          cy={170}
          rx={20}
          ry={8}
          fill={skin.shade}
          opacity={0.7}
        />
        <ellipse
          cx={10}
          cy={62}
          rx={32}
          ry={16}
          fill={skin.blush}
          opacity={0.45}
        />
        <ellipse
          cx={126}
          cy={62}
          rx={10}
          ry={14}
          fill={skin.blush}
          opacity={0.3}
        />
        <ellipse cx={0} cy={30} rx={22} ry={11} fill="#ffffff" opacity={0.16} />
        <ellipse
          cx={98}
          cy={60}
          rx={6}
          ry={18}
          fill="#ffffff"
          opacity={0.22}
          transform="rotate(-16 98 60)"
        />
        <ellipse
          cx={76}
          cy={188}
          rx={18}
          ry={8}
          fill="#ffffff"
          opacity={0.18}
        />
      </Soft>
    </Part>

    <Part d={EAR} fill={skin.base} line={skin.line} lineWidth={4}>
      <Soft level="head">
        <ellipse
          cx={-128}
          cy={46}
          rx={10}
          ry={24}
          fill={skin.deep}
          opacity={0.5}
        />
      </Soft>
      <Line
        d="M -118 -10 C -136 -20 -150 -12 -152 8 C -154 30 -148 58 -138 74"
        color={skin.line}
        width={3}
        opacity={0.7}
      />
    </Part>

    <g transform={squash(36, 0.92)}>
      <Eye
        x={36}
        y={6}
        side={-1}
        iris="#5b7d96"
        skin={skin.base}
        line={skin.line}
        look={4}
      />
    </g>
    <g transform={squash(121, 0.5)}>
      <Eye
        x={121}
        y={6}
        side={1}
        iris="#5b7d96"
        skin={skin.base}
        line={skin.line}
        look={4}
      />
    </g>
    <path d={smooth(NEAR_BROW)} fill={hair.shade} />
    <path d={smooth(FAR_BROW)} fill={hair.shade} />

    {/* Nose: tip silhouette against the far cheek, near wing and nostril */}
    <Line
      d="M 110 56 C 120 70 125 84 121 94 C 118 100 111 103 104 101"
      color={skin.line}
      width={3.2}
      opacity={0.8}
    />
    <Line
      d="M 86 80 C 75 86 77 100 91 103"
      color={skin.line}
      width={3.2}
      opacity={0.8}
    />
    <ellipse
      cx={100}
      cy={100}
      rx={7}
      ry={3.2}
      fill={skin.deep}
      opacity={0.8}
      transform="rotate(-8 100 100)"
    />
    {[
      [60, 50],
      [68, 58],
      [54, 60],
      [112, 52],
      [116, 60],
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

    {/* Relaxed half smile; the far half is foreshortened */}
    <Part
      d="M 56 139 C 68 132 80 129 90 132 C 94 133 97 133 100 132 C 106 130 110 132 113 136 C 104 140 70 141 56 139 Z"
      fill={skin.lip}
    />
    <Part
      d="M 62 142 C 74 155 96 155 107 141 C 97 145 76 146 62 142 Z"
      fill="#d8988a"
    >
      <ellipse cx={88} cy={147} rx={8} ry={2.5} fill="#ffffff" opacity={0.35} />
    </Part>
    <Line d="M 52 137 C 70 144 98 144 114 134" color={skin.deep} width={3.4} />
    <Line
      d="M 112 133 C 115 135 116 138 115 140"
      color={skin.deep}
      width={2.4}
      opacity={0.6}
    />

    <Part d={smooth(NEAR_LOCK)} fill={hair.base} line={hair.line} lineWidth={3}>
      <Soft level="head">
        <path
          d="M -40 -140 L 40 -140 L 40 60 L -40 60 Z"
          fill={hair.shade}
          opacity={0.5}
        />
        <path
          d="M -220 40 L -60 40 L -60 160 L -220 160 Z"
          fill={hair.shade}
          opacity={0.6}
        />
        <ellipse
          cx={-150}
          cy={-40}
          rx={24}
          ry={70}
          fill={hair.hi}
          opacity={0.7}
        />
      </Soft>
      {[
        "M -160 -100 C -176 -40 -178 30 -170 110",
        "M -130 -110 C -150 -50 -156 10 -152 40",
        "M -90 -110 C -100 -60 -106 -20 -108 16",
        "M -50 -110 C -56 -60 -60 -20 -66 30",
      ].map((d) => (
        <Line key={d} d={d} color={hair.line} width={2} opacity={0.5} />
      ))}
      <Line
        d="M -172 -60 C -180 -10 -178 40 -170 90"
        color={hair.hi}
        width={4}
        opacity={0.8}
      />
    </Part>
    <Part d={smooth(FAR_LOCK)} fill={hair.shade} line={hair.line} lineWidth={3}>
      <Line
        d="M 148 -70 C 154 -20 154 30 148 80"
        color={hair.base}
        width={3}
        opacity={0.7}
      />
    </Part>
    <Part d={smooth(FRINGE)} fill={hair.base} line={hair.line} lineWidth={3}>
      <Soft level="head">
        <path
          d="M -140 -110 L 120 -110 L 120 -76 L -140 -76 Z"
          fill={hair.line}
          opacity={0.6}
        />
      </Soft>
      {[
        "M -70 -86 C -66 -72 -62 -60 -60 -50",
        "M -30 -86 C -26 -72 -22 -58 -18 -44",
        "M 10 -86 C 14 -74 18 -62 22 -44",
        "M 44 -86 C 48 -76 52 -66 56 -50",
      ].map((d) => (
        <Line key={d} d={d} color={hair.line} width={2} opacity={0.55} />
      ))}
      <Line
        d="M -84 -78 C -81 -70 -78 -64 -74 -60"
        color={hair.hi}
        width={3}
        opacity={0.8}
      />
      <Line
        d="M -44 -78 C -41 -70 -38 -64 -34 -58"
        color={hair.hi}
        width={3}
        opacity={0.8}
      />
    </Part>

    <g transform="translate(-9 0)">
      <Snapback geo={CAP} brimHi={{ cx: 200, cy: -90, rx: 60 }} shadeX={70} />
    </g>
  </g>
);

// ---------- Body ----------

const NEAR_SLEEVE: Pt[] = [
  [-80, -750],
  [-98, -742],
  [-109, -722],
  [-113, -688],
  [-113, -640],
  [-111, -600],
  [-107, -560],
  [-103, -520],
  [-101, -497],
  [-67, -497],
  [-66, -530],
  [-68, -570],
  [-70, -610],
  [-70, -650],
  [-68, -700],
  [-68, -734],
];

const FAR_SLEEVE: Pt[] = [
  [76, -752],
  [94, -746],
  [105, -726],
  [110, -690],
  [112, -640],
  [110, -590],
  [108, -540],
  [106, -497],
  [80, -497],
  [78, -540],
  [76, -600],
  [74, -660],
  [72, -720],
];

const NEAR_PANEL =
  "M -2 -752 C -30 -756 -66 -754 -82 -746 C -90 -726 -93 -690 -92 -650 C -90 -600 -84 -540 -80 -500 L 14 -500 C 14 -560 13 -620 11 -660 C 8 -700 4 -730 -2 -752 Z";
const FAR_PANEL =
  "M 52 -754 C 66 -756 76 -752 82 -746 C 88 -726 91 -690 90 -650 C 89 -600 86 -540 84 -500 L 51 -500 C 56 -560 62 -620 63 -660 C 63 -700 58 -730 52 -754 Z";

const FAR_LEG =
  "M -20 -470 L 82 -470 C 86 -430 86 -380 84 -330 C 82 -270 79 -230 76 -190 C 72 -130 68 -80 66 -36 L 12 -36 C 10 -80 6 -150 4 -200 C 2 -260 -2 -330 -6 -400 Z";
const NEAR_LEG =
  "M -84 -470 L 34 -470 C 34 -446 26 -426 12 -414 C 6 -340 2 -280 -2 -230 C -6 -160 -10 -90 -12 -36 L -66 -36 C -72 -100 -78 -170 -80 -230 C -84 -300 -88 -380 -86 -440 C -86 -455 -85 -462 -84 -470 Z";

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
  <>
    <Part d={FAR_LEG} fill={jeans.base} line={jeans.line} lineWidth={1.8}>
      <Soft>
        <path
          d={smooth([
            [50, -470],
            [100, -470],
            [90, -300],
            [80, -100],
            [74, -30],
            [50, -30],
            [56, -160],
            [62, -320],
          ])}
          fill={jeans.shade}
          opacity={0.85}
        />
        <path
          d="M 10 -420 L 30 -420 L 22 -40 L 6 -40 Z"
          fill={jeans.shade}
          opacity={0.6}
        />
        <path
          d="M 30 -440 C 32 -350 34 -250 34 -140 L 42 -140 C 44 -250 42 -350 40 -440 Z"
          fill={jeans.hi}
          opacity={0.35}
        />
      </Soft>
      <Line
        d="M 78 -466 C 76 -360 70 -200 62 -40"
        color={jeans.thread}
        opacity={0.4}
        dash="3 2"
      />
      <Line d="M 66 -72 C 52 -64 30 -66 14 -74" color={jeans.shade} width={2} />
      <Line d="M 66 -54 C 50 -48 30 -50 13 -58" color={jeans.shade} width={2} />
    </Part>
    <Part d={NEAR_LEG} fill={jeans.base} line={jeans.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -58 -450 C -54 -350 -52 -250 -46 -120 L -34 -120 C -40 -250 -42 -350 -44 -450 Z"
          fill={jeans.hi}
          opacity={0.6}
        />
        <path
          d={smooth([
            [6, -470],
            [40, -470],
            [10, -300],
            [0, -160],
            [-6, -30],
            [-24, -30],
            [-16, -200],
            [-6, -340],
          ])}
          fill={jeans.shade}
          opacity={0.75}
        />
        <path
          d="M -110 -480 L 110 -480 L 110 -452 L -110 -452 Z"
          fill={jeans.shade}
          opacity={0.55}
        />
      </Soft>
      <Line
        d="M -76 -466 C -74 -360 -70 -200 -60 -40"
        color={jeans.thread}
        opacity={0.55}
        dash="3 2"
      />
      {/* Fly, near front pocket and coin pocket */}
      <Line d="M 30 -470 L 29 -444" color={jeans.line} width={1.5} />
      <Line
        d="M 24 -470 L 23 -450 C 23 -444 26 -441 29 -442"
        color={jeans.thread}
        dash="3 2"
      />
      <Line
        d="M -32 -452 C -22 -444 -12 -440 -2 -440"
        color={jeans.line}
        width={1.6}
      />
      <Line
        d="M -26 -436 L -8 -442"
        color={jeans.hi}
        width={1.5}
        opacity={0.6}
      />
      <Line
        d="M -66 -72 C -52 -64 -30 -66 -14 -74"
        color={jeans.shade}
        width={2}
      />
      <Line
        d="M -66 -54 C -50 -48 -30 -50 -13 -58"
        color={jeans.shade}
        width={2}
      />
      <Line
        d="M -62 -270 C -50 -264 -36 -266 -26 -272"
        color={jeans.shade}
        width={1.5}
        opacity={0.6}
      />
    </Part>
    <Line d="M -84 -452 L 82 -452" color={jeans.line} width={1.5} />
    {[-76, -34, 60].map((x) => (
      <path
        key={x}
        d={`M ${x - 3} -472 L ${x + 3} -472 L ${x + 3} -446 L ${x - 3} -446 Z`}
        fill={jeans.base}
        stroke={jeans.line}
        strokeWidth={1.2}
      />
    ))}
  </>
);

const Torso: React.FC = () => (
  <>
    {/* Back of the knit collar, behind the neck */}
    <Part
      d="M -40 -748 C -30 -770 40 -772 52 -752 L 46 -744 C 32 -760 -24 -758 -34 -740 Z"
      fill={jacket.rib}
      line={jacket.line}
    />
    <Part
      d="M -16 -824 L -18 -784 C -22 -768 -40 -758 -62 -748 L 52 -750 C 38 -758 28 -770 26 -786 L 26 -820 Z"
      fill={skin.base}
      line={skin.line}
      lineWidth={1.3}
    >
      <Soft>
        <rect
          x={10}
          y={-830}
          width={60}
          height={90}
          fill={skin.shade}
          opacity={0.85}
        />
        <path
          d={smooth([
            [-20, -800],
            [8, -778],
            [30, -800],
            [30, -768],
            [8, -760],
            [-20, -770],
          ])}
          fill={skin.deep}
          opacity={0.55}
        />
      </Soft>
    </Part>
    <Part
      d="M -4 -748 L 54 -752 C 60 -720 66 -680 66 -640 C 64 -580 58 -520 52 -468 L 12 -468 C 14 -560 13 -640 10 -690 C 8 -716 4 -734 -4 -748 Z"
      fill={tee.base}
      line={tee.line}
    >
      <Soft>
        <rect x={40} y={-760} width={40} height={300} fill={tee.shade} />
        <path
          d="M -10 -740 L 60 -744 L 60 -720 L -10 -716 Z"
          fill={tee.shade}
          opacity={0.5}
        />
      </Soft>
      <Line
        d="M 20 -640 C 26 -620 28 -590 24 -560"
        color={tee.line}
        opacity={0.5}
      />
    </Part>
    <Line d="M 0 -745 C 8 -730 30 -728 40 -746" color={tee.line} width={3} />

    <Part d={NEAR_PANEL} fill={jacket.base} line={jacket.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -62 -730 C -56 -680 -52 -620 -54 -560 L -38 -560 C -36 -620 -38 -680 -44 -730 Z"
          fill={jacket.hi}
          opacity={0.75}
        />
        <rect
          x={-100}
          y={-720}
          width={14}
          height={220}
          fill={jacket.shade}
          opacity={0.7}
        />
        <rect
          x={-6}
          y={-760}
          width={22}
          height={260}
          fill={jacket.shade}
          opacity={0.6}
        />
      </Soft>
      {/* Slash pocket */}
      <Line d="M -40 -548 L -4 -584" color={jacket.shade} width={7} />
      <Line
        d="M -39 -553 L -5 -588"
        color={jacket.hi}
        width={1.5}
        opacity={0.6}
      />
      <Line
        d="M -6 -740 C -30 -730 -60 -720 -82 -700"
        color={jacket.shade}
        width={2}
        opacity={0.7}
      />
      <Line
        d="M -40 -506 C -36 -520 -32 -530 -28 -546"
        color={jacket.shade}
        width={2}
      />
    </Part>
    <Part d={FAR_PANEL} fill={jacket.base} line={jacket.line} lineWidth={1.8}>
      <Soft>
        <rect
          x={66}
          y={-770}
          width={40}
          height={290}
          fill={jacket.shade}
          opacity={0.85}
        />
      </Soft>
      <Line d="M 84 -548 L 66 -578" color={jacket.line} width={6} />
    </Part>
    {/* Orange lining along the open front */}
    <path
      d="M 14 -500 C 14 -560 13 -620 11 -660 C 8 -700 4 -730 -2 -752 L 3 -752 C 9 -730 13 -700 16 -660 C 18 -620 19 -560 19 -500 Z"
      fill={jacket.lining}
    />
    <path
      d="M 51 -500 C 56 -560 62 -620 63 -660 C 63 -700 58 -730 52 -754 L 47 -753 C 53 -730 58 -700 58 -660 C 57 -620 52 -560 46 -500 Z"
      fill={jacket.lining}
    />
    <Line
      d="M 13 -500 C 13 -560 12 -620 10 -660 C 7 -700 3 -730 -3 -750"
      color="#6b6f79"
      width={2}
      dash="2 1.5"
    />
    <Line
      d="M 52 -500 C 57 -560 63 -620 64 -660 C 64 -700 59 -730 53 -752"
      color="#6b6f79"
      width={2}
      dash="2 1.5"
    />
    <Part
      d="M -81 -503 L 16 -503 L 17 -468 L -78 -468 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {ribLines(-82, 16, -503, -468)}
    </Part>
    <Part
      d="M 46 -503 L 85 -503 L 82 -468 L 48 -468 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {ribLines(46, 86, -503, -468)}
      <Soft>
        <rect
          x={40}
          y={-510}
          width={60}
          height={50}
          fill="#000000"
          opacity={0.4}
        />
      </Soft>
    </Part>
    {/* Collar ends at the front */}
    <Part
      d="M -6 -754 C -12 -740 -8 -724 0 -714 L 3 -738 C 1 -746 -2 -752 -6 -754 Z"
      fill={jacket.rib}
      line={jacket.line}
    />
    <Part
      d="M 54 -756 C 58 -742 54 -726 46 -716 L 44 -740 C 46 -748 50 -754 54 -756 Z"
      fill={jacket.rib}
      line={jacket.line}
    />
  </>
);

const FarArm: React.FC = () => (
  <>
    <Part
      d={smooth(FAR_SLEEVE)}
      fill={jacket.base}
      line={jacket.line}
      lineWidth={1.8}
    >
      <Soft>
        <path
          d="M 90 -760 L 130 -760 L 130 -480 L 92 -480 Z"
          fill={jacket.shade}
          opacity={0.85}
        />
      </Soft>
      {/* MA-1 utility pocket on the far sleeve, seen at an angle */}
      <Part
        d="M 96 -704 L 108 -700 L 108 -668 L 96 -672 Z"
        fill={jacket.base}
        line={jacket.line}
        lineWidth={1.2}
      />
      <Line d="M 97 -700 L 107 -697" color="#7a7d86" width={1.4} />
    </Part>
    <Part
      d="M 82 -497 L 106 -497 L 104 -462 L 84 -462 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {ribLines(80, 108, -497, -462)}
    </Part>
    <g transform="translate(94 0) scale(0.8 1) translate(-94 0)">
      <Hand
        cx={94}
        top={-466}
        side={1}
        skin={skin.base}
        shade={skin.shade}
        line={skin.line}
      />
    </g>
  </>
);

const NearArm: React.FC = () => (
  <>
    <Part
      d={smooth(NEAR_SLEEVE)}
      fill={jacket.base}
      line={jacket.line}
      lineWidth={1.8}
    >
      <Soft>
        <path
          d={smooth([
            [-108, -730],
            [-98, -730],
            [-100, -600],
            [-98, -510],
            [-106, -510],
            [-111, -600],
          ])}
          fill={jacket.hi}
          opacity={0.8}
        />
        <path
          d="M -80 -740 L -60 -740 L -60 -480 L -78 -480 Z"
          fill={jacket.shade}
          opacity={0.8}
        />
      </Soft>
      <Line
        d="M -71 -602 C -82 -597 -98 -599 -110 -606"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M -72 -578 C -84 -574 -98 -576 -109 -582"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M -70 -538 C -80 -535 -92 -536 -104 -540"
        color={jacket.shade}
        width={2}
      />
    </Part>
    <Part
      d="M -100 -497 L -68 -497 L -70 -462 L -97 -462 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {ribLines(-102, -66, -497, -462)}
    </Part>
    <g transform="translate(-84 0) scale(0.85 1) translate(84 0)">
      <HandSide
        x={-84}
        top={-466}
        skin={skin.base}
        shade={skin.shade}
        line={skin.line}
      />
    </g>
  </>
);

export const EgorThreeQuarter: React.FC = () => (
  <>
    <Soft>
      <ellipse cx={20} cy={0} rx={130} ry={10} fill="#000000" opacity={0.22} />
    </Soft>
    <SneakerSide
      cx={39}
      k={0.95}
      kx={0.74}
      upper={shoe.shade}
      shade="#a9a59c"
      sole="#e6e3dc"
      line={shoe.line}
    />
    <SneakerSide cx={-39} k={0.95} kx={0.74} {...shoe} />
    <Jeans />
    <FarArm />
    <Torso />
    <NearArm />
    <g transform={`translate(${HEAD_X} ${HEAD_Y}) scale(${HEAD_K})`}>
      <EgorHeadThreeQuarter />
    </g>
  </>
);
