import React from "react";
import { capGeometry } from "../cap";
import { Line, Part, Pt, smooth, Soft } from "../svg";
import { HandSide, ProfileEye, SneakerSide } from "../viewParts";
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

// Profile facing screen right. Head units have the cap centred on x = 0; the
// ear sits on the plumb line through shoulder, hip and ankle (body x ≈ 0).
const HEAD_X = 40 * HEAD_K;

const CAP = capGeometry({
  radius: 158,
  height: 150,
  turnDeg: 90 + 40,
  elevationDeg: 8,
  baseY: -100,
  brimLength: 140,
});

const FACE =
  "M -60 -200 C 40 -215 120 -180 144 -110 C 152 -80 156 -56 153 -38 C 151 -26 145 -16 146 -6 C 150 18 170 56 184 82 C 188 90 184 100 174 102 C 166 104 160 104 154 110 C 158 118 162 126 160 132 C 157 136 152 138 150 140 C 156 144 158 152 154 158 C 150 164 144 166 142 170 C 148 180 152 192 144 202 C 134 212 110 212 80 206 C 40 196 10 170 -6 148 C -16 132 -22 110 -26 90 L -150 80 C -190 0 -180 -150 -60 -200 Z";

const EAR =
  "M -14 -22 C -30 -34 -62 -32 -76 -12 C -86 6 -84 36 -74 60 C -66 80 -54 98 -38 102 C -26 104 -18 96 -20 84 C -22 72 -16 62 -14 48 C -12 28 -6 -8 -14 -22 Z";

const HAIR_BACK: Pt[] = [
  [-150, -140],
  [-184, -40],
  [-188, 40],
  [-178, 100],
  [-162, 138],
  [-142, 122],
  [-122, 142],
  [-98, 122],
  [-72, 112],
  [-40, 60],
  [-20, -60],
  [40, -140],
];

// Covers the temple and the top of the ear, longer behind the ear.
const SIDE_HAIR: Pt[] = [
  [100, -104],
  [92, -64],
  [80, -24],
  [68, 12],
  [58, 44],
  [46, 22],
  [28, 16],
  [4, 22],
  [-30, 20],
  [-66, 28],
  [-92, 46],
  [-102, 84],
  [-108, 128],
  [-122, 108],
  [-136, 134],
  [-150, 112],
  [-166, 126],
  [-176, 80],
  [-186, 18],
  [-182, -52],
  [-166, -110],
  [-120, -140],
  [0, -130],
];

const FRINGE: Pt[] = [
  [92, -106],
  [156, -104],
  [161, -86],
  [157, -66],
  [151, -48],
  [145, -66],
  [137, -54],
  [131, -74],
  [119, -62],
  [111, -84],
  [96, -82],
];

const BROW: Pt[] = [
  [104, -38],
  [124, -48],
  [146, -50],
  [156, -44],
  [150, -38],
  [128, -40],
  [108, -32],
];

const STRANDS = [
  "M -150 -110 C -170 -60 -176 20 -164 110",
  "M -128 -110 C -150 -50 -150 30 -136 120",
  "M -100 -110 C -118 -40 -114 40 -104 110",
  "M -40 -110 C -60 -60 -76 -10 -84 40",
  "M 20 -110 C 0 -60 -10 -20 -20 16",
  "M 70 -104 C 60 -60 50 -20 46 18",
];

const EgorHeadSide: React.FC = () => (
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
        <ellipse
          cx={30}
          cy={110}
          rx={70}
          ry={60}
          fill={skin.shade}
          opacity={0.55}
        />
        <path
          d={smooth([
            [-40, 120],
            [40, 180],
            [140, 214],
            [140, 240],
            [-40, 240],
          ])}
          fill={skin.deep}
          opacity={0.55}
        />
        <ellipse
          cx={70}
          cy={-10}
          rx={26}
          ry={70}
          fill={skin.shade}
          opacity={0.6}
        />
        <ellipse
          cx={128}
          cy={-8}
          rx={24}
          ry={15}
          fill={skin.shade}
          opacity={0.6}
        />
        <ellipse
          cx={164}
          cy={106}
          rx={14}
          ry={6}
          fill={skin.deep}
          opacity={0.6}
        />
        <ellipse
          cx={146}
          cy={170}
          rx={9}
          ry={7}
          fill={skin.shade}
          opacity={0.7}
        />
        <ellipse
          cx={100}
          cy={64}
          rx={30}
          ry={16}
          fill={skin.blush}
          opacity={0.45}
        />
        <ellipse
          cx={108}
          cy={34}
          rx={22}
          ry={10}
          fill="#ffffff"
          opacity={0.16}
        />
        <ellipse
          cx={168}
          cy={52}
          rx={6}
          ry={22}
          fill="#ffffff"
          opacity={0.22}
          transform="rotate(-30 168 52)"
        />
        <ellipse
          cx={140}
          cy={190}
          rx={10}
          ry={7}
          fill="#ffffff"
          opacity={0.18}
        />
      </Soft>
      {/* Lips */}
      <path
        d="M 152 112 C 158 118 162 126 160 133 C 156 137 150 139 140 139 C 138 136 146 128 152 112 Z"
        fill={skin.lip}
      />
      <path
        d="M 150 140 C 156 144 158 152 154 158 C 150 160 144 158 140 150 C 140 146 144 142 150 140 Z"
        fill="#d8988a"
      />
      <Line
        d="M 156 108 C 146 112 140 128 142 140"
        color={skin.shade}
        width={3}
        opacity={0.5}
      />
    </Part>

    <Part d={EAR} fill={skin.base} line={skin.line} lineWidth={4}>
      <Soft level="head">
        <ellipse
          cx={-36}
          cy={44}
          rx={14}
          ry={26}
          fill={skin.deep}
          opacity={0.5}
        />
        <ellipse
          cx={-60}
          cy={20}
          rx={10}
          ry={40}
          fill="#ffffff"
          opacity={0.18}
        />
      </Soft>
      <Line
        d="M -24 -10 C -44 -22 -66 -14 -70 8 C -74 30 -66 58 -52 74"
        color={skin.line}
        width={3}
        opacity={0.7}
      />
      <Line
        d="M -34 4 C -50 10 -56 30 -48 52"
        color={skin.line}
        width={2.5}
        opacity={0.5}
      />
      <Line
        d="M -16 30 C -22 36 -22 46 -16 52"
        color={skin.line}
        width={2.5}
        opacity={0.6}
      />
    </Part>

    <ProfileEye
      x={141}
      y={2}
      iris="#5b7d96"
      skin={skin.base}
      line={skin.line}
    />
    <path d={smooth(BROW)} fill={hair.shade} />

    {/* Nose wing, nostril, mouth corner, freckles */}
    <Line
      d="M 158 82 C 146 84 144 100 156 104"
      color={skin.line}
      width={3.2}
      opacity={0.8}
    />
    <ellipse
      cx={166}
      cy={100}
      rx={8}
      ry={3.4}
      fill={skin.deep}
      opacity={0.8}
      transform="rotate(-10 166 100)"
    />
    <Line
      d="M 154 139 C 146 141 139 140 132 135"
      color={skin.deep}
      width={3.4}
    />
    {[
      [132, 50],
      [140, 58],
      [124, 60],
      [148, 48],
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

    <Part d={smooth(SIDE_HAIR)} fill={hair.base} line={hair.line} lineWidth={3}>
      <Soft level="head">
        <path
          d="M -40 -140 L 120 -140 L 120 60 L -40 60 Z"
          fill={hair.shade}
          opacity={0.45}
        />
        <path
          d="M -200 40 L 0 40 L 0 160 L -200 160 Z"
          fill={hair.shade}
          opacity={0.6}
        />
        <ellipse
          cx={-140}
          cy={-40}
          rx={26}
          ry={70}
          fill={hair.hi}
          opacity={0.7}
        />
      </Soft>
      {STRANDS.map((d) => (
        <Line key={d} d={d} color={hair.line} width={2} opacity={0.5} />
      ))}
      <Line
        d="M -168 -60 C -176 -10 -174 40 -164 90"
        color={hair.hi}
        width={4}
        opacity={0.8}
      />
    </Part>
    <Part d={smooth(FRINGE)} fill={hair.base} line={hair.line} lineWidth={3}>
      <Soft level="head">
        <path
          d="M 80 -120 L 180 -120 L 180 -84 L 80 -84 Z"
          fill={hair.line}
          opacity={0.6}
        />
      </Soft>
      <Line
        d="M 140 -90 C 144 -78 146 -68 148 -58"
        color={hair.hi}
        width={3}
        opacity={0.8}
      />
      <Line
        d="M 120 -90 C 124 -80 128 -72 132 -66"
        color={hair.line}
        width={2}
        opacity={0.55}
      />
    </Part>

    <Snapback geo={CAP} brimHi={{ cx: 190, cy: -116, rx: 50 }} shadeX={90} />
  </g>
);

// ---------- Body ----------

const JEANS =
  "M -52 -470 L 50 -470 C 52 -440 52 -410 48 -380 C 44 -330 38 -290 34 -250 C 30 -190 28 -120 30 -36 L -30 -36 C -36 -80 -48 -130 -46 -180 C -44 -215 -36 -235 -36 -255 C -40 -300 -50 -340 -56 -380 C -62 -410 -62 -440 -52 -470 Z";

const JACKET =
  "M -30 -772 C -46 -766 -58 -748 -63 -722 C -68 -690 -68 -630 -63 -580 C -60 -550 -57 -525 -54 -503 L 50 -503 C 54 -530 59 -565 60 -605 C 61 -650 58 -700 48 -728 C 43 -740 38 -748 33 -753 Z";

const SLEEVE: Pt[] = [
  [-8, -768],
  [16, -764],
  [32, -746],
  [38, -716],
  [38, -676],
  [34, -636],
  [34, -604],
  [40, -568],
  [44, -530],
  [42, -497],
  [8, -497],
  [0, -528],
  [-12, -566],
  [-26, -604],
  [-36, -640],
  [-42, -690],
  [-40, -736],
  [-28, -760],
];

const ribs = (
  from: number,
  to: number,
  top: number,
  bottom: number,
  step = 7,
) =>
  Array.from({ length: Math.floor((to - from) / step) }, (_, i) => {
    const x = from + 4 + i * step;
    return (
      <Line
        key={x}
        d={`M ${x} ${top} L ${x} ${bottom}`}
        color="#000000"
        opacity={0.35}
      />
    );
  });

const Legs: React.FC = () => (
  <Part d={JEANS} fill={jeans.base} line={jeans.line} lineWidth={1.8}>
    <Soft>
      <path
        d={smooth([
          [30, -470],
          [60, -470],
          [50, -300],
          [40, -100],
          [40, -30],
          [18, -30],
          [22, -160],
          [28, -320],
        ])}
        fill={jeans.shade}
        opacity={0.75}
      />
      <path
        d="M -36 -440 C -34 -360 -26 -280 -20 -120 L -8 -120 C -14 -280 -20 -360 -22 -440 Z"
        fill={jeans.hi}
        opacity={0.55}
      />
      <path
        d="M -70 -480 L 70 -480 L 70 -452 L -70 -452 Z"
        fill={jeans.shade}
        opacity={0.6}
      />
    </Soft>
    <Line
      d="M -56 -372 C -46 -362 -34 -360 -22 -364"
      color={jeans.shade}
      width={2}
    />
    <Line
      d="M -52 -350 C -44 -344 -36 -343 -28 -346"
      color={jeans.shade}
      width={1.6}
      opacity={0.7}
    />
    <Line d="M -54 -452 L 50 -452" color={jeans.line} width={1.5} />
    {[-42, 6, 40].map((x) => (
      <path
        key={x}
        d={`M ${x - 3} -472 L ${x + 3} -472 L ${x + 3} -446 L ${x - 3} -446 Z`}
        fill={jeans.base}
        stroke={jeans.line}
        strokeWidth={1.2}
      />
    ))}
    {/* Front pocket opening and the edge of the back pocket */}
    <Line
      d="M 46 -452 C 34 -436 28 -418 30 -398"
      color={jeans.line}
      width={1.6}
    />
    <Line
      d="M 44 -450 C 32 -434 26 -416 28 -396"
      color={jeans.thread}
      dash="3 2"
      opacity={0.7}
    />
    <Line
      d="M -50 -440 C -50 -420 -52 -400 -54 -380"
      color={jeans.line}
      width={1.6}
    />
    <Line
      d="M -2 -452 C -2 -360 -4 -220 -2 -40"
      color={jeans.thread}
      dash="3 2"
      opacity={0.6}
    />
    <Line
      d="M 1 -452 C 1 -360 -1 -220 1 -40"
      color={jeans.line}
      opacity={0.5}
    />
    {/* Knee and hem creases */}
    <Line
      d="M 32 -262 C 20 -258 10 -262 4 -270"
      color={jeans.shade}
      width={2}
    />
    <Line
      d="M 31 -242 C 22 -240 14 -244 8 -250"
      color={jeans.shade}
      width={1.6}
      opacity={0.7}
    />
    <Line
      d="M -36 -248 C -28 -252 -20 -250 -14 -244"
      color={jeans.shade}
      width={1.6}
      opacity={0.7}
    />
    <Line d="M 28 -74 C 14 -66 -10 -66 -30 -76" color={jeans.shade} width={2} />
    <Line d="M 28 -56 C 12 -50 -12 -50 -30 -58" color={jeans.shade} width={2} />
  </Part>
);

const Torso: React.FC = () => (
  <>
    {/* Neck */}
    <Part
      d="M 40 -806 C 38 -786 34 -770 32 -748 L -30 -762 C -24 -782 -20 -804 -18 -826 Z"
      fill={skin.base}
      line={skin.line}
      lineWidth={1.3}
    >
      <Soft>
        <path
          d="M 50 -800 L -30 -800 L -30 -770 C 0 -770 30 -780 50 -790 Z"
          fill={skin.deep}
          opacity={0.6}
        />
        <rect
          x={-40}
          y={-830}
          width={22}
          height={90}
          fill={skin.shade}
          opacity={0.7}
        />
      </Soft>
      <Line
        d="M 36 -786 C 39 -780 39 -774 36 -768"
        color={skin.line}
        opacity={0.5}
      />
      <Line
        d="M 18 -800 C 10 -786 4 -772 2 -756"
        color={skin.shade}
        width={2}
        opacity={0.5}
      />
    </Part>

    {/* Tee showing at the open front */}
    <Part
      d="M 26 -756 C 48 -738 61 -712 64 -680 C 66 -640 62 -580 57 -540 C 54 -510 52 -488 50 -468 L 20 -468 L 14 -756 Z"
      fill={tee.base}
      line={tee.line}
    >
      <Soft>
        <rect
          x={62}
          y={-760}
          width={20}
          height={300}
          fill={tee.shade}
          opacity={0.6}
        />
      </Soft>
    </Part>

    <Part d={JACKET} fill={jacket.base} line={jacket.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -50 -740 C -56 -700 -56 -620 -50 -560 L -36 -560 C -42 -620 -42 -700 -38 -740 Z"
          fill={jacket.hi}
          opacity={0.75}
        />
        <path
          d={smooth([
            [36, -760],
            [70, -740],
            [70, -500],
            [40, -500],
            [46, -640],
          ])}
          fill={jacket.shade}
          opacity={0.8}
        />
        <path
          d="M -80 -540 L 70 -540 L 70 -500 L -80 -500 Z"
          fill={jacket.shade}
          opacity={0.5}
        />
      </Soft>
      {/* Blousing folds above the hem rib */}
      <Line
        d="M -56 -526 C -40 -520 -20 -522 -4 -530"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M 6 -528 C 20 -520 36 -520 52 -530"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M -60 -560 C -50 -556 -40 -556 -30 -562"
        color={jacket.shade}
        width={1.6}
        opacity={0.7}
      />
    </Part>
    <Line
      d="M 31 -751 C 36 -746 41 -738 46 -727 C 56 -700 59 -650 58 -605 C 57 -565 52 -530 48 -503"
      color={jacket.lining}
      width={3}
    />
    <Line
      d="M 29 -751 C 34 -746 39 -738 44 -727 C 54 -700 57 -650 56 -605 C 55 -565 50 -530 46 -503"
      color="#6b6f79"
      width={1.6}
      dash="2 1.5"
    />
    <Part
      d="M -54 -505 L 51 -505 C 50 -492 49 -480 48 -468 L -51 -468 C -52 -480 -53 -492 -54 -505 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {ribs(-56, 52, -505, -468)}
      <Soft>
        <rect
          x={20}
          y={-510}
          width={50}
          height={50}
          fill="#000000"
          opacity={0.4}
        />
      </Soft>
    </Part>
    <Part
      d="M -36 -782 C -14 -772 14 -762 36 -754 L 34 -743 C 12 -751 -14 -760 -38 -769 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {Array.from({ length: 11 }, (_, i) => {
        const t = i / 10;
        const x = -36 + 72 * t;
        const y = -782 + 28 * t;
        return (
          <Line
            key={i}
            d={`M ${x} ${y} L ${x - 1} ${y + 12}`}
            color="#000000"
            opacity={0.35}
          />
        );
      })}
    </Part>
  </>
);

const Arm: React.FC = () => (
  <>
    <Part
      d={smooth(SLEEVE)}
      fill={jacket.base}
      line={jacket.line}
      lineWidth={1.8}
    >
      <Soft>
        <path
          d={smooth([
            [-30, -740],
            [-20, -740],
            [-22, -650],
            [-8, -560],
            [-18, -560],
            [-34, -650],
          ])}
          fill={jacket.hi}
          opacity={0.8}
        />
        <path
          d={smooth([
            [22, -770],
            [60, -760],
            [60, -480],
            [32, -480],
            [26, -600],
          ])}
          fill={jacket.shade}
          opacity={0.85}
        />
      </Soft>
      {/* Elbow folds */}
      <Line
        d="M 34 -612 C 20 -606 4 -606 -10 -614"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M 35 -592 C 22 -586 8 -588 -6 -596"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M 40 -552 C 28 -546 16 -548 6 -556"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M -6 -760 C -2 -730 -2 -700 -6 -676"
        color={jacket.shade}
        width={1.6}
        opacity={0.8}
      />
    </Part>
    <Part
      d="M 7 -499 L 43 -499 L 41 -462 L 10 -462 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {ribs(6, 44, -499, -462, 6)}
    </Part>
    <HandSide
      x={25}
      top={-466}
      skin={skin.base}
      shade={skin.shade}
      line={skin.line}
    />
  </>
);

export const EgorSide: React.FC = () => (
  <>
    <Soft>
      <ellipse cx={30} cy={0} rx={115} ry={10} fill="#000000" opacity={0.22} />
    </Soft>
    <SneakerSide
      cx={12}
      k={0.95}
      upper={shoe.shade}
      shade="#a9a59c"
      sole="#dedbd4"
      line={shoe.line}
    />
    <SneakerSide cx={-2} k={0.95} {...shoe} />
    <Legs />
    <Torso />
    <Arm />
    <g transform={`translate(${HEAD_X} ${HEAD_Y}) scale(${HEAD_K})`}>
      <EgorHeadSide />
    </g>
  </>
);
