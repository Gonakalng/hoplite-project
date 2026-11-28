import React from "react";
import { Eye, StripeEdge } from "../parts";
import { Line, Part, Pt, smooth, Soft } from "../svg";
import { FadeFill, SneakerSide } from "../viewParts";
import { hair, HEAD_K, HEAD_Y, shoe, skin, suit, tee } from "./palette";

// Turned 40° towards screen right; key points are the front/side views
// projected with x' = x·cos40° + z·sin40°. Face midline at x' ≈ 94 head units.
const HEAD_X = 40 * HEAD_K * Math.sin((40 * Math.PI) / 180);

const HEAD =
  "M 0 -210 C 84 -212 138 -164 143 -84 C 146 -52 144 -30 140 -14 C 137 -2 139 12 141 26 C 143 46 141 72 133 98 C 125 132 113 164 101 186 C 95 198 88 207 78 210 C 50 213 10 199 -30 179 C -60 163 -84 149 -94 137 C -110 120 -118 104 -124 88 C -140 104 -156 112 -168 108 C -182 70 -188 0 -182 -70 C -172 -150 -96 -208 0 -210 Z";

const EAR =
  "M -110 -24 C -124 -38 -154 -36 -164 -10 C -170 12 -166 46 -156 70 C -150 88 -138 100 -124 102 C -114 102 -110 94 -112 84 C -114 72 -110 60 -110 46 C -108 28 -104 -8 -110 -24 Z";

const CROP: Pt[] = [
  [-100, -96],
  [-84, -108],
  [-66, -90],
  [-46, -108],
  [-26, -88],
  [-6, -106],
  [14, -86],
  [34, -104],
  [54, -84],
  [74, -102],
  [92, -82],
  [108, -98],
  [122, -80],
  [134, -96],
  [146, -86],
  [154, -130],
  [132, -194],
  [62, -236],
  [-30, -242],
  [-112, -216],
  [-162, -166],
  [-184, -112],
  [-160, -114],
  [-130, -120],
];

const NEAR_FADE =
  "M -98 -120 C -96 -80 -90 -40 -82 -12 C -100 -30 -130 -36 -164 -24 L -172 110 L -220 110 L -220 -130 Z";
const FAR_SIDEBURN =
  "M 128 -110 L 150 -110 L 150 -20 C 144 -40 138 -70 128 -110 Z";

const BROW_LOW: Pt[] = [
  [-22, -22],
  [-46, -31],
  [-74, -37],
  [-100, -33],
  [-106, -27],
  [-76, -29],
  [-48, -23],
  [-24, -14],
];
const BROW_HIGH: Pt[] = [
  [22, -36],
  [44, -53],
  [72, -59],
  [98, -49],
  [106, -41],
  [96, -45],
  [72, -51],
  [46, -45],
  [24, -28],
];
const NEAR_BROW = BROW_LOW.map(([x, y]): Pt => [38 + (x + 64) * 0.85, y]);
const FAR_BROW = BROW_HIGH.map(([x, y]): Pt => [123 + (x - 64) * 0.42, y + 2]);

const CROP_STRANDS = [
  "M -150 -160 C -120 -180 -90 -200 -60 -230",
  "M -100 -140 C -70 -170 -30 -200 0 -236",
  "M -40 -120 C -10 -160 30 -200 60 -228",
  "M 20 -110 C 50 -150 90 -180 120 -190",
  "M 70 -104 C 96 -130 120 -150 144 -140",
];

const squash = (cx: number, k: number) =>
  `translate(${cx} 0) scale(${k} 1) translate(${-cx} 0)`;

const StepanHeadThreeQuarter: React.FC = () => (
  <g>
    <Part d={HEAD} fill={skin.base} line={skin.line} lineWidth={4}>
      <Soft level="head">
        <path
          d={smooth([
            [112, -150],
            [128, -40],
            [126, 60],
            [112, 150],
            [80, 216],
            [200, 216],
            [200, -150],
          ])}
          fill={skin.shade}
          opacity={0.8}
        />
        <path
          d={smooth([
            [-110, 120],
            [-20, 188],
            [80, 216],
            [80, 240],
            [-110, 240],
          ])}
          fill={skin.deep}
          opacity={0.5}
        />
        <ellipse
          cx={-130}
          cy={20}
          rx={40}
          ry={90}
          fill={skin.shade}
          opacity={0.5}
        />
        <ellipse
          cx={36}
          cy={-2}
          rx={42}
          ry={20}
          fill={skin.shade}
          opacity={0.55}
        />
        <ellipse
          cx={118}
          cy={-4}
          rx={20}
          ry={20}
          fill={skin.shade}
          opacity={0.65}
        />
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
          opacity={0.85}
        />
        <ellipse
          cx={104}
          cy={112}
          rx={18}
          ry={7}
          fill={skin.deep}
          opacity={0.5}
        />
        {/* Fading bruise on the near cheekbone */}
        <ellipse cx={-8} cy={56} rx={20} ry={11} fill="#8f5f7a" opacity={0.3} />
        <ellipse
          cx={86}
          cy={172}
          rx={20}
          ry={8}
          fill={skin.shade}
          opacity={0.75}
        />
        <ellipse cx={0} cy={28} rx={20} ry={10} fill="#ffffff" opacity={0.15} />
        <ellipse
          cx={98}
          cy={62}
          rx={6}
          ry={18}
          fill="#ffffff"
          opacity={0.2}
          transform="rotate(-16 98 62)"
        />
        <ellipse
          cx={76}
          cy={190}
          rx={18}
          ry={8}
          fill="#ffffff"
          opacity={0.16}
        />
        <path
          d="M -200 -260 L 220 -260 L 220 -100 C 100 -84 -100 -84 -200 -100 Z"
          fill={skin.deep}
          opacity={0.4}
        />
      </Soft>
      <FadeFill
        d={NEAR_FADE}
        color={hair.base}
        from={[-120, -120]}
        to={[-140, 70]}
        opacity={0.95}
      />
      <FadeFill
        d={FAR_SIDEBURN}
        color={hair.base}
        from={[140, -110]}
        to={[140, -20]}
        opacity={0.9}
      />
    </Part>

    <Part d={EAR} fill={skin.base} line={skin.line} lineWidth={4}>
      <Soft level="head">
        <ellipse
          cx={-130}
          cy={40}
          rx={12}
          ry={28}
          fill={skin.deep}
          opacity={0.5}
        />
        <ellipse
          cx={-156}
          cy={20}
          rx={8}
          ry={36}
          fill="#ffffff"
          opacity={0.16}
        />
      </Soft>
      <Line
        d="M -118 -14 C -138 -26 -154 -16 -156 6 C -158 30 -150 58 -138 76"
        color={skin.line}
        width={3}
        opacity={0.7}
      />
      <Line
        d="M -126 2 C -138 10 -142 30 -136 50"
        color={skin.line}
        width={2.5}
        opacity={0.5}
      />
    </Part>

    {/* Half-closed, side-eyeing back towards the viewer */}
    <g transform={squash(36, 0.92)}>
      <Eye
        x={36}
        y={6}
        side={-1}
        iris="#4b3526"
        skin={skin.base}
        line={skin.line}
        lid={0.42}
        look={-6}
      />
    </g>
    <g transform={squash(121, 0.5)}>
      <Eye
        x={121}
        y={6}
        side={1}
        iris="#4b3526"
        skin={skin.base}
        line={skin.line}
        lid={0.36}
        look={-6}
      />
    </g>
    <path d={smooth(NEAR_BROW)} fill={hair.base} />
    <path d={smooth(FAR_BROW)} fill={hair.base} />
    {/* Shaved slit in the brow */}
    <Line d="M 36 -40 L 41 -20" color={skin.base} width={5} />

    {/* Nose with a slight bump on the bridge */}
    <Line
      d="M 104 0 C 110 16 116 28 117 38 C 121 56 127 76 123 94 C 120 101 112 105 104 103"
      color={skin.line}
      width={3.2}
      opacity={0.75}
    />
    <Line
      d="M 86 82 C 75 88 77 102 91 105"
      color={skin.line}
      width={3.4}
      opacity={0.8}
    />
    <ellipse
      cx={100}
      cy={102}
      rx={7.5}
      ry={3.4}
      fill={skin.deep}
      opacity={0.85}
      transform="rotate(-8 100 102)"
    />

    {/* Smirk, pulled up on the far side */}
    <Part
      d="M 56 140 C 68 134 80 132 88 134 C 92 135 95 135 98 133 C 104 129 110 127 114 128 C 106 136 70 142 56 140 Z"
      fill={skin.lip}
    />
    <Part
      d="M 62 143 C 74 153 96 150 106 138 C 96 142 76 146 62 143 Z"
      fill="#c98d7b"
    >
      <ellipse cx={86} cy={146} rx={7} ry={2.2} fill="#ffffff" opacity={0.3} />
    </Part>
    <Line d="M 52 140 C 70 143 96 140 116 126" color={skin.deep} width={3.4} />
    <Line
      d="M 117 121 C 120 128 119 134 115 137"
      color={skin.deep}
      width={2.4}
      opacity={0.6}
    />
    <Line d="M -16 48 L 2 58" color="#a2483d" width={2.4} opacity={0.75} />
    <Line d="M -10 58 L 1 63" color="#a2483d" width={2} opacity={0.5} />

    <Part d={smooth(CROP)} fill={hair.base} line="#000000" lineWidth={3}>
      <Soft level="head">
        <ellipse
          cx={-20}
          cy={-206}
          rx={84}
          ry={30}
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

// Near arm: elbow out to the side, forearm angled forward into the pocket.
const NEAR_SLEEVE: Pt[] = [
  [-62, -690],
  [-82, -682],
  [-96, -656],
  [-104, -612],
  [-108, -566],
  [-102, -516],
  [-86, -460],
  [-68, -414],
  [-42, -406],
  [-56, -446],
  [-70, -500],
  [-78, -552],
  [-74, -604],
  [-66, -648],
  [-58, -676],
];
const NEAR_EDGE = NEAR_SLEEVE.slice(0, 8);

// Far arm: mostly hidden behind the torso, only the elbow pokes out.
const FAR_SLEEVE: Pt[] = [
  [60, -690],
  [78, -684],
  [92, -660],
  [100, -620],
  [104, -570],
  [100, -520],
  [90, -470],
  [76, -430],
  [60, -436],
  [70, -480],
  [76, -530],
  [74, -580],
  [66, -630],
  [58, -670],
];
const FAR_EDGE = FAR_SLEEVE.slice(0, 8);

const TORSO =
  "M -40 -688 C -62 -688 -82 -684 -90 -672 C -96 -650 -96 -600 -91 -540 C -88 -500 -84 -470 -80 -444 L 78 -444 C 82 -480 88 -530 90 -580 C 92 -630 90 -664 82 -680 C 72 -688 62 -688 52 -688 Z";

const FAR_LEG =
  "M -20 -424 L 76 -424 C 86 -410 92 -380 90 -340 C 88 -300 84 -260 80 -220 C 76 -170 70 -110 62 -52 L 14 -52 C 12 -100 8 -160 4 -210 C 2 -260 -2 -320 -8 -380 Z";
const NEAR_LEG =
  "M -78 -424 L 34 -424 C 34 -404 26 -390 12 -380 C 8 -320 4 -260 0 -210 C -4 -150 -10 -100 -14 -52 L -62 -52 C -66 -90 -72 -140 -76 -190 C -82 -260 -90 -330 -92 -370 C -93 -396 -88 -414 -78 -424 Z";

/** Two stripes centred on the path (outer seams seen at an angle). */
const DoubleStripe: React.FC<{ d: string; color: string }> = ({ d, color }) => (
  <>
    <path d={d} fill="none" stroke={color} strokeWidth={12} />
    <path d={d} fill="none" stroke={suit.base} strokeWidth={4} />
  </>
);

const ribLines = (from: number, to: number, top: number, bottom: number) =>
  Array.from({ length: Math.floor((to - from) / 7) }, (_, i) => {
    const x = from + 4 + i * 7;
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
    <Part d={FAR_LEG} fill={suit.base} line={suit.line} lineWidth={1.8}>
      <Soft>
        <path
          d={smooth([
            [50, -424],
            [100, -424],
            [90, -300],
            [80, -100],
            [70, -40],
            [44, -40],
            [52, -160],
            [58, -320],
          ])}
          fill={suit.shade}
          opacity={0.85}
        />
        <path
          d="M 8 -380 L 26 -380 L 20 -50 L 6 -50 Z"
          fill={suit.shade}
          opacity={0.6}
        />
      </Soft>
      <DoubleStripe
        d={smooth(
          [
            [82, -420],
            [80, -300],
            [72, -180],
            [60, -56],
          ],
          false,
        )}
        color={suit.stripeShade}
      />
      <Line d="M 62 -84 C 50 -76 30 -78 16 -86" color={suit.line} width={2} />
      <Line d="M 62 -68 C 48 -62 30 -64 16 -70" color={suit.line} width={2} />
    </Part>
    <Part d={NEAR_LEG} fill={suit.base} line={suit.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -56 -410 C -52 -320 -48 -230 -42 -120 L -30 -120 C -36 -230 -40 -320 -44 -410 Z"
          fill={suit.hi}
          opacity={0.8}
        />
        <path
          d={smooth([
            [6, -424],
            [40, -424],
            [10, -300],
            [0, -160],
            [-8, -40],
            [-26, -40],
            [-18, -200],
            [-6, -330],
          ])}
          fill={suit.shade}
          opacity={0.8}
        />
        <path
          d="M -110 -430 L 110 -430 L 110 -400 L -110 -400 Z"
          fill={suit.shade}
          opacity={0.6}
        />
        {/* Hand bulging inside the pocket */}
        <ellipse
          cx={-48}
          cy={-362}
          rx={22}
          ry={28}
          fill={suit.hi}
          opacity={0.55}
        />
      </Soft>
      <DoubleStripe
        d={smooth(
          [
            [-80, -420],
            [-77, -300],
            [-68, -180],
            [-54, -56],
          ],
          false,
        )}
        color={suit.stripe}
      />
      <Line
        d="M -62 -84 C -50 -76 -32 -78 -18 -86"
        color={suit.line}
        width={2}
      />
      <Line
        d="M -62 -68 C -48 -62 -32 -64 -18 -70"
        color={suit.line}
        width={2}
      />
      <Line
        d="M -66 -120 C -54 -112 -40 -114 -27 -122"
        color={suit.hi}
        width={1.5}
        opacity={0.6}
      />
    </Part>
    {(
      [
        [-62, -14],
        [14, 62],
      ] as const
    ).map(([a, b]) => (
      <Part
        key={a}
        d={`M ${a} -56 L ${b} -56 L ${b - 1} -30 L ${a + 2} -30 Z`}
        fill={suit.base}
        line={suit.line}
      >
        {ribLines(a - 2, b, -56, -30)}
      </Part>
    ))}
  </>
);

const Torso: React.FC = () => (
  <>
    <Part
      d="M -38 -688 C -30 -712 44 -714 56 -690 L 50 -682 C 36 -700 -22 -700 -32 -682 Z"
      fill={suit.shade}
      line={suit.line}
    />
    <Part
      d="M -18 -752 L -20 -716 C -24 -702 -42 -692 -60 -686 L 54 -688 C 40 -694 30 -704 28 -718 L 26 -752 Z"
      fill={skin.base}
      line={skin.line}
      lineWidth={1.3}
    >
      <Soft>
        <rect
          x={10}
          y={-760}
          width={60}
          height={90}
          fill={skin.shade}
          opacity={0.85}
        />
        <path
          d={smooth([
            [-20, -734],
            [8, -712],
            [30, -734],
            [30, -700],
            [8, -692],
            [-20, -702],
          ])}
          fill={skin.deep}
          opacity={0.55}
        />
      </Soft>
    </Part>
    <Part d={TORSO} fill={suit.base} line={suit.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -66 -660 C -60 -610 -58 -560 -60 -500 L -46 -500 C -44 -560 -46 -610 -52 -660 Z"
          fill={suit.hi}
          opacity={0.85}
        />
        <path
          d={smooth([
            [44, -700],
            [110, -690],
            [110, -400],
            [40, -400],
            [50, -560],
          ])}
          fill={suit.shade}
          opacity={0.85}
        />
        <rect
          x={-104}
          y={-660}
          width={16}
          height={240}
          fill={suit.shade}
          opacity={0.6}
        />
      </Soft>
      <Line
        d="M -76 -470 C -60 -490 -30 -500 -6 -506"
        color={suit.shade}
        width={2}
      />
      <Line
        d="M 76 -476 C 70 -490 60 -500 50 -504"
        color={suit.line}
        width={2}
      />
    </Part>
    <path d="M 12 -684 L 52 -684 L 37 -612 Z" fill={tee.base} />
    <path d="M 38 -684 L 52 -684 L 38 -618 Z" fill={tee.shade} />
    <Line d="M 18 -684 C 26 -674 40 -674 48 -684" color={tee.shade} width={3} />
    <Line d="M 37 -612 L 33 -444" color={suit.zip} width={2} />
    <rect
      x={34}
      y={-614}
      width={6}
      height={15}
      rx={2}
      fill={suit.zip}
      stroke={suit.line}
      strokeWidth={1}
    />
    <Part
      d="M -3 -684 C 1 -700 10 -708 18 -708 L 27 -650 L 37 -612 L 14 -650 Z"
      fill={suit.base}
      line={suit.line}
    >
      <Soft>
        <ellipse cx={6} cy={-680} rx={8} ry={20} fill={suit.hi} opacity={0.7} />
      </Soft>
    </Part>
    <Part
      d="M 67 -684 C 63 -700 53 -708 46 -708 L 37 -650 L 37 -612 L 50 -650 Z"
      fill={suit.shade}
      line={suit.line}
    />
    <Part
      d="M -80 -444 L 78 -444 L 75 -416 L -77 -416 Z"
      fill={suit.base}
      line={suit.line}
    >
      {ribLines(-82, 78, -444, -416)}
      <Soft>
        <rect
          x={40}
          y={-450}
          width={60}
          height={40}
          fill="#000000"
          opacity={0.4}
        />
      </Soft>
    </Part>
  </>
);

const FarArm: React.FC = () => (
  <Part
    d={smooth(FAR_SLEEVE)}
    fill={suit.base}
    line={suit.line}
    lineWidth={1.8}
  >
    <Soft>
      <path
        d="M 80 -700 L 130 -700 L 130 -400 L 80 -400 Z"
        fill={suit.shade}
        opacity={0.85}
      />
    </Soft>
    <StripeEdge
      d={smooth(FAR_EDGE, false)}
      base={suit.base}
      stripe={suit.stripeShade}
    />
  </Part>
);

const NearArm: React.FC = () => (
  <>
    <Part
      d={smooth(NEAR_SLEEVE)}
      fill={suit.base}
      line={suit.line}
      lineWidth={1.8}
    >
      <Soft>
        <path
          d={smooth([
            [-92, -670],
            [-84, -650],
            [-94, -560],
            [-80, -470],
            [-92, -460],
            [-104, -560],
          ])}
          fill={suit.hi}
          opacity={0.8}
        />
        <path
          d="M -70 -690 L -50 -690 L -40 -400 L -60 -400 Z"
          fill={suit.shade}
          opacity={0.7}
        />
      </Soft>
      <StripeEdge
        d={smooth(NEAR_EDGE, false)}
        base={suit.base}
        stripe={suit.stripe}
      />
      <Line
        d="M -78 -566 C -86 -556 -98 -552 -106 -554"
        color={suit.line}
        width={2}
      />
      <Line
        d="M -74 -540 C -82 -534 -92 -532 -102 -534"
        color={suit.line}
        width={2}
      />
    </Part>
    <Part
      d="M -72 -424 L -46 -414 L -38 -390 L -64 -398 Z"
      fill={suit.base}
      line={suit.line}
    >
      {[-66, -60, -54, -48].map((x) => (
        <Line
          key={x}
          d={`M ${x} -420 L ${x + 8} -394`}
          color="#000000"
          opacity={0.4}
        />
      ))}
    </Part>
    {/* Pocket mouth over the wrist */}
    <Part
      d="M -84 -402 C -66 -398 -48 -394 -30 -387 L -30 -378 C -48 -385 -66 -389 -84 -393 Z"
      fill={suit.base}
      line={suit.line}
    >
      <Soft>
        <rect
          x={-90}
          y={-410}
          width={70}
          height={30}
          fill={suit.hi}
          opacity={0.5}
        />
      </Soft>
    </Part>
  </>
);

export const StepanThreeQuarter: React.FC = () => (
  <>
    <Soft>
      <ellipse cx={20} cy={0} rx={125} ry={10} fill="#000000" opacity={0.22} />
    </Soft>
    <SneakerSide
      cx={38}
      k={0.9}
      kx={0.74}
      upper={shoe.shade}
      shade="#000000"
      sole="#d6d5d0"
      line={shoe.line}
      detail="#3a3a42"
    />
    <SneakerSide cx={-38} k={0.9} kx={0.74} {...shoe} detail="#5a5a63" />
    <Pants />
    <FarArm />
    <Torso />
    <NearArm />
    <g transform={`translate(${HEAD_X} ${HEAD_Y}) scale(${HEAD_K})`}>
      <StepanHeadThreeQuarter />
    </g>
  </>
);
