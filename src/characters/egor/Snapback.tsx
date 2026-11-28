import React from "react";
import { capGeometry } from "../cap";
import { CapLogo, SideBadge } from "../CapLogo";
import { Line, Part, Soft } from "../svg";
import { cap, hair } from "./palette";

export type CapShape = ReturnType<typeof capGeometry>;

/** Egor's black snapback for any turn; head units. */
export const Snapback: React.FC<{
  geo: CapShape;
  /** Soft gloss on the visor. */
  brimHi?: { cx: number; cy: number; rx: number };
  /** Left edge of the shadow on the viewer's right side of the crown. */
  shadeX?: number;
}> = ({ geo, brimHi = { cx: 20, cy: -66, rx: 110 }, shadeX = 80 }) => (
  <>
    <path d={geo.brimEdge} fill={cap.edge} />
    <Part d={geo.brimTop} fill={cap.base} line={cap.edge} lineWidth={3}>
      {geo.brimStitches.map((d) => (
        <Line key={d} d={d} color={cap.seam} width={2} dash="5 4" />
      ))}
      <Soft level="head">
        <ellipse
          cx={brimHi.cx}
          cy={brimHi.cy}
          rx={brimHi.rx}
          ry={14}
          fill={cap.hi}
          opacity={0.5}
        />
      </Soft>
    </Part>
    <Part d={geo.crown} fill={cap.base} line={cap.edge} lineWidth={3}>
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
          x={shadeX}
          y={-300}
          width={120}
          height={240}
          fill="#000000"
          opacity={0.45}
        />
      </Soft>
      {geo.seams.map((d) => (
        <Line key={d} d={d} color={cap.seam} width={2.5} />
      ))}
      <Line d={geo.bandStitch} color={cap.seam} width={2} dash="5 4" />
      {geo.eyelets.map(({ at: [x, y], squash }) => (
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
      {geo.back ? (
        <>
          {/* Hair seen through the rear opening */}
          <Part
            d={geo.back.opening}
            fill={hair.shade}
            line={cap.edge}
            lineWidth={3}
          >
            <Soft level="head">
              <path d={geo.back.opening} fill="#000000" opacity={0.35} />
            </Soft>
          </Part>
          <Part
            d={geo.back.strap}
            fill="#2a2a31"
            line={cap.edge}
            lineWidth={2.5}
          />
          {geo.back.snaps.map(({ at: [x, y], squash }) => (
            <ellipse
              key={`${x}`}
              cx={x}
              cy={y}
              rx={5.5 * squash}
              ry={5.5}
              fill="#2e2e36"
              stroke={cap.edge}
              strokeWidth={1.5}
            />
          ))}
        </>
      ) : null}
    </Part>
    {geo.logo ? (
      <g transform={geo.logo}>
        <CapLogo />
      </g>
    ) : null}
    {geo.sideBadge ? (
      <g transform={geo.sideBadge}>
        <SideBadge />
      </g>
    ) : null}
    <ellipse
      cx={geo.button[0]}
      cy={geo.button[1]}
      rx={13}
      ry={7}
      fill={cap.base}
      stroke={cap.edge}
      strokeWidth={3}
    />
  </>
);
