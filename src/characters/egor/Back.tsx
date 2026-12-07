import React from "react";
import { capGeometry } from "../cap";
import { Line, mirror, Part, Pt, smooth, Soft } from "../svg";
import { HandBack, SneakerBack } from "../viewParts";
import { hair, HEAD_K, HEAD_Y, jacket, jeans, shoe, skin } from "./palette";
import { Snapback } from "./Snapback";

// Seen from behind: screen left is Egor's left. The visor points to his left.
const CAP = capGeometry({
  radius: 158,
  height: 150,
  turnDeg: 180 + 40,
  elevationDeg: 8,
  baseY: -100,
  brimLength: 140,
});

// Clumped tips along a rounded hem: longest at the nape, shorter at the ears.
const TIPS = Array.from({ length: 11 }, (_, i) => {
  const t = (i - 5) / 5;
  const x = t * 140 + (i % 2 ? 4 : -4);
  return { x, y: 150 - t * t * 34 + (i % 3 === 1 ? 8 : 0) };
});

const HAIR: Pt[] = [
  [150, -130],
  [166, -50],
  [172, 20],
  [166, 80],
  [156, 110],
  ...TIPS.slice()
    .reverse()
    .flatMap(({ x, y }, i): Pt[] =>
      i === 0
        ? [[x, y]]
        : [
            [x + 14, y - 22],
            [x, y],
          ],
    ),
  [-156, 110],
  [-166, 80],
  [-172, 20],
  [-166, -50],
  [-150, -130],
  [0, -200],
];

const STRANDS = TIPS.map(
  ({ x, y }) =>
    `M ${x * 0.7} -110 C ${x * 0.95} -40 ${x * 1.05} ${y - 70} ${x} ${y - 4}`,
);

const EgorHeadBack: React.FC = () => (
  <g>
    <Part d={smooth(HAIR)} fill={hair.base} line={hair.line} lineWidth={4}>
      <Soft level="head">
        <path
          d="M 40 -140 L 220 -140 L 220 170 L 40 170 Z"
          fill={hair.shade}
          opacity={0.85}
        />
        <path
          d="M -220 70 L 220 70 L 220 170 L -220 170 Z"
          fill={hair.shade}
          opacity={0.7}
        />
        <path
          d="M -220 -140 L 220 -140 L 220 -70 L -220 -70 Z"
          fill={hair.line}
          opacity={0.55}
        />
        <ellipse
          cx={-100}
          cy={-10}
          rx={34}
          ry={70}
          fill={hair.hi}
          opacity={0.7}
        />
      </Soft>
      {STRANDS.map((d) => (
        <Line key={d} d={d} color={hair.line} width={2} opacity={0.5} />
      ))}
      <Line
        d="M -118 -60 C -126 -10 -126 40 -118 96"
        color={hair.hi}
        width={4}
        opacity={0.8}
      />
      <Line
        d="M -80 -50 C -86 0 -86 40 -80 90"
        color={hair.hi}
        width={3}
        opacity={0.6}
      />
    </Part>
    <Snapback geo={CAP} brimHi={{ cx: -150, cy: -118, rx: 60 }} shadeX={70} />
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

const JACKET =
  "M -46 -756 C -60 -757 -96 -754 -112 -744 C -122 -724 -124 -690 -121 -650 C -118 -600 -112 -540 -108 -500 L 108 -500 C 112 -540 118 -600 121 -650 C 124 -690 122 -724 112 -744 C 96 -754 60 -757 46 -756 Z";

const JEANS =
  "M -98 -470 L 98 -470 C 98 -420 96 -340 92 -260 C 88 -180 82 -100 76 -36 L 26 -36 C 22 -120 16 -220 12 -300 C 9 -360 4 -420 0 -440 C -4 -420 -9 -360 -12 -300 C -16 -220 -22 -120 -26 -36 L -76 -36 C -82 -100 -88 -180 -92 -260 C -96 -340 -98 -420 -98 -470 Z";

const POCKET: Pt[] = [
  [-86, -424],
  [-26, -418],
  [-28, -368],
  [-55, -354],
  [-82, -368],
];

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

const pocketPath = (pts: Pt[]) =>
  `M ${pts.map(([x, y]) => `${x} ${y}`).join(" L ")} Z`;

const Jeans: React.FC = () => (
  <Part d={JEANS} fill={jeans.base} line={jeans.line} lineWidth={1.8}>
    <Soft>
      <path
        d="M -70 -440 C -66 -350 -64 -250 -56 -120 L -44 -120 C -50 -250 -52 -350 -56 -440 Z"
        fill={jeans.hi}
        opacity={0.55}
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
          [-14, -420],
          [14, -420],
          [6, -300],
          [0, -280],
          [-6, -300],
        ])}
        fill={jeans.shade}
        opacity={0.8}
      />
      <path
        d="M -110 -480 L 110 -480 L 110 -452 L -110 -452 Z"
        fill={jeans.shade}
        opacity={0.55}
      />
      <path
        d="M -96 -360 C -70 -340 -30 -340 -8 -350 L -8 -330 C -30 -320 -70 -322 -96 -340 Z"
        fill={jeans.shade}
        opacity={0.5}
      />
      <path
        d="M 96 -360 C 70 -340 30 -340 8 -350 L 8 -330 C 30 -320 70 -322 96 -340 Z"
        fill={jeans.shade}
        opacity={0.5}
      />
    </Soft>
    <Line d="M -98 -452 L 98 -452" color={jeans.line} width={1.5} />
    {/* Yoke */}
    <Line
      d="M -97 -438 C -60 -434 -22 -428 0 -416"
      color={jeans.line}
      width={1.5}
    />
    <Line
      d="M 97 -438 C 60 -434 22 -428 0 -416"
      color={jeans.line}
      width={1.5}
    />
    <Line
      d="M -97 -434 C -60 -430 -22 -424 0 -412"
      color={jeans.thread}
      dash="3 2"
      opacity={0.6}
    />
    <Line
      d="M 97 -434 C 60 -430 22 -424 0 -412"
      color={jeans.thread}
      dash="3 2"
      opacity={0.5}
    />
    <Line d="M 0 -452 L 0 -416" color={jeans.line} width={1.5} />
    <Line d="M 3 -452 L 3 -418" color={jeans.thread} dash="3 2" opacity={0.5} />
    {[-1, 1].map((s) => (
      <g key={s} transform={`scale(${s} 1)`}>
        <Part
          d={pocketPath(POCKET)}
          fill={jeans.base}
          line={jeans.line}
          lineWidth={1.5}
        >
          <Soft>
            <path
              d="M -90 -428 L -20 -428 L -20 -410 L -90 -416 Z"
              fill={jeans.shade}
              opacity={s > 0 ? 0.5 : 0.7}
            />
            {s > 0 ? null : (
              <rect
                x={-100}
                y={-430}
                width={90}
                height={90}
                fill={jeans.shade}
                opacity={0.5}
              />
            )}
          </Soft>
          <Line
            d="M -82 -416 L -30 -411 L -32 -371 L -55 -360 L -78 -371 Z"
            color={jeans.thread}
            dash="3 2"
            opacity={0.65}
          />
          <Line
            d="M -76 -400 C -66 -386 -58 -386 -55 -396 C -52 -386 -42 -386 -32 -398"
            color={jeans.thread}
            dash="3 2"
            opacity={0.65}
          />
        </Part>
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
        {/* Behind the knee */}
        <Line
          d="M -78 -262 C -66 -256 -50 -256 -36 -264"
          color={jeans.shade}
          width={2}
        />
        <Line
          d="M -76 -244 C -64 -240 -52 -240 -40 -246"
          color={jeans.shade}
          width={1.6}
          opacity={0.7}
        />
        <Line
          d="M -94 -468 C -91 -360 -85 -200 -73 -40"
          color={jeans.thread}
          opacity={s > 0 ? 0.4 : 0.55}
          dash="3 2"
        />
      </g>
    ))}
    {[-70, 0, 70].map((x) => (
      <path
        key={x}
        d={`M ${x - 4} -472 L ${x + 4} -472 L ${x + 4} -446 L ${x - 4} -446 Z`}
        fill={jeans.base}
        stroke={jeans.line}
        strokeWidth={1.2}
      />
    ))}
    {/* Leather patch on his right hip */}
    <Part
      d="M 34 -468 L 64 -468 L 63 -454 L 35 -454 Z"
      fill="#b98a5a"
      line="#7d5631"
      lineWidth={1.2}
    >
      <Line d="M 38 -461 L 60 -461" color="#7d5631" opacity={0.6} />
    </Part>
  </Part>
);

const Torso: React.FC = () => (
  <>
    <Part
      d="M -21 -830 L -22 -782 C -23 -772 -30 -764 -40 -758 L 40 -758 C 30 -764 23 -772 22 -782 L 21 -830 Z"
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
          d="M -40 -830 L 40 -830 L 40 -808 L -40 -808 Z"
          fill={skin.deep}
          opacity={0.6}
        />
      </Soft>
      <Line
        d="M 0 -806 C 1 -796 1 -786 0 -776"
        color={skin.shade}
        width={2}
        opacity={0.6}
      />
    </Part>
    <Part d={JACKET} fill={jacket.base} line={jacket.line} lineWidth={1.8}>
      <Soft>
        <path
          d="M -96 -730 C -88 -680 -84 -620 -86 -560 L -66 -560 C -64 -620 -66 -680 -74 -730 Z"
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
        <path
          d={smooth([
            [56, -770],
            [130, -750],
            [130, -480],
            [56, -480],
            [70, -640],
          ])}
          fill={jacket.shade}
          opacity={0.8}
        />
        <path
          d="M -6 -740 L 6 -740 L 6 -500 L -6 -500 Z"
          fill={jacket.shade}
          opacity={0.45}
        />
      </Soft>
      {/* Armhole seams and blousing folds above the hem rib */}
      <Line
        d="M -100 -744 C -96 -710 -96 -680 -100 -650"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M 100 -744 C 96 -710 96 -680 100 -650"
        color={jacket.line}
        width={2}
      />
      <Line
        d="M -100 -528 C -70 -520 -40 -522 -14 -532"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M 14 -532 C 40 -522 70 -520 100 -528"
        color={jacket.line}
        width={2}
      />
      <Line
        d="M -60 -552 C -46 -546 -30 -548 -18 -556"
        color={jacket.shade}
        width={1.6}
        opacity={0.7}
      />
      <Line
        d="M 30 -566 C 44 -560 58 -562 70 -570"
        color={jacket.line}
        width={1.6}
        opacity={0.7}
      />
      <Line
        d="M -60 -700 C -40 -690 -24 -680 -10 -660"
        color={jacket.shade}
        width={1.6}
        opacity={0.5}
      />
    </Part>
    {/* Knit collar */}
    <Part
      d="M -48 -754 C -40 -770 -20 -777 0 -777 C 20 -777 40 -770 48 -754 L 48 -745 C 36 -757 18 -764 0 -764 C -18 -764 -36 -757 -48 -745 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {Array.from({ length: 15 }, (_, i) => {
        const x = -42 + i * 6;
        return (
          <Line
            key={x}
            d={`M ${x} -780 L ${x} -740`}
            color="#000000"
            opacity={0.35}
          />
        );
      })}
      <Soft>
        <rect
          x={20}
          y={-790}
          width={40}
          height={60}
          fill="#000000"
          opacity={0.4}
        />
      </Soft>
    </Part>
    <Part
      d="M -109 -503 L 109 -503 L 105 -468 L -105 -468 Z"
      fill={jacket.rib}
      line={jacket.line}
    >
      {ribLines(-110, 110, -503, -468)}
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
          opacity={0.7}
        />
      </Soft>
      <Line
        d="M -99 -610 C -110 -604 -124 -606 -135 -612"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M -100 -590 C -112 -585 -124 -587 -135 -592"
        color={jacket.shade}
        width={2}
      />
      <Line
        d="M -103 -546 C -113 -543 -124 -544 -133 -548"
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
        d="M 99 -610 C 110 -604 124 -606 135 -612"
        color={jacket.line}
        width={2}
      />
      <Line
        d="M 100 -590 C 112 -585 124 -587 135 -592"
        color={jacket.line}
        width={2}
      />
      <Line
        d="M 103 -546 C 113 -543 124 -544 133 -548"
        color={jacket.line}
        width={2}
      />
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
    {([-1, 1] as const).map((s) => (
      <HandBack
        key={s}
        cx={s * 117}
        top={-466}
        side={s}
        skin={skin.base}
        shade={skin.shade}
        line={skin.line}
      />
    ))}
  </>
);

export const EgorBack: React.FC = () => (
  <>
    <Soft>
      <ellipse cx={0} cy={0} rx={130} ry={10} fill="#000000" opacity={0.22} />
    </Soft>
    <SneakerBack cx={-51} {...shoe} />
    <SneakerBack cx={51} {...shoe} />
    <Jeans />
    <g transform="scale(0.94 1)">
      <Torso />
      <Arms />
    </g>
    <g transform={`translate(0 ${HEAD_Y}) scale(${HEAD_K})`}>
      <EgorHeadBack />
    </g>
  </>
);
