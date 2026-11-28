import React from "react";
import { Eye, Sneaker, StripeEdge } from "./parts";
import { Crop, Figure, Line, mirror, Part, Pt, smooth, Soft } from "./svg";

export const STEPAN_HEIGHT_CM = 170;

// Body units: floor at y = 0, crown at -850; the head is 1/6.6 of his height.
const HEAD_K = 850 / 6.6 / 407;
const HEAD_Y = -850 + 205 * HEAD_K;

const skin = {
  base: "#e8b994",
  shade: "#c99270",
  deep: "#a66b4e",
  line: "#93603f",
  lip: "#bd7a66",
};
const hair = { base: "#18171c", hi: "#44434f" };
const suit = {
  base: "#212128",
  hi: "#454552",
  shade: "#0f0f13",
  stripe: "#ececef",
  stripeShade: "#b5b5bb",
  line: "#09090b",
  zip: "#9a9aa3",
};
const tee = { base: "#f1efea", shade: "#cfcac1" };
const shoe = {
  upper: "#1d1d22",
  shade: "#08080a",
  sole: "#f1f0ec",
  line: "#000000",
};

// ---------- Head ----------

const FACE =
  "M 0 -205 C 86 -205 142 -150 142 -62 C 144 -8 144 38 138 84 C 130 132 104 170 64 196 C 42 208 -42 208 -64 196 C -104 170 -130 132 -138 84 C -144 38 -144 -8 -142 -62 C -142 -150 -86 -205 0 -205 Z";

const EAR: Pt[] = [
  [132, -14],
  [150, -30],
  [170, -26],
  [179, 0],
  [175, 36],
  [162, 70],
  [144, 92],
  [131, 96],
];

// Short textured crop with a ragged fringe.
const HAIR_TOP: Pt[] = [
  [-152, -56],
  [-160, -120],
  [-130, -190],
  [-60, -232],
  [20, -238],
  [96, -214],
  [146, -160],
  [158, -90],
  [154, -50],
  [140, -78],
  [126, -96],
  [112, -82],
  [96, -104],
  [76, -88],
  [56, -106],
  [34, -90],
  [12, -108],
  [-10, -92],
  [-32, -110],
  [-54, -94],
  [-76, -108],
  [-98, -92],
  [-118, -106],
  [-136, -84],
];
const FADE: Pt[] = [
  [-150, -104],
  [-157, -60],
  [-155, -20],
  [-149, 6],
  [-141, -4],
  [-141, -50],
  [-137, -98],
];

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

const HAIR_STRANDS = [
  "M -90 -200 C -60 -180 -40 -150 -30 -116",
  "M -20 -226 C 0 -200 10 -160 6 -118",
  "M 50 -220 C 70 -190 80 -150 70 -112",
  "M 110 -190 C 124 -160 130 -130 122 -100",
  "M -130 -170 C -110 -150 -100 -126 -96 -104",
  "M 20 -230 C 40 -200 44 -160 36 -110",
  "M -56 -220 C -30 -196 -16 -160 -12 -112",
];

const Ear: React.FC<{ side: 1 | -1 }> = ({ side }) => (
  <Part
    d={smooth(side > 0 ? EAR : mirror(EAR))}
    fill={skin.base}
    line={skin.line}
    lineWidth={4}
  >
    <Soft level="head">
      {side > 0 ? (
        <rect
          x={144}
          y={-40}
          width={60}
          height={150}
          fill={skin.shade}
          opacity={0.8}
        />
      ) : null}
      <ellipse
        cx={side * 160}
        cy={30}
        rx={12}
        ry={34}
        fill={skin.deep}
        opacity={0.35}
      />
    </Soft>
    <Line
      d={`M ${side * 144} -6 C ${side * 160} -12 ${side * 166} 8 ${side * 162} 30 C ${side * 158} 50 ${side * 150} 64 ${side * 142} 70`}
      color={skin.line}
      width={3}
      opacity={0.6}
    />
  </Part>
);

const StepanHead: React.FC = () => (
  <g>
    <Ear side={-1} />
    <Ear side={1} />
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
            [16, -220],
            [76, -150],
            [96, -40],
            [92, 80],
            [66, 170],
            [0, 214],
            [230, 214],
            [230, -220],
          ])}
          fill={skin.shade}
          opacity={0.8}
        />
        <path
          d="M -200 -240 L 200 -240 L 200 -100 C 80 -80 -80 -80 -200 -100 Z"
          fill={skin.deep}
          opacity={0.4}
        />
        <ellipse
          cx={-58}
          cy={-2}
          rx={46}
          ry={22}
          fill={skin.shade}
          opacity={0.55}
        />
        <ellipse
          cx={58}
          cy={-2}
          rx={46}
          ry={22}
          fill={skin.shade}
          opacity={0.6}
        />
        <path
          d="M 10 -4 C 18 24 14 44 22 62 C 26 72 32 80 32 88 C 20 96 10 96 2 92 C 6 60 6 26 4 -4 Z"
          fill={skin.shade}
          opacity={0.85}
        />
        <ellipse
          cx={0}
          cy={114}
          rx={26}
          ry={8}
          fill={skin.deep}
          opacity={0.5}
        />
        {/* Fading bruise on the cheekbone */}
        <ellipse
          cx={-86}
          cy={56}
          rx={22}
          ry={12}
          fill="#8f5f7a"
          opacity={0.3}
        />
        <ellipse
          cx={0}
          cy={172}
          rx={24}
          ry={8}
          fill={skin.shade}
          opacity={0.75}
        />
        <path
          d="M -150 120 C -110 170 -60 196 0 200 L 0 230 L -160 230 Z"
          fill={skin.shade}
          opacity={0.4}
        />
        <ellipse
          cx={-14}
          cy={188}
          rx={20}
          ry={8}
          fill="#ffffff"
          opacity={0.16}
        />
        <ellipse
          cx={-72}
          cy={28}
          rx={18}
          ry={10}
          fill="#ffffff"
          opacity={0.15}
        />
        <ellipse cx={-4} cy={80} rx={8} ry={16} fill="#ffffff" opacity={0.18} />
      </Soft>
    </Part>

    {/* Half-closed, side-eyeing */}
    <Eye
      x={-58}
      y={6}
      side={-1}
      iris="#4b3526"
      skin={skin.base}
      line={skin.line}
      lid={0.42}
      look={-6}
    />
    <Eye
      x={58}
      y={6}
      side={1}
      iris="#4b3526"
      skin={skin.base}
      line={skin.line}
      lid={0.36}
      look={-6}
    />
    <path d={smooth(BROW_LOW)} fill={hair.base} />
    <path d={smooth(BROW_HIGH)} fill={hair.base} />
    {/* Shaved slit in the brow */}
    <Line d="M -64 -40 L -58 -20" color={skin.base} width={5} />

    {/* Nose with a slight bump on the bridge */}
    <Line
      d="M -26 82 C -38 88 -36 102 -22 105"
      color={skin.line}
      width={3.4}
      opacity={0.8}
    />
    <Line
      d="M 26 82 C 38 88 36 102 22 105"
      color={skin.line}
      width={3.4}
      opacity={0.8}
    />
    <ellipse
      cx={-12}
      cy={102}
      rx={7.5}
      ry={3.4}
      fill={skin.deep}
      opacity={0.8}
      transform="rotate(-12 -12 102)"
    />
    <ellipse
      cx={12}
      cy={102}
      rx={7.5}
      ry={3.4}
      fill={skin.deep}
      opacity={0.8}
      transform="rotate(12 12 102)"
    />

    {/* Smirk, pulled up on one side */}
    <Part
      d="M -32 140 C -20 135 -10 133 -3 135 C 0 136 2 136 5 134 C 14 130 24 128 32 130 C 18 138 -18 142 -32 140 Z"
      fill={skin.lip}
    />
    <Part
      d="M -24 143 C -12 153 10 150 22 139 C 10 143 -10 146 -24 143 Z"
      fill="#c98d7b"
    >
      <ellipse cx={0} cy={146} rx={8} ry={2.2} fill="#ffffff" opacity={0.3} />
    </Part>
    <Line d="M -34 140 C -14 143 12 140 34 128" color={skin.deep} width={3.4} />
    <Line
      d="M 37 123 C 42 130 41 137 36 141"
      color={skin.deep}
      width={2.4}
      opacity={0.6}
    />
    <Line d="M -98 50 L -80 60" color="#a2483d" width={2.4} opacity={0.75} />
    <Line d="M -93 60 L -82 65" color="#a2483d" width={2} opacity={0.5} />

    <Part d={smooth(FADE)} fill={hair.base} />
    <Part d={smooth(mirror(FADE))} fill={hair.base} />
    <Part d={smooth(HAIR_TOP)} fill={hair.base} line="#000000" lineWidth={3}>
      <Soft level="head">
        <ellipse
          cx={-50}
          cy={-196}
          rx={74}
          ry={30}
          fill={hair.hi}
          opacity={0.8}
        />
      </Soft>
      {HAIR_STRANDS.map((d) => (
        <Line key={d} d={d} color={hair.hi} width={3} opacity={0.8} />
      ))}
    </Part>
  </g>
);

// ---------- Body ----------

// Upper arm, elbow out, forearm angled into the trouser pocket.
const SLEEVE: Pt[] = [
  [100, -684],
  [122, -676],
  [134, -646],
  [140, -600],
  [141, -556],
  [132, -500],
  [116, -436],
  [98, -384],
  [72, -394],
  [88, -446],
  [104, -506],
  [112, -556],
  [108, -606],
  [98, -646],
  [94, -672],
];
const SLEEVE_EDGE: Pt[] = SLEEVE.slice(0, 8);

const TORSO: Pt[] = [
  [-46, -686],
  [-88, -682],
  [-112, -670],
  [-118, -640],
  [-114, -580],
  [-106, -520],
  [-102, -470],
  [-102, -440],
  [102, -440],
  [102, -470],
  [106, -520],
  [114, -580],
  [118, -640],
  [112, -670],
  [88, -682],
  [46, -686],
];

const PANTS =
  "M -100 -424 L 100 -424 C 100 -360 96 -290 90 -220 C 84 -150 76 -90 68 -52 L 30 -52 C 26 -110 22 -170 18 -230 C 14 -300 6 -360 0 -392 C -6 -360 -14 -300 -18 -230 C -22 -170 -26 -110 -30 -52 L -68 -52 C -76 -90 -84 -150 -90 -220 C -96 -290 -100 -360 -100 -424 Z";
const LEG_EDGE: Pt[] = [
  [-100, -420],
  [-98, -340],
  [-92, -250],
  [-85, -160],
  [-75, -90],
  [-68, -54],
];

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
    <Part d={PANTS} fill={suit.base} line={suit.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -72 -410 C -68 -320 -64 -230 -56 -120 L -44 -120 C -50 -230 -54 -320 -58 -410 Z"
          fill={suit.hi}
          opacity={0.8}
        />
        <path
          d={smooth([
            [-30, -424],
            [-4, -400],
            [-14, -250],
            [-24, -110],
            [-28, -40],
            [-44, -40],
            [-40, -200],
            [-34, -330],
          ])}
          fill={suit.shade}
          opacity={0.8}
        />
        <path
          d={smooth([
            [66, -424],
            [110, -424],
            [100, -250],
            [84, -90],
            [74, -40],
            [54, -40],
            [64, -160],
            [70, -320],
          ])}
          fill={suit.shade}
          opacity={0.9}
        />
        <path
          d="M -110 -430 L 110 -430 L 110 -400 L -110 -400 Z"
          fill={suit.shade}
          opacity={0.6}
        />
      </Soft>
      <StripeEdge
        d={smooth(LEG_EDGE, false)}
        base={suit.base}
        stripe={suit.stripe}
      />
      <StripeEdge
        d={smooth(mirror(LEG_EDGE), false)}
        base={suit.base}
        stripe={suit.stripeShade}
      />
      {[-1, 1].map((s) => (
        <g key={s} transform={`scale(${s} 1)`}>
          <Line
            d="M -72 -84 C -60 -76 -42 -78 -30 -86"
            color={suit.line}
            width={2}
          />
          <Line
            d="M -70 -68 C -56 -62 -42 -64 -31 -70"
            color={suit.line}
            width={2}
          />
          <Line
            d="M -66 -120 C -54 -112 -40 -114 -27 -122"
            color={suit.hi}
            width={1.5}
            opacity={0.6}
          />
        </g>
      ))}
    </Part>
    {[-1, 1].map((s) => (
      <Part
        key={s}
        d={`M ${s * 68} -56 L ${s * 30} -56 L ${s * 31} -30 L ${s * 65} -30 Z`}
        fill={suit.base}
        line={suit.line}
      >
        {ribLines(s > 0 ? 28 : -70, s > 0 ? 70 : -28, -56, -30)}
      </Part>
    ))}
  </>
);

const Torso: React.FC = () => (
  <>
    <Part
      d="M -40 -690 C -30 -712 30 -712 40 -690 L 30 -684 C 20 -700 -20 -700 -30 -684 Z"
      fill={suit.shade}
      line={suit.line}
    />
    {/* Neck widening into the trapezius */}
    <Part
      d="M -22 -748 L -23 -716 C -25 -700 -44 -690 -64 -684 L 64 -684 C 44 -690 25 -700 23 -716 L 22 -748 Z"
      fill={skin.base}
      line={skin.line}
      lineWidth={1.3}
    >
      <Soft>
        <rect
          x={6}
          y={-760}
          width={70}
          height={90}
          fill={skin.shade}
          opacity={0.8}
        />
        <path
          d={smooth([
            [-26, -734],
            [0, -712],
            [26, -734],
            [26, -700],
            [0, -692],
            [-26, -702],
          ])}
          fill={skin.deep}
          opacity={0.6}
        />
      </Soft>
    </Part>
    <Part d={smooth(TORSO)} fill={suit.base} line={suit.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -82 -660 C -76 -610 -74 -560 -76 -500 L -62 -500 C -60 -560 -62 -610 -68 -660 Z"
          fill={suit.hi}
          opacity={0.85}
        />
        <path
          d={smooth([
            [54, -700],
            [130, -690],
            [130, -400],
            [60, -400],
            [72, -560],
          ])}
          fill={suit.shade}
          opacity={0.9}
        />
        <rect
          x={-124}
          y={-660}
          width={16}
          height={240}
          fill={suit.shade}
          opacity={0.7}
        />
      </Soft>
      <Line
        d="M -90 -470 C -80 -490 -60 -500 -40 -506"
        color={suit.shade}
        width={2}
      />
      <Line
        d="M 90 -470 C 80 -490 60 -500 40 -506"
        color={suit.line}
        width={2}
      />
    </Part>
    <path d="M -26 -684 L 26 -684 L 0 -612 Z" fill={tee.base} />
    <path d="M 6 -684 L 26 -684 L 3 -620 Z" fill={tee.shade} />
    <Line
      d="M -18 -684 C -10 -672 10 -672 18 -684"
      color={tee.shade}
      width={3}
    />
    <Line d="M 0 -612 L 0 -444" color={suit.zip} width={2} />
    <rect
      x={-3}
      y={-614}
      width={6}
      height={15}
      rx={2}
      fill={suit.zip}
      stroke={suit.line}
      strokeWidth={1}
    />
    <Part
      d="M -46 -684 C -40 -700 -28 -708 -18 -708 L -6 -650 L 0 -612 L -24 -650 Z"
      fill={suit.base}
      line={suit.line}
    >
      <Soft>
        <ellipse
          cx={-30}
          cy={-680}
          rx={8}
          ry={20}
          fill={suit.hi}
          opacity={0.7}
        />
      </Soft>
    </Part>
    <Part
      d="M 46 -684 C 40 -700 28 -708 18 -708 L 6 -650 L 0 -612 L 24 -650 Z"
      fill={suit.shade}
      line={suit.line}
    />
    <Part
      d="M -104 -444 L 104 -444 L 100 -416 L -100 -416 Z"
      fill={suit.base}
      line={suit.line}
    >
      {ribLines(-104, 104, -444, -416)}
      <Soft>
        <rect
          x={50}
          y={-450}
          width={80}
          height={40}
          fill="#000000"
          opacity={0.4}
        />
      </Soft>
    </Part>
  </>
);

const Arm: React.FC<{ side: 1 | -1 }> = ({ side: s }) => (
  <>
    <Part
      d={smooth(s > 0 ? SLEEVE : mirror(SLEEVE))}
      fill={suit.base}
      line={suit.line}
      lineWidth={1.8}
    >
      <Soft>
        {s > 0 ? (
          <path
            d={smooth([
              [120, -700],
              [160, -700],
              [150, -380],
              [100, -380],
              [128, -520],
            ])}
            fill={suit.shade}
            opacity={0.9}
          />
        ) : (
          <path
            d={smooth([
              [-120, -670],
              [-110, -650],
              [-120, -560],
              [-106, -470],
              [-118, -460],
              [-132, -560],
            ])}
            fill={suit.hi}
            opacity={0.8}
          />
        )}
      </Soft>
      <StripeEdge
        d={smooth(s > 0 ? SLEEVE_EDGE : mirror(SLEEVE_EDGE), false)}
        base={suit.base}
        stripe={s > 0 ? suit.stripeShade : suit.stripe}
      />
      <Line
        d={`M ${s * 112} -566 C ${s * 120} -556 ${s * 132} -552 ${s * 140} -554`}
        color={suit.line}
        width={2}
      />
      <Line
        d={`M ${s * 108} -540 C ${s * 116} -534 ${s * 126} -532 ${s * 136} -534`}
        color={suit.line}
        width={2}
      />
    </Part>
    <Part
      d={`M ${s * 103.7} -410.9 L ${s * 98} -384 L ${s * 72} -394 L ${s * 79.7} -420.9 Z`}
      fill={suit.base}
      line={suit.line}
    >
      <Line
        d={`M ${s * 96} -414 L ${s * 89} -389`}
        color="#000000"
        opacity={0.4}
      />
      <Line
        d={`M ${s * 88} -417 L ${s * 81} -392`}
        color="#000000"
        opacity={0.4}
      />
    </Part>
    {/* Pocket edge over the wrist: the hand is inside */}
    <Part
      d={`M ${s * 58} -398 L ${s * 101} -380 L ${s * 102} -368 L ${s * 58} -386 Z`}
      fill={suit.base}
      line={suit.line}
    >
      <Soft>
        <rect
          x={s > 0 ? 60 : -110}
          y={-410}
          width={50}
          height={60}
          fill="#000000"
          opacity={s > 0 ? 0.5 : 0.15}
        />
      </Soft>
    </Part>
  </>
);

export const Stepan: React.FC<{ scale?: number; crop?: Crop }> = ({
  scale,
  crop,
}) => (
  <Figure heightCm={STEPAN_HEIGHT_CM} scale={scale} crop={crop}>
    <Soft>
      <ellipse cx={0} cy={0} rx={128} ry={10} fill="#000000" opacity={0.22} />
    </Soft>
    <Sneaker cx={-48} {...shoe} />
    <Sneaker cx={48} {...shoe} />
    <Pants />
    <g transform="scale(0.88 1)">
      <Torso />
      <Arm side={-1} />
      <Arm side={1} />
    </g>
    <g transform={`translate(0 ${HEAD_Y}) scale(${HEAD_K})`}>
      <StepanHead />
    </g>
  </Figure>
);
