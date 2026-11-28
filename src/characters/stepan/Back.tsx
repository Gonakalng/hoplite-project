import React from "react";
import { StripeEdge } from "../parts";
import { Line, mirror, Part, Pt, smooth, Soft } from "../svg";
import { FadeFill, SneakerBack } from "../viewParts";
import { hair, HEAD_K, HEAD_Y, shoe, skin, suit } from "./palette";

// Seen from behind: screen left is Stepan's left.
// The skull narrows past the jaw angles into the neck.
const SKULL =
  "M 0 -212 C 92 -212 150 -150 152 -62 C 154 -10 150 40 142 80 C 136 104 126 118 110 128 C 96 136 80 142 72 152 L -72 152 C -80 142 -96 136 -110 128 C -126 118 -136 104 -142 80 C -150 40 -154 -10 -152 -62 C -150 -150 -92 -212 0 -212 Z";

const CROP: Pt[] = [
  [-158, -96],
  [-162, -130],
  [-132, -194],
  [-60, -236],
  [20, -240],
  [96, -218],
  [146, -164],
  [160, -100],
  [140, -110],
  [110, -100],
  [80, -114],
  [50, -102],
  [20, -116],
  [-10, -102],
  [-40, -116],
  [-70, -102],
  [-100, -114],
  [-130, -100],
];

const EAR: Pt[] = [
  [134, -18],
  [152, -32],
  [172, -28],
  [180, 0],
  [176, 36],
  [164, 70],
  [148, 90],
  [136, 92],
];

const CROP_STRANDS = [
  "M -120 -180 C -110 -150 -104 -130 -100 -110",
  "M -60 -220 C -50 -180 -44 -150 -40 -116",
  "M 0 -230 C 6 -190 10 -150 14 -114",
  "M 60 -222 C 64 -180 70 -150 74 -112",
  "M 116 -190 C 120 -160 124 -130 126 -104",
  "M -30 -228 C -20 -190 -14 -150 -10 -104",
  "M 30 -232 C 36 -190 40 -150 44 -106",
];

const Ear: React.FC<{ side: 1 | -1 }> = ({ side }) => (
  <Part
    d={smooth(side > 0 ? EAR : mirror(EAR))}
    fill={skin.base}
    line={skin.line}
    lineWidth={4}
  >
    <Soft level="head">
      <ellipse
        cx={side * 140}
        cy={30}
        rx={16}
        ry={60}
        fill={skin.deep}
        opacity={0.55}
      />
      {side > 0 ? (
        <rect
          x={150}
          y={-40}
          width={60}
          height={150}
          fill={skin.shade}
          opacity={0.7}
        />
      ) : null}
    </Soft>
    {/* Back of the helix */}
    <Line
      d={`M ${side * 150} -20 C ${side * 166} -16 ${side * 172} 10 ${side * 168} 34 C ${side * 164} 54 ${side * 156} 70 ${side * 146} 80`}
      color={skin.line}
      width={2.5}
      opacity={0.45}
    />
  </Part>
);

const StepanHeadBack: React.FC = () => (
  <g>
    <Ear side={-1} />
    <Ear side={1} />
    <Part d={SKULL} fill={skin.base} line={skin.line} lineWidth={4}>
      <Soft level="head">
        <rect
          x={80}
          y={-220}
          width={120}
          height={400}
          fill={skin.shade}
          opacity={0.6}
        />
        <path
          d="M -120 110 C -60 150 60 150 120 110 L 120 200 L -120 200 Z"
          fill={skin.shade}
          opacity={0.6}
        />
      </Soft>
      {/* Fade: dark under the crop, thinning out towards the nape */}
      <FadeFill
        d="M -200 -140 L 200 -140 L 200 160 L -200 160 Z"
        color={hair.base}
        from={[0, -110]}
        to={[0, 90]}
        opacity={0.95}
      />
      <Line
        d="M -40 128 C -20 136 20 136 40 128"
        color={skin.line}
        width={2.5}
        opacity={0.35}
      />
    </Part>
    <Part d={smooth(CROP)} fill={hair.base} line="#000000" lineWidth={3}>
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
      {CROP_STRANDS.map((d) => (
        <Line key={d} d={d} color={hair.hi} width={3} opacity={0.8} />
      ))}
    </Part>
  </g>
);

// ---------- Body ----------

// Back of the sleeve: the forearm turns forward and disappears behind the hip.
const SLEEVE: Pt[] = [
  [100, -684],
  [122, -676],
  [134, -646],
  [140, -600],
  [141, -556],
  [134, -506],
  [122, -458],
  [100, -446],
  [104, -506],
  [112, -556],
  [108, -606],
  [98, -646],
  [94, -672],
];
const SLEEVE_EDGE: Pt[] = SLEEVE.slice(0, 7);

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
          opacity={0.75}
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
          d={smooth([
            [-12, -400],
            [12, -400],
            [6, -320],
            [0, -300],
            [-6, -320],
          ])}
          fill={suit.shade}
          opacity={0.8}
        />
      </Soft>
      {[-1, 1].map((s) => (
        <Line
          key={s}
          d={`M ${s * 88} -338 C ${s * 66} -326 ${s * 36} -326 ${s * 12} -336`}
          color={suit.line}
          width={1.8}
          opacity={0.8}
        />
      ))}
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
      <Line d="M 0 -424 L 0 -392" color={suit.line} width={1.6} />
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
            d="M -80 -238 C -66 -232 -50 -232 -36 -240"
            color={suit.line}
            width={2}
          />
          <Line
            d="M -78 -220 C -66 -216 -52 -216 -40 -222"
            color={suit.line}
            width={1.6}
            opacity={0.7}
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
      d="M -22 -760 L -23 -716 C -25 -704 -34 -694 -46 -688 L 46 -688 C 34 -694 25 -704 23 -716 L 22 -760 Z"
      fill={skin.base}
      line={skin.line}
      lineWidth={1.3}
    >
      <Soft>
        <rect
          x={6}
          y={-770}
          width={70}
          height={90}
          fill={skin.shade}
          opacity={0.8}
        />
      </Soft>
      <Line
        d="M 0 -740 C 1 -728 1 -716 0 -704"
        color={skin.shade}
        width={2}
        opacity={0.6}
      />
    </Part>
    <Part d={smooth(TORSO)} fill={suit.base} line={suit.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -86 -660 C -80 -610 -78 -560 -80 -500 L -64 -500 C -62 -560 -64 -610 -70 -660 Z"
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
        <path
          d="M -4 -620 L 4 -620 L 4 -460 L -4 -460 Z"
          fill={suit.shade}
          opacity={0.25}
        />
      </Soft>
      {/* Yoke seam and folds where the arms pull the back */}
      <Line
        d="M -112 -640 C -60 -628 60 -628 112 -640"
        color={suit.line}
        width={1.6}
        opacity={0.7}
      />
      <Line
        d="M -96 -520 C -70 -540 -40 -548 -16 -550"
        color={suit.shade}
        width={2}
      />
      <Line
        d="M 96 -520 C 70 -540 40 -548 16 -550"
        color={suit.line}
        width={2}
      />
      <Line
        d="M -90 -470 C -70 -480 -50 -484 -30 -486"
        color={suit.shade}
        width={1.6}
        opacity={0.7}
      />
    </Part>
    {/* Stand-up collar */}
    <Part
      d="M -46 -686 C -38 -712 38 -712 46 -686 L 44 -678 C 30 -698 -30 -698 -44 -678 Z"
      fill={suit.base}
      line={suit.line}
    >
      <Soft>
        <rect
          x={10}
          y={-720}
          width={50}
          height={50}
          fill="#000000"
          opacity={0.5}
        />
        <ellipse
          cx={-26}
          cy={-700}
          rx={14}
          ry={6}
          fill={suit.hi}
          opacity={0.7}
        />
      </Soft>
    </Part>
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
            [150, -420],
            [100, -420],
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
            [-110, -480],
            [-120, -470],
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
);

export const StepanBack: React.FC = () => (
  <>
    <Soft>
      <ellipse cx={0} cy={0} rx={128} ry={10} fill="#000000" opacity={0.22} />
    </Soft>
    {([-48, 48] as const).map((cx) => (
      <SneakerBack key={cx} cx={cx} {...shoe} detail="#5a5a63" />
    ))}
    <Pants />
    <g transform="scale(0.88 1)">
      <Torso />
      <Arm side={-1} />
      <Arm side={1} />
    </g>
    <g transform={`translate(0 ${HEAD_Y}) scale(${HEAD_K})`}>
      <StepanHeadBack />
    </g>
  </>
);
