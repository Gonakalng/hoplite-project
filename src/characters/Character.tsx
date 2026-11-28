import React from "react";

export const OUTLINE = "#1d1a26";
export const STROKE = 7;
export const PX_PER_CM = 5;

const SHOE = 36;
const NECK = 18;
const HEAD = 190;
// Space above the top of the head for hair and headwear.
const HEADROOM = 110;
const WIDTH = 420;
const PAD = 6;

export type CharacterLook = {
  heightCm: number;
  shoulderWidth: number;
  skin: string;
  top: string;
  topShade: string;
  pants: string;
  shoes: string;
};

/**
 * Shared cartoon body. The head is drawn in its own coordinate system with
 * (0, 0) at the centre of the face, so `hairBack` and `children` (face, hair,
 * headwear) are authored the same way for every character.
 */
export const Character: React.FC<{
  look: CharacterLook;
  scale?: number;
  /** Degrees, clockwise. */
  headTilt?: number;
  /** Drawn behind the head. */
  hairBack?: React.ReactNode;
  /** Drawn over the head. */
  children: React.ReactNode;
}> = ({ look, scale = 1, headTilt = 0, hairBack, children }) => {
  // y = 0 is the floor, negative is up.
  const height = look.heightCm * PX_PER_CM;
  const rest = height - SHOE - NECK - HEAD;
  const torso = rest * 0.44;
  const legs = rest - torso;
  const hipY = -(SHOE + legs);
  const shoulderY = hipY - torso;
  const headY = shoulderY - NECK - HEAD / 2;
  const half = look.shoulderWidth / 2;
  const hemY = hipY + 28;
  const armLength = torso * 0.9;
  const boxHeight = height + HEADROOM + PAD;

  const arm = (side: 1 | -1) => (
    <g
      transform={`translate(${side * (half + 4)} ${shoulderY + 16}) rotate(${-side * 6})`}
    >
      <circle cx={0} cy={armLength + 14} r={25} fill={look.skin} />
      <rect
        x={-26}
        y={0}
        width={52}
        height={armLength}
        rx={26}
        fill={look.top}
      />
      <rect
        x={-26}
        y={armLength - 20}
        width={52}
        height={20}
        rx={9}
        fill={look.topShade}
      />
    </g>
  );

  return (
    <svg
      width={WIDTH * scale}
      height={boxHeight * scale}
      viewBox={`${-WIDTH / 2} ${-(height + HEADROOM)} ${WIDTH} ${boxHeight}`}
      style={{ overflow: "visible", display: "block" }}
    >
      <g
        stroke={OUTLINE}
        strokeWidth={STROKE}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {/* Legs */}
        <rect x={-66} y={hipY} width={62} height={legs} fill={look.pants} />
        <rect x={4} y={hipY} width={62} height={legs} fill={look.pants} />

        {/* Shoes */}
        {[-1, 1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`}>
            <rect
              x={2}
              y={-SHOE}
              width={96}
              height={SHOE}
              rx={16}
              fill={look.shoes}
            />
            <rect x={2} y={-13} width={96} height={13} rx={6} fill="#ffffff" />
          </g>
        ))}

        {arm(-1)}
        {arm(1)}

        {/* Hood resting behind the neck */}
        <ellipse
          cx={0}
          cy={shoulderY + 2}
          rx={half * 0.66}
          ry={30}
          fill={look.topShade}
        />

        {/* Hoodie */}
        <path
          d={`M ${-half + 46} ${shoulderY} H ${half - 46} Q ${half} ${shoulderY} ${half} ${shoulderY + 46} V ${hemY - 14} Q ${half} ${hemY} ${half - 14} ${hemY} H ${-half + 14} Q ${-half} ${hemY} ${-half} ${hemY - 14} V ${shoulderY + 46} Q ${-half} ${shoulderY} ${-half + 46} ${shoulderY} Z`}
          fill={look.top}
        />
        <rect
          x={-half}
          y={hemY - 24}
          width={half * 2}
          height={24}
          rx={10}
          fill={look.topShade}
        />
        <path
          d={`M ${-half * 0.5} ${hipY - 84} H ${half * 0.5} L ${half * 0.66} ${hemY - 24} H ${-half * 0.66} Z`}
          fill={look.topShade}
        />

        {/* Neck, with the neckline of the hoodie around it */}
        <path
          d={`M -25 ${shoulderY - NECK - 12} V ${shoulderY + 2} Q 0 ${shoulderY + 34} 25 ${shoulderY + 2} V ${shoulderY - NECK - 12}`}
          fill={look.skin}
        />
        <path
          d={`M -15 ${shoulderY + 30} V ${shoulderY + 86} M 15 ${shoulderY + 30} V ${shoulderY + 74}`}
          stroke="#f4f1ea"
          strokeWidth={6}
          fill="none"
        />

        {/* Head */}
        <g transform={`translate(0 ${headY}) rotate(${headTilt})`}>
          {hairBack}
          <ellipse cx={-88} cy={8} rx={15} ry={21} fill={look.skin} />
          <ellipse cx={88} cy={8} rx={15} ry={21} fill={look.skin} />
          <rect
            x={-88}
            y={-HEAD / 2}
            width={176}
            height={HEAD}
            rx={76}
            fill={look.skin}
          />
          {children}
        </g>
      </g>
    </svg>
  );
};
