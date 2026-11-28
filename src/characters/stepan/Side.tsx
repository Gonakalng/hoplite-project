import React from "react";
import { Line, Part, Pt, smooth, Soft } from "../svg";
import { FadeFill, ProfileEye, SneakerSide } from "../viewParts";
import { hair, HEAD_K, HEAD_Y, shoe, skin, suit, tee } from "./palette";

// Profile facing screen right; the ear sits on the plumb line (body x ≈ 0).
const HEAD_X = 40 * HEAD_K;

const HEAD =
  "M 146 -110 C 152 -80 156 -56 153 -38 C 151 -26 145 -16 146 -6 C 152 10 160 26 164 38 C 168 52 176 68 184 82 C 188 90 184 100 174 102 C 166 104 160 104 154 110 C 158 118 162 126 160 132 C 157 136 152 138 150 140 C 156 144 158 152 154 158 C 150 164 144 166 142 170 C 150 182 154 196 146 204 C 136 214 110 214 80 208 C 40 198 10 172 -6 150 C -16 134 -22 112 -26 92 C -60 110 -110 124 -150 112 C -176 70 -190 0 -184 -60 C -178 -140 -110 -205 -20 -210 C 50 -212 120 -180 146 -110 Z";

const EAR =
  "M -14 -24 C -30 -38 -66 -36 -80 -12 C -90 8 -88 38 -78 62 C -70 82 -56 98 -38 102 C -26 104 -18 96 -20 84 C -22 72 -16 62 -14 48 C -12 28 -6 -10 -14 -24 Z";

// Textured crop on top; the faded sides are drawn separately.
const CROP: Pt[] = [
  [156, -96],
  [150, -150],
  [116, -206],
  [44, -240],
  [-40, -240],
  [-112, -216],
  [-160, -168],
  [-182, -112],
  [-160, -116],
  [-120, -124],
  [-60, -130],
  [0, -128],
  [60, -120],
  [96, -110],
  [110, -96],
  [122, -112],
  [134, -94],
  [144, -110],
];

const FADE =
  "M 112 -118 C 104 -90 96 -60 88 -22 C 70 -34 40 -42 0 -46 C -40 -50 -70 -40 -86 -24 C -110 10 -130 60 -150 106 C -176 66 -190 0 -184 -60 C -180 -100 -170 -130 -150 -150 Z";

const BROW: Pt[] = [
  [104, -28],
  [124, -38],
  [146, -40],
  [157, -34],
  [150, -28],
  [128, -30],
  [108, -22],
];

const CROP_STRANDS = [
  "M -150 -150 C -120 -170 -90 -190 -60 -228",
  "M -100 -140 C -70 -170 -40 -200 -10 -234",
  "M -40 -134 C -10 -170 20 -200 50 -232",
  "M 20 -128 C 50 -160 80 -190 110 -204",
  "M 70 -118 C 96 -140 120 -160 140 -150",
  "M -170 -130 C -150 -150 -130 -170 -110 -210",
];

const StepanHeadSide: React.FC = () => (
  <g>
    <Part d={HEAD} fill={skin.base} line={skin.line} lineWidth={4}>
      <Soft level="head">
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
            [40, 182],
            [140, 216],
            [140, 240],
            [-40, 240],
          ])}
          fill={skin.deep}
          opacity={0.55}
        />
        <ellipse
          cx={-130}
          cy={20}
          rx={50}
          ry={90}
          fill={skin.shade}
          opacity={0.5}
        />
        <ellipse
          cx={128}
          cy={-6}
          rx={24}
          ry={15}
          fill={skin.shade}
          opacity={0.65}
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
          cy={172}
          rx={9}
          ry={7}
          fill={skin.shade}
          opacity={0.7}
        />
        {/* Fading bruise on the cheekbone */}
        <ellipse cx={92} cy={54} rx={22} ry={12} fill="#8f5f7a" opacity={0.3} />
        <ellipse
          cx={110}
          cy={30}
          rx={22}
          ry={10}
          fill="#ffffff"
          opacity={0.15}
        />
        <ellipse
          cx={170}
          cy={56}
          rx={6}
          ry={22}
          fill="#ffffff"
          opacity={0.2}
          transform="rotate(-30 170 56)"
        />
        <ellipse
          cx={142}
          cy={192}
          rx={10}
          ry={7}
          fill="#ffffff"
          opacity={0.16}
        />
        <path
          d="M -200 -260 L 220 -260 L 220 -100 C 100 -90 -100 -90 -200 -100 Z"
          fill={skin.deep}
          opacity={0.35}
        />
      </Soft>
      <path
        d="M 152 112 C 158 118 162 126 160 133 C 156 137 150 139 140 140 C 138 137 146 128 152 112 Z"
        fill={skin.lip}
      />
      <path
        d="M 150 141 C 156 145 158 152 154 158 C 150 160 144 157 140 150 C 140 146 144 143 150 141 Z"
        fill="#c98d7b"
      />
    </Part>

    {/* Faded sides: darkest under the crop, thinning out towards the ear */}
    <Part d={HEAD} fill="none">
      <FadeFill
        d={FADE}
        color={hair.base}
        from={[0, -120]}
        to={[-20, 70]}
        opacity={0.95}
      />
    </Part>

    <Part d={EAR} fill={skin.base} line={skin.line} lineWidth={4}>
      <Soft level="head">
        <ellipse
          cx={-38}
          cy={44}
          rx={14}
          ry={26}
          fill={skin.deep}
          opacity={0.5}
        />
        <ellipse
          cx={-64}
          cy={20}
          rx={10}
          ry={40}
          fill="#ffffff"
          opacity={0.16}
        />
      </Soft>
      <Line
        d="M -24 -12 C -46 -26 -70 -16 -74 8 C -78 30 -70 58 -54 76"
        color={skin.line}
        width={3}
        opacity={0.7}
      />
      <Line
        d="M -36 4 C -52 10 -58 30 -50 52"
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
      y={4}
      iris="#4b3526"
      skin={skin.base}
      line={skin.line}
      lid={0.42}
    />
    <path d={smooth(BROW)} fill={hair.base} />
    {/* Shaved slit in the brow */}
    <Line d="M 126 -44 L 132 -24" color={skin.base} width={5} />

    <Line
      d="M 158 82 C 146 84 144 100 156 104"
      color={skin.line}
      width={3.4}
      opacity={0.8}
    />
    <ellipse
      cx={166}
      cy={100}
      rx={8}
      ry={3.4}
      fill={skin.deep}
      opacity={0.85}
      transform="rotate(-10 166 100)"
    />
    <Line
      d="M 154 140 C 146 141 140 142 133 141"
      color={skin.deep}
      width={3.4}
    />
    {/* Small scar on the cheek */}
    <Line d="M 78 46 L 96 58" color="#a2483d" width={2.4} opacity={0.75} />
    <Line d="M 84 56 L 95 62" color="#a2483d" width={2} opacity={0.5} />

    <Part d={smooth(CROP)} fill={hair.base} line="#000000" lineWidth={3}>
      <Soft level="head">
        <ellipse
          cx={-10}
          cy={-214}
          rx={90}
          ry={26}
          fill={hair.hi}
          opacity={0.8}
        />
      </Soft>
      {CROP_STRANDS.map((d) => (
        <Line key={d} d={d} color={hair.hi} width={3} opacity={0.8} />
      ))}
    </Part>
  </g>
);

// ---------- Body ----------

const JACKET =
  "M -28 -708 C -44 -700 -54 -684 -58 -660 C -62 -630 -62 -560 -58 -500 C -56 -476 -54 -458 -52 -444 L 52 -444 C 56 -470 60 -520 60 -560 C 60 -600 57 -625 52 -640 C 46 -654 40 -668 34 -680 L 26 -694 Z";

const PANTS =
  "M -54 -428 L 52 -428 C 56 -400 56 -360 50 -310 C 46 -280 40 -250 36 -228 C 32 -180 30 -120 30 -56 L -30 -56 C -36 -100 -48 -140 -46 -176 C -44 -206 -38 -224 -38 -242 C -42 -280 -52 -310 -58 -346 C -64 -380 -62 -410 -54 -428 Z";

// Upper arm hangs back, forearm angles forward into the trouser pocket.
const SLEEVE: Pt[] = [
  [-6, -702],
  [18, -696],
  [30, -672],
  [30, -632],
  [22, -592],
  [14, -562],
  [22, -524],
  [30, -476],
  [34, -428],
  [6, -420],
  [0, -450],
  [-14, -500],
  [-30, -544],
  [-37, -582],
  [-38, -632],
  [-36, -672],
  [-26, -696],
];

const ARM_STRIPE = smooth(
  [
    [-4, -704],
    [-6, -650],
    [-8, -590],
    [-6, -548],
    [6, -492],
    [22, -420],
  ],
  false,
);
const LEG_STRIPE = smooth(
  [
    [-2, -428],
    [-4, -330],
    [-2, -240],
    [0, -140],
    [0, -56],
  ],
  false,
);

/** Two white stripes centred on the path. */
const DoubleStripe: React.FC<{ d: string; color: string }> = ({ d, color }) => (
  <>
    <path d={d} fill="none" stroke={color} strokeWidth={12} />
    <path d={d} fill="none" stroke={suit.base} strokeWidth={4} />
  </>
);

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
        opacity={0.4}
      />
    );
  });

const Pants: React.FC = () => (
  <>
    <Part d={PANTS} fill={suit.base} line={suit.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -40 -410 C -36 -330 -28 -250 -22 -120 L -12 -120 C -18 -250 -24 -330 -28 -410 Z"
          fill={suit.hi}
          opacity={0.8}
        />
        <path
          d={smooth([
            [30, -430],
            [62, -430],
            [50, -300],
            [40, -100],
            [40, -50],
            [18, -50],
            [22, -160],
            [26, -320],
          ])}
          fill={suit.shade}
          opacity={0.85}
        />
        {/* Hand bulging inside the pocket */}
        <ellipse
          cx={24}
          cy={-358}
          rx={20}
          ry={30}
          fill={suit.hi}
          opacity={0.6}
        />
      </Soft>
      <DoubleStripe d={LEG_STRIPE} color={suit.stripe} />
      <Line
        d="M 36 -236 C 24 -230 14 -234 8 -242"
        color={suit.line}
        width={2}
      />
      <Line
        d="M -38 -232 C -30 -236 -22 -234 -16 -228"
        color={suit.line}
        width={1.6}
      />
      <Line d="M 30 -90 C 14 -82 -12 -84 -30 -92" color={suit.line} width={2} />
      <Line d="M 30 -72 C 12 -66 -12 -66 -30 -74" color={suit.line} width={2} />
      <Line
        d="M 42 -334 C 32 -326 18 -324 6 -330"
        color={suit.line}
        width={1.8}
      />
    </Part>
    <Part
      d="M -30 -58 L 30 -58 L 28 -30 L -27 -30 Z"
      fill={suit.base}
      line={suit.line}
    >
      {ribs(-32, 30, -58, -30, 6)}
    </Part>
  </>
);

const Torso: React.FC = () => (
  <>
    <Part
      d="M 40 -736 C 38 -718 34 -704 32 -686 L -30 -700 C -24 -716 -20 -736 -18 -756 Z"
      fill={skin.base}
      line={skin.line}
      lineWidth={1.3}
    >
      <Soft>
        <path
          d="M 50 -730 L -30 -730 L -30 -706 C 0 -706 30 -712 50 -722 Z"
          fill={skin.deep}
          opacity={0.6}
        />
        <rect
          x={-40}
          y={-760}
          width={22}
          height={90}
          fill={skin.shade}
          opacity={0.7}
        />
      </Soft>
      <Line
        d="M 36 -722 C 39 -716 39 -710 36 -704"
        color={skin.line}
        opacity={0.5}
      />
    </Part>
    <Part
      d="M 22 -698 C 38 -690 50 -670 55 -648 C 58 -634 57 -620 54 -608 L 30 -608 Z"
      fill={tee.base}
    >
      <Soft>
        <rect x={48} y={-700} width={20} height={100} fill={tee.shade} />
      </Soft>
    </Part>
    <Part d={JACKET} fill={suit.base} line={suit.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -46 -680 C -52 -640 -52 -560 -46 -500 L -32 -500 C -38 -560 -38 -640 -34 -680 Z"
          fill={suit.hi}
          opacity={0.85}
        />
        <path
          d={smooth([
            [36, -700],
            [70, -680],
            [70, -440],
            [40, -440],
            [46, -580],
          ])}
          fill={suit.shade}
          opacity={0.85}
        />
      </Soft>
      <Line
        d="M -56 -470 C -40 -462 -20 -464 -4 -472"
        color={suit.shade}
        width={2}
      />
    </Part>
    <Line
      d="M 52 -640 C 57 -625 60 -600 60 -560 C 60 -520 56 -470 52 -446"
      color={suit.zip}
      width={2}
    />
    <Part
      d="M -54 -446 L 52 -446 L 50 -416 L -52 -416 Z"
      fill={suit.base}
      line={suit.line}
    >
      {ribs(-56, 52, -446, -416)}
      <Soft>
        <rect
          x={20}
          y={-450}
          width={50}
          height={40}
          fill="#000000"
          opacity={0.4}
        />
      </Soft>
    </Part>
    {/* Stand-up collar */}
    <Part
      d="M -34 -722 C -12 -714 12 -704 32 -697 L 30 -684 C 12 -690 -12 -699 -36 -707 Z"
      fill={suit.base}
      line={suit.line}
    >
      <Soft>
        <rect
          x={-40}
          y={-730}
          width={30}
          height={40}
          fill={suit.hi}
          opacity={0.7}
        />
      </Soft>
    </Part>
  </>
);

const Arm: React.FC = () => (
  <>
    <Part d={smooth(SLEEVE)} fill={suit.base} line={suit.line} lineWidth={1.8}>
      <Soft>
        <path
          d={smooth([
            [-30, -680],
            [-22, -680],
            [-26, -600],
            [-20, -540],
            [-30, -540],
            [-36, -600],
          ])}
          fill={suit.hi}
          opacity={0.8}
        />
        <path
          d={smooth([
            [22, -706],
            [60, -700],
            [60, -400],
            [32, -400],
            [24, -560],
          ])}
          fill={suit.shade}
          opacity={0.85}
        />
      </Soft>
      <DoubleStripe d={ARM_STRIPE} color={suit.stripe} />
      <Line
        d="M 16 -572 C 6 -566 -6 -566 -18 -574"
        color={suit.line}
        width={2}
      />
      <Line
        d="M 18 -548 C 8 -540 -2 -540 -12 -548"
        color={suit.line}
        width={2}
      />
    </Part>
    {/* Cuff disappearing into the pocket */}
    <Part
      d="M 5 -426 L 33 -433 L 38 -402 L 10 -396 Z"
      fill={suit.base}
      line={suit.line}
    >
      {Array.from({ length: 5 }, (_, i) => (
        <Line
          key={i}
          d={`M ${9 + i * 6} ${-427 - i * 1.4} L ${14 + i * 6} ${-397 - i * 1.4}`}
          color="#000000"
          opacity={0.4}
        />
      ))}
    </Part>
    {/* Pocket mouth over the wrist */}
    <Part
      d="M -2 -406 C 14 -402 30 -399 46 -393 L 46 -384 C 30 -390 14 -393 -2 -397 Z"
      fill={suit.base}
      line={suit.line}
    >
      <Soft>
        <rect
          x={-10}
          y={-412}
          width={60}
          height={30}
          fill={suit.hi}
          opacity={0.5}
        />
      </Soft>
    </Part>
  </>
);

export const StepanSide: React.FC = () => (
  <>
    <Soft>
      <ellipse cx={30} cy={0} rx={110} ry={10} fill="#000000" opacity={0.22} />
    </Soft>
    <SneakerSide
      cx={10}
      k={0.9}
      upper={shoe.shade}
      shade="#000000"
      sole="#d6d5d0"
      line={shoe.line}
      detail="#3a3a42"
    />
    <SneakerSide cx={-2} k={0.9} {...shoe} detail="#5a5a63" />
    <Pants />
    <Torso />
    <Arm />
    <g transform={`translate(${HEAD_X} ${HEAD_Y}) scale(${HEAD_K})`}>
      <StepanHeadSide />
    </g>
  </>
);
