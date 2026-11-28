import React from "react";
import { Line, poly, Pt, smooth } from "../characters/svg";
import { Blur, Camera, Clip, pal, Rough, Txt, V3 } from "./kit";

const hull = (pts: Pt[]): Pt[] => {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const p of s) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0
    )
      lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (const p of [...s].reverse()) {
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0
    )
      upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
};

const ringPts = (
  cam: Camera,
  cx: number,
  y: number,
  cz: number,
  rx: number,
  rz: number,
  n = 36,
  power = 2,
): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    // power > 2 squares the ellipse off (superellipse) for sinks and tanks.
    const k = 2 / power;
    return cam.p([
      cx + Math.sign(c) * Math.abs(c) ** k * rx,
      y,
      cz + Math.sign(sn) * Math.abs(sn) ** k * rz,
    ]);
  });

/** Solid of revolution-ish: convex hull of two horizontal rings. */
export const hullOf = (rings: Pt[][]) => poly(hull(rings.flat()));

export type Lid = "none" | "seat" | "closed" | "up";

export const Toilet: React.FC<{
  cam: Camera;
  x: number;
  /** Depth of the wall the toilet stands against. */
  wall: number;
  lid?: Lid;
  cistern?: "high" | "tank" | "none";
  nice?: boolean;
  wet?: boolean;
  dirty?: boolean;
}> = ({ cam, x, wall, lid = "seat", cistern = "high", nice, wet, dirty }) => {
  const cz = wall - 36;
  const rimY = 40;
  const body = nice ? "#f7f8f6" : dirty ? "#d9d6c8" : pal.porcelain;
  const shade = nice ? "#c6ced0" : dirty ? "#a59f86" : pal.porcelainShade;
  const s = cam.s(cz);
  const rim = ringPts(cam, x, rimY, cz, 18, 25);
  const base = ringPts(cam, x, 0, cz + 8, 12.5, 16, 36, 3);
  const waist = ringPts(cam, x, 13, cz + 7, 9.5, 13);
  const belly = ringPts(cam, x, 27, cz + 2, 15.5, 21);
  const seatTop = ringPts(cam, x, rimY + 3, cz, 18.5, 25.5);
  const seatColor = nice ? "#ffffff" : "#2d3b38";
  const lidColor = nice ? "#fbfbf9" : dirty ? "#5f6a52" : "#33423e";
  return (
    <g>
      {/* contact shadow */}
      <Blur r={s * 4}>
        <path d={cam.ring(x, 0, cz + 4, 22, 24)} fill="#000" opacity={0.35} />
      </Blur>
      {/* cistern behind */}
      {cistern === "tank" ? (
        <g>
          <path
            d={hullOf([
              ringPts(cam, x, 44, wall - 10, 20, 9, 36, 5),
              ringPts(cam, x, 80, wall - 10, 20, 9, 36, 5),
            ])}
            fill={body}
          />
          <Clip
            d={hullOf([
              ringPts(cam, x, 44, wall - 10, 20, 9, 36, 5),
              ringPts(cam, x, 80, wall - 10, 20, 9, 36, 5),
            ])}
          >
            <Blur r={s * 3}>
              <path
                d={cam.front(x + 10, x + 26, 30, 90, wall - 20)}
                fill={shade}
              />
              <path
                d={cam.front(x - 14, x - 8, 48, 76, wall - 20)}
                fill="#fff"
              />
            </Blur>
          </Clip>
          <path
            d={poly(ringPts(cam, x, 80, wall - 10, 20, 9, 36, 5))}
            fill={nice ? "#ffffff" : "#e4e6e3"}
          />
          <path d={cam.ring(x, 80.3, wall - 10, 5, 3)} fill="#c9cfd0" />
          <path d={cam.ring(x, 80.5, wall - 10, 3.5, 2)} fill="#e9eded" />
        </g>
      ) : null}
      {/* pedestal and bowl */}
      {[hullOf([waist, base]), hullOf([rim, belly, waist])].map((d, i) => (
        <g key={d}>
          <path d={d} fill={body} />
          <Clip d={d}>
            <Blur r={s * 2.5}>
              <path
                d={poly(
                  [...base, ...waist, ...belly].map(
                    ([px, py]): Pt => [px + s * 13, py],
                  ),
                )}
                fill={shade}
              />
              {i === 0 ? (
                <path
                  d={cam.front(x - 30, x + 30, 9, 16, cz - 10)}
                  fill={shade}
                  opacity={0.8}
                />
              ) : (
                <>
                  <path
                    d={cam.front(x - 30, x + 30, 10, 22, cz - 10)}
                    fill={shade}
                    opacity={0.8}
                  />
                  <path
                    d={cam.front(x - 11, x - 6, 24, 36, cz - 26)}
                    fill="#fff"
                    opacity={0.9}
                  />
                </>
              )}
            </Blur>
            {dirty ? (
              <Blur r={s * 1.5}>
                <path
                  d={cam.front(x - 14, x + 16, 2, 7, cz - 16)}
                  fill="#7d6f45"
                  opacity={0.35}
                />
              </Blur>
            ) : null}
          </Clip>
        </g>
      ))}
      {/* rim */}
      <path d={poly(rim)} fill={body} />
      <path
        d={poly(ringPts(cam, x, rimY, cz + 1, 13, 18))}
        fill={dirty ? "#8f8a6e" : "#b8c2c4"}
      />
      <path
        d={poly(ringPts(cam, x, rimY - 9, cz + 4, 7, 9))}
        fill={dirty ? "#8a7d40" : "#9fb9bf"}
      />
      {lid !== "none" ? (
        <g>
          <path
            d={hullOf([ringPts(cam, x, rimY, cz, 18.5, 25.5), seatTop])}
            fill={seatColor}
          />
          <path d={poly(seatTop)} fill={seatColor} />
          <Blur r={s * 1.2}>
            <path
              d={poly(ringPts(cam, x - 6, rimY + 3.1, cz - 12, 4, 6))}
              fill="#fff"
              opacity={nice ? 0.9 : 0.25}
            />
          </Blur>
          {lid !== "closed" ? (
            <path
              d={poly(ringPts(cam, x, rimY + 3, cz + 1, 12, 17))}
              fill={dirty ? "#8f8a6e" : "#b8c2c4"}
            />
          ) : null}
        </g>
      ) : null}
      {lid === "closed" ? (
        <g>
          <path
            d={hullOf([seatTop, ringPts(cam, x, rimY + 5.5, cz, 18, 25)])}
            fill={lidColor}
          />
          <path
            d={poly(ringPts(cam, x, rimY + 5.5, cz, 18, 25))}
            fill={lidColor}
          />
          <Blur r={s * 2}>
            <path
              d={poly(ringPts(cam, x - 5, rimY + 5.6, cz - 6, 7, 9))}
              fill="#fff"
              opacity={nice ? 0.9 : 0.22}
            />
          </Blur>
        </g>
      ) : null}
      {lid === "up" ? (
        <g transform={cam.at(x, rimY + 4, wall - 11)}>
          <path
            d={smooth([
              [-15, 0],
              [-16, -16],
              [-12, -31],
              [0, -35],
              [12, -31],
              [16, -16],
              [15, 0],
            ])}
            fill={lidColor}
          />
          <Blur r={3}>
            <path
              d="M -9 -5 C -11 -16 -7 -28 0 -31"
              stroke="#fff"
              strokeWidth={4}
              fill="none"
              opacity={nice ? 0.8 : 0.2}
            />
          </Blur>
        </g>
      ) : null}
      {wet ? (
        <g>
          {(
            [
              [-12, -14, 4, 3],
              [9, -18, 5, 2.6],
              [14, 2, 3, 4],
              [-15, 6, 2.5, 3],
              [2, -23, 6, 1.6],
            ] as const
          ).map(([dx, dz, rx, rz], i) => (
            <g key={i}>
              <path
                d={cam.ring(x + dx, rimY + 3.3, cz + dz, rx, rz, 16)}
                fill="#e2cf6a"
                opacity={0.55}
              />
              <path
                d={cam.ring(
                  x + dx - rx * 0.3,
                  rimY + 3.4,
                  cz + dz - rz * 0.3,
                  rx * 0.35,
                  rz * 0.3,
                  12,
                )}
                fill="#fff"
                opacity={0.9}
              />
            </g>
          ))}
          {[-9, 10].map((dx, i) => {
            const [tx, ty] = cam.p([x + dx, rimY + 1, cz - 24]);
            const len = (5 + i * 4) * s;
            return (
              <g key={dx}>
                <path
                  d={`M ${tx} ${ty} l 0 ${len}`}
                  stroke="#d7c25a"
                  strokeWidth={s * 1}
                  strokeLinecap="round"
                  opacity={0.55}
                  fill="none"
                />
                <circle
                  cx={tx}
                  cy={ty + len}
                  r={s * 1}
                  fill="#efe39a"
                  opacity={0.9}
                />
              </g>
            );
          })}
        </g>
      ) : null}
      {cistern === "high" ? (
        <HighCistern cam={cam} x={x} wall={wall} dirty={dirty} />
      ) : null}
    </g>
  );
};

/** Old cast-iron cistern high on the wall with a pipe and pull chain. */
export const HighCistern: React.FC<{
  cam: Camera;
  x: number;
  wall: number;
  dirty?: boolean;
}> = ({ cam, x, wall, dirty }) => {
  const z = wall - 13;
  const s = cam.s(z);
  const y0 = 208;
  return (
    <g>
      {/* flush pipe from the cistern down to the bowl */}
      <path
        d={cam.front(x - 2, x + 2, 42, y0 + 2, wall - 4)}
        fill={dirty ? "#6c6a5d" : "#8b9195"}
      />
      <path
        d={cam.front(x - 2, x - 1, 42, y0 + 2, wall - 4.1)}
        fill="#fff"
        opacity={0.3}
      />
      <Blur r={s * 3}>
        <path
          d={cam.front(x - 24, x + 24, y0 - 6, y0 + 28, wall)}
          fill="#000"
          opacity={0.3}
        />
      </Blur>
      {/* wall brackets */}
      <path
        d={cam.front(x - 18, x - 15, y0 - 4, y0, wall - 0.3)}
        fill="#2a332f"
      />
      <path
        d={cam.front(x + 15, x + 18, y0 - 4, y0, wall - 0.3)}
        fill="#2a332f"
      />
      <path
        d={cam.front(x - 22, x + 22, y0, y0 + 26, z)}
        fill={dirty ? "#3f4a43" : "#4b5a55"}
      />
      <path d={cam.flat(y0, x - 22, x + 22, z, wall)} fill="#2a332f" />
      <path
        d={cam.front(x - 22, x + 22, y0 + 22, y0 + 26, z - 0.5)}
        fill="#6d7d76"
      />
      <path
        d={cam.front(x - 20, x - 14, y0 + 2, y0 + 21, z - 0.5)}
        fill="#fff"
        opacity={0.12}
      />
      {dirty ? (
        <Blur r={s * 2}>
          <path
            d={cam.front(x + 4, x + 10, y0 - 6, y0 + 2, z - 0.5)}
            fill="#6b5a30"
            opacity={0.7}
          />
        </Blur>
      ) : null}
      {/* chain */}
      {Array.from({ length: 24 }, (_, i) => {
        const [cxp, cyp] = cam.p([x + 17, y0 - i * 2.6, z - 2]);
        return (
          <ellipse
            key={i}
            cx={cxp}
            cy={cyp}
            rx={s * (i % 2 ? 0.5 : 0.9)}
            ry={s * 1.2}
            fill="none"
            stroke="#9a9ea0"
            strokeWidth={Math.max(0.8, s * 0.35)}
          />
        );
      })}
      <g transform={cam.at(x + 17, y0 - 64, z - 2)}>
        <path
          d="M -2 0 L 2 0 L 2.5 9 C 2.5 11 -2.5 11 -2.5 9 Z"
          fill="#2d2a26"
        />
      </g>
    </g>
  );
};

/** Wall-mounted washbasin against a camera-facing wall. */
export const Sink: React.FC<{
  cam: Camera;
  x: number;
  wall: number;
  nice?: boolean;
  dirty?: boolean;
}> = ({ cam, x, wall, nice, dirty }) => {
  const cz = wall - 22;
  const s = cam.s(cz);
  const top = ringPts(cam, x, 82, cz, 27, 21, 40, 5);
  const bottom = ringPts(cam, x, 66, cz - 2, 22, 16, 40, 4);
  const body = nice ? "#fbfbf9" : pal.porcelain;
  return (
    <g>
      <Blur r={s * 4}>
        <path
          d={cam.front(x - 26, x + 26, 50, 70, wall)}
          fill="#000"
          opacity={0.3}
        />
      </Blur>
      {/* trap pipe */}
      <path
        d={cam.front(x - 2.5, x + 2.5, 30, 66, cz + 4)}
        fill={nice ? "#c8ccce" : "#7f8478"}
      />
      <path
        d={cam.front(x - 2.5, x + 9, 30, 35, cz + 4)}
        fill={nice ? "#c8ccce" : "#7f8478"}
      />
      <path d={hullOf([top, bottom])} fill={body} />
      <Clip d={hullOf([top, bottom])}>
        <Blur r={s * 3}>
          <path
            d={cam.front(x - 30, x + 30, 60, 70, cz - 22)}
            fill={pal.porcelainShade}
          />
        </Blur>
      </Clip>
      <path d={poly(top)} fill={body} />
      <path
        d={poly(ringPts(cam, x, 82, cz + 2, 20, 14, 36, 3.5))}
        fill={dirty ? "#c4c1ad" : "#cfd7d8"}
      />
      <Blur r={s * 2}>
        <path
          d={poly(ringPts(cam, x, 82, cz - 4, 16, 7, 24, 3))}
          fill="#fff"
          opacity={0.6}
        />
      </Blur>
      {dirty ? (
        <Blur r={s * 1.5}>
          <path
            d={cam.ring(x + 2, 82, cz + 6, 4, 2)}
            fill="#8a7a50"
            opacity={0.6}
          />
        </Blur>
      ) : null}
      {/* tap */}
      <g transform={cam.at(x, 82, wall - 4)}>
        <rect
          x={-1.6}
          y={-16}
          width={3.2}
          height={16}
          fill={nice ? "#d8dde0" : "#9c9a8c"}
        />
        <path
          d="M -1.6 -16 L -1.6 -19 C -1.6 -21 1.6 -21 4 -20 L 8 -18 L 8 -15.5 L 1.6 -16 Z"
          fill={nice ? "#e6eaec" : "#a7a493"}
        />
        <rect
          x={-6}
          y={-23}
          width={12}
          height={2.4}
          rx={1}
          fill={nice ? "#c3c9cc" : "#8a2d2a"}
        />
        <rect
          x={-0.8}
          y={-15}
          width={0.9}
          height={14}
          fill="#fff"
          opacity={0.6}
        />
      </g>
    </g>
  );
};

/** A fly; `angle` tilts it, sizes are in screen pixels. */
export const Fly: React.FC<{
  x: number;
  y: number;
  size?: number;
  angle?: number;
}> = ({ x, y, size = 6, angle = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${size / 6})`}>
    <ellipse
      cx={-2.6}
      cy={-3}
      rx={3.4}
      ry={1.9}
      fill="#e9f1f5"
      opacity={0.75}
      transform="rotate(-35 -2.6 -3)"
    />
    <ellipse
      cx={2.6}
      cy={-3}
      rx={3.4}
      ry={1.9}
      fill="#e9f1f5"
      opacity={0.75}
      transform="rotate(35 2.6 -3)"
    />
    <ellipse cx={0} cy={0} rx={2.2} ry={3.2} fill="#1c1d1b" />
    <circle cx={0} cy={-3.2} r={1.6} fill="#2a1a14" />
    <circle cx={-0.8} cy={-3.6} r={0.6} fill="#a8432c" />
    <circle cx={0.8} cy={-3.6} r={0.6} fill="#a8432c" />
  </g>
);

/** Dotted loop showing a fly's flight path. */
export const FlyPath: React.FC<{ d: string; width?: number }> = ({
  d,
  width = 1.6,
}) => (
  <Line
    d={d}
    color="#3b3a33"
    width={width}
    opacity={0.55}
    dash={`${width * 0.1} ${width * 3}`}
  />
);

/** Green cartoon stink lines rising from (x, y). */
export const Stink: React.FC<{
  x: number;
  y: number;
  height: number;
  width?: number;
  count?: number;
  stroke?: number;
}> = ({ x, y, height, width = 60, count = 3, stroke = 5 }) => {
  const lines = Array.from({ length: count }, (_, i) => {
    const ox = x + (i - (count - 1) / 2) * (width / count);
    const h = height * (0.75 + 0.25 * ((i + 1) % 2));
    const a = width / count / 3.2;
    const pts: Pt[] = Array.from({ length: 7 }, (_, k) => [
      ox + (k % 2 ? a : -a) * (k === 0 ? 0.3 : 1),
      y - (h * k) / 6,
    ]);
    return smooth(pts, false);
  });
  return (
    <g>
      <Blur r={stroke * 1.6}>
        {lines.map((d) => (
          <path
            key={d}
            d={d}
            stroke="#9fd65a"
            strokeWidth={stroke * 3}
            fill="none"
            opacity={0.55}
          />
        ))}
      </Blur>
      {lines.map((d) => (
        <path
          key={d}
          d={d}
          stroke="#6fae2e"
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          opacity={0.9}
        />
      ))}
    </g>
  );
};

/** Hand-written sheet of paper taped to a camera-facing surface; drawn in cm. */
export const PaperSign: React.FC<{
  cam: Camera;
  x: number;
  y: number;
  z: number;
  lines: string[];
  width?: number;
  height?: number;
  rotate?: number;
  ink?: string;
}> = ({
  cam,
  x,
  y,
  z,
  lines,
  width = 24,
  height = 30,
  rotate = -3,
  ink = "#1f3a8a",
}) => {
  const size = Math.min(
    (height * 0.72) / lines.length,
    (width * 1.55) / Math.max(...lines.map((l) => l.length)),
  );
  return (
    <g transform={`${cam.at(x, y, z)} rotate(${rotate})`}>
      <rect
        x={-width / 2 + 0.6}
        y={0.8}
        width={width}
        height={height}
        fill="#000"
        opacity={0.25}
      />
      <path
        d={`M ${-width / 2} 0 L ${width / 2} 0 L ${width / 2 - 0.3} ${height} L ${-width / 2 + 0.4} ${height - 0.3} Z`}
        fill="#f3efe1"
      />
      {Array.from({ length: Math.floor(height / 1.6) }, (_, i) => (
        <line
          key={i}
          x1={-width / 2}
          x2={width / 2}
          y1={2 + i * 1.6}
          y2={2 + i * 1.6}
          stroke="#9cb8d6"
          strokeWidth={0.08}
        />
      ))}
      <rect
        x={-width / 2 - 1.5}
        y={-1.2}
        width={7}
        height={2.6}
        fill="#e9e3c3"
        opacity={0.8}
        transform={`rotate(-30 ${-width / 2} 0)`}
      />
      <rect
        x={width / 2 - 5.5}
        y={-1.2}
        width={7}
        height={2.6}
        fill="#e9e3c3"
        opacity={0.8}
        transform={`rotate(30 ${width / 2} 0)`}
      />
      <Rough scale={0.5} seed={7}>
        {lines.map((l, i) => (
          <Txt
            key={l}
            x={0}
            y={
              height * 0.16 + size * 0.85 + i * ((height * 0.74) / lines.length)
            }
            size={size}
            weight={800}
            fill={i === lines.length - 1 && l.includes("!") ? "#b3261e" : ink}
            rotate={i % 2 ? 1.5 : -1}
          >
            {l}
          </Txt>
        ))}
      </Rough>
    </g>
  );
};

/** Classic Soviet-style class register (классный журнал), drawn flat-on in cm. */
export const RegisterCover: React.FC<{ w?: number; h?: number }> = ({
  w = 22,
  h = 30,
}) => (
  <g>
    <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={0.6} fill="#7b2430" />
    <rect x={-w / 2} y={-h / 2} width={2.4} height={h} fill="#5c1822" />
    <rect
      x={-w / 2 + 4}
      y={-h / 2 + 4}
      width={w - 7}
      height={h - 8}
      fill="none"
      stroke="#d8b25a"
      strokeWidth={0.35}
    />
    <Txt x={1} y={-h / 2 + 10} size={2.4} weight={800} fill="#e2c271">
      КЛАССНЫЙ
    </Txt>
    <Txt x={1} y={-h / 2 + 13.2} size={2.4} weight={800} fill="#e2c271">
      ЖУРНАЛ
    </Txt>
    <Txt x={1} y={-h / 2 + 19} size={2.2} weight={500} fill="#e2c271">
      9 «Б»
    </Txt>
  </g>
);

/** The register lying flat on a horizontal surface at height y. */
export const RegisterFlat: React.FC<{
  cam: Camera;
  x: number;
  y: number;
  z: number;
  angle?: number;
}> = ({ cam, x, y, z, angle = 0 }) => {
  const w = 22;
  const d = 30;
  const a = (angle * Math.PI) / 180;
  const corner = (u: number, v: number, yy: number): V3 => [
    x + u * Math.cos(a) - v * Math.sin(a),
    yy,
    z + u * Math.sin(a) + v * Math.cos(a),
  ];
  const top = [
    corner(-w / 2, -d / 2, y + 2),
    corner(w / 2, -d / 2, y + 2),
    corner(w / 2, d / 2, y + 2),
    corner(-w / 2, d / 2, y + 2),
  ];
  const frontEdge = [
    corner(-w / 2, -d / 2, y),
    corner(w / 2, -d / 2, y),
    corner(w / 2, -d / 2, y + 2),
    corner(-w / 2, -d / 2, y + 2),
  ];
  const pages = [
    corner(-w / 2 + 0.6, -d / 2, y + 0.4),
    corner(w / 2 - 0.6, -d / 2, y + 0.4),
    corner(w / 2 - 0.6, -d / 2, y + 1.6),
    corner(-w / 2 + 0.6, -d / 2, y + 1.6),
  ];
  const s = cam.s(z);
  return (
    <g>
      <Blur r={s * 1.5}>
        <path
          d={cam.quad([
            corner(-w / 2 - 1, -d / 2 - 1, y),
            corner(w / 2 + 2, -d / 2 - 1, y),
            corner(w / 2 + 2, d / 2 + 2, y),
            corner(-w / 2 - 1, d / 2 + 2, y),
          ])}
          fill="#000"
          opacity={0.4}
        />
      </Blur>
      <path d={cam.quad(frontEdge)} fill="#5c1822" />
      <path d={cam.quad(pages)} fill="#efe9d8" />
      <path d={cam.quad(top)} fill="#7b2430" />
      <path
        d={cam.quad([
          corner(-w / 2 + 3, -d / 2 + 4, y + 2.05),
          corner(w / 2 - 3, -d / 2 + 4, y + 2.05),
          corner(w / 2 - 3, d / 2 - 4, y + 2.05),
          corner(-w / 2 + 3, d / 2 - 4, y + 2.05),
        ])}
        fill="none"
        stroke="#d8b25a"
        strokeWidth={Math.max(0.6, s * 0.3)}
      />
      <path
        d={cam.quad([
          corner(-w / 2, -d / 2, y + 2.02),
          corner(-w / 2 + 2.4, -d / 2, y + 2.02),
          corner(-w / 2 + 2.4, d / 2, y + 2.02),
          corner(-w / 2, d / 2, y + 2.02),
        ])}
        fill="#5c1822"
      />
    </g>
  );
};

/** Hinge plate on a camera-facing surface; `torn` leaves a bent, empty knuckle. */
export const Hinge: React.FC<{
  cam: Camera;
  x: number;
  y: number;
  z: number;
  torn?: boolean;
}> = ({ cam, x, y, z, torn }) => (
  <g transform={cam.at(x, y, z)}>
    {torn ? (
      <>
        <rect
          x={-1.5}
          y={-7}
          width={3}
          height={14}
          fill="#000"
          opacity={0.25}
          transform="translate(0.6 0.6)"
        />
        <rect
          x={-3.4}
          y={-9}
          width={7}
          height={18}
          fill="#e8e4d6"
          opacity={0.35}
        />
        <path d="M -1.5 -7 L 1.6 -7 L 1.6 7 L -1.5 7 Z" fill="#6f6d65" />
        <path d="M 1.6 -6 L 4.8 -7.6 L 5.4 -2 L 1.6 -1 Z" fill="#7d7b72" />
        <circle cx={0} cy={-4.6} r={0.55} fill="#2b2a27" />
        <circle cx={0} cy={4.6} r={0.55} fill="#2b2a27" />
        <circle cx={-2.6} cy={-8} r={0.45} fill="#2b2a27" />
        <circle cx={-2.6} cy={8} r={0.45} fill="#2b2a27" />
        <rect
          x={-0.9}
          y={-6.6}
          width={0.7}
          height={13}
          fill="#fff"
          opacity={0.3}
        />
      </>
    ) : (
      <>
        <rect x={-1.5} y={-7} width={3} height={14} fill="#77756c" />
        <rect
          x={-0.9}
          y={-6.6}
          width={0.7}
          height={13}
          fill="#fff"
          opacity={0.3}
        />
      </>
    )}
  </g>
);

/** Shiny puddle on the floor; `shape` are [x, z] offsets in cm. */
export const Puddle: React.FC<{
  cam: Camera;
  x: number;
  z: number;
  shape: [number, number][];
  y?: number;
}> = ({ cam, x, z, shape, y = 0.2 }) => {
  const inner = shape.map(([dx, dz]): [number, number] => [
    dx * 0.55 - 3,
    dz * 0.4 - 2,
  ]);
  return (
    <g>
      <path d={cam.blob(x, y, z, shape)} fill="#d8c35d" opacity={0.42} />
      <path
        d={cam.blob(x, y, z, shape)}
        fill="none"
        stroke="#f5ec9e"
        strokeWidth={1.2}
        opacity={0.6}
      />
      <Blur r={cam.s(z) * 1.4}>
        <path d={cam.blob(x, y, z, inner)} fill="#fffbe0" opacity={0.55} />
      </Blur>
    </g>
  );
};
