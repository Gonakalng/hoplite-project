import React, { useId } from "react";
import { fontFamily } from "../fonts";
import { poly, Pt, smooth } from "../characters/svg";

export const W = 1920;
export const H = 1080;

/** World point in centimetres: x to the right, y up from the floor, z away from the camera. */
export type V3 = [number, number, number];

export type Camera = ReturnType<typeof camera>;

/**
 * Pinhole camera looking straight along +z (one-point perspective).
 * `f` is the focal length in screen pixels, `eye` the camera height in cm,
 * `horizon` the screen y of the vanishing point, `x`/`z` the camera's world position.
 */
export const camera = ({
  f,
  eye,
  horizon,
  x = 0,
  z = 0,
}: {
  f: number;
  eye: number;
  horizon: number;
  x?: number;
  z?: number;
}) => {
  const camZ = z;
  const p = ([X, Y, Z]: V3): Pt => [
    W / 2 + (f * (X - x)) / (Z - camZ),
    horizon - (f * (Y - eye)) / (Z - camZ),
  ];
  const s = (depth: number) => f / (depth - camZ);
  const quad = (pts: V3[]) => poly(pts.map(p));
  return {
    f,
    eye,
    horizon,
    x,
    z: camZ,
    p,
    s,
    quad,
    /** Screen y of the floor at depth z. */
    floorY: (depth: number) => horizon + eye * s(depth),
    /** Wall facing the camera at depth z. */
    front: (x0: number, x1: number, y0: number, y1: number, z: number) =>
      quad([
        [x0, y0, z],
        [x1, y0, z],
        [x1, y1, z],
        [x0, y1, z],
      ]),
    /** Plane at constant x (side walls, partitions). */
    side: (x: number, y0: number, y1: number, z0: number, z1: number) =>
      quad([
        [x, y0, z0],
        [x, y0, z1],
        [x, y1, z1],
        [x, y1, z0],
      ]),
    /** Plane at constant y (floor, ceiling, table tops). */
    flat: (y: number, x0: number, x1: number, z0: number, z1: number) =>
      quad([
        [x0, y, z0],
        [x1, y, z0],
        [x1, y, z1],
        [x0, y, z1],
      ]),
    /** Horizontal ellipse (e.g. a toilet seat or a puddle) in perspective. */
    ring: (cx: number, y: number, cz: number, rx: number, rz: number, n = 28) =>
      smooth(
        Array.from({ length: n }, (_, i): Pt => {
          const a = (i / n) * Math.PI * 2;
          return p([cx + Math.cos(a) * rx, y, cz + Math.sin(a) * rz]);
        }),
      ),
    /** Blob on a horizontal plane, given as [x, z] offsets around a centre. */
    blob: (cx: number, y: number, cz: number, pts: [number, number][]) =>
      smooth(pts.map(([dx, dz]) => p([cx + dx, y, cz + dz]))),
    /** Transform for drawing flat, camera-facing details in cm (y down) anchored at a world point. */
    at: (ax: number, ay: number, az: number) => {
      const [sx, sy] = p([ax, ay, az]);
      return `translate(${sx.toFixed(1)} ${sy.toFixed(1)}) scale(${s(az).toFixed(4)})`;
    },
  };
};

/** Root SVG for a location: scales to whatever box it is placed in. */
export const Scene: React.FC<{ children: React.ReactNode; bg?: string }> = ({
  children,
  bg = "#2a2a2a",
}) => (
  <svg
    viewBox={`0 0 ${W} ${H}`}
    width="100%"
    height="100%"
    preserveAspectRatio="xMidYMid slice"
    style={{ display: "block", background: bg }}
  >
    {children}
  </svg>
);

/** Soft shading: children are blurred so light and shadow read as gradients. */
export const Blur: React.FC<{
  r?: number;
  opacity?: number;
  children: React.ReactNode;
}> = ({ r = 12, opacity, children }) => {
  // A CSS blur, not an SVG <filter>: with a filter element, a group lying entirely outside
  // the frame made headless Chrome paint a black tile in the top-left corner.
  return (
    <g style={{ filter: `blur(${Math.min(r, 90)}px)` }} opacity={opacity}>
      {children}
    </g>
  );
};

/** Clips children to a path. */
export const Clip: React.FC<{ d: string; children: React.ReactNode }> = ({
  d,
  children,
}) => {
  const id = `clip-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      <clipPath id={id}>
        <path d={d} />
      </clipPath>
      <g clipPath={`url(#${id})`}>{children}</g>
    </>
  );
};

/** Slightly wobbly strokes for chalk and marker handwriting. */
export const Rough: React.FC<{
  scale?: number;
  seed?: number;
  children: React.ReactNode;
}> = ({ scale = 2.5, seed = 3, children }) => {
  const id = `rough-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      <filter id={id} x="-10%" y="-30%" width="120%" height="160%">
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.09"
          numOctaves={2}
          seed={seed}
        />
        <feDisplacementMap in="SourceGraphic" scale={scale} />
      </filter>
      <g filter={`url(#${id})`}>{children}</g>
    </>
  );
};

export const Txt: React.FC<{
  x: number;
  y: number;
  size: number;
  fill: string;
  weight?: 500 | 800;
  anchor?: "start" | "middle" | "end";
  opacity?: number;
  spacing?: number;
  rotate?: number;
  children: React.ReactNode;
}> = ({
  x,
  y,
  size,
  fill,
  weight = 500,
  anchor = "middle",
  opacity,
  spacing,
  rotate,
  children,
}) => (
  <text
    x={x}
    y={y}
    fontFamily={fontFamily}
    fontSize={size}
    fontWeight={weight}
    fill={fill}
    textAnchor={anchor}
    opacity={opacity}
    letterSpacing={spacing}
    transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
  >
    {children}
  </text>
);

// Shared school palette.
export const pal = {
  whitewash: "#e8e4d6",
  whitewashShade: "#cfcab9",
  ceiling: "#eeece4",
  green: "#7d9f88",
  greenShade: "#5f8170",
  greenLine: "#4c6a5b",
  blue: "#86a3b4",
  blueShade: "#66849a",
  lino: "#9a6f4f",
  linoShade: "#7a5238",
  linoLight: "#b08562",
  wood: "#a8774c",
  woodShade: "#7d532f",
  woodLight: "#c99c6c",
  metal: "#8d9399",
  metalShade: "#5d6268",
  white: "#f4f2ec",
  porcelain: "#eef0ef",
  porcelainShade: "#b9c2c3",
  outline: "#3a3631",
  glass: "#bfd6dc",
};

/** Ceiling fluorescent fixture lying along x (camera-facing) or along z (receding). */
export const Lamp: React.FC<{
  cam: Camera;
  x: number;
  y: number;
  z: number;
  along: "x" | "z";
  length?: number;
  on?: number;
}> = ({ cam, x, y, z, along, length = 120, on = 1 }) => {
  const hw = along === "x" ? length / 2 : 9;
  const hd = along === "z" ? length / 2 : 9;
  const body = cam.flat(y - 6, x - hw, x + hw, z - hd, z + hd);
  const tube = cam.flat(
    y - 7,
    x - hw * 0.92,
    x + hw * 0.92,
    z - hd * 0.9,
    z + hd * 0.9,
  );
  const [gx, gy] = cam.p([x, y - 7, z]);
  const glow = (cam.s(z) * Math.max(hw, hd) * 1.4) | 0;
  return (
    <g>
      {on > 0 ? (
        <Blur r={glow / 3}>
          <ellipse
            cx={gx}
            cy={gy}
            rx={glow}
            ry={glow * 0.35}
            fill="#fffbe6"
            opacity={0.45 * on}
          />
        </Blur>
      ) : null}
      <path d={cam.side(x - hw, y, y - 6, z - hd, z + hd)} fill="#c9c7bd" />
      <path d={cam.front(x - hw, x + hw, y, y - 6, z - hd)} fill="#d6d4ca" />
      <path d={body} fill="#bdbab0" />
      <path
        d={tube}
        fill={on > 0 ? "#fffdf2" : "#d5d3c9"}
        opacity={on > 0 ? 0.55 + 0.45 * on : 1}
      />
    </g>
  );
};

/** Cast-iron radiator against a wall facing the camera. */
export const Radiator: React.FC<{
  cam: Camera;
  x: number;
  z: number;
  fins?: number;
  height?: number;
  color?: string;
}> = ({ cam, x, z, fins = 10, height = 55, color = "#e9e6dc" }) => {
  const finW = 8;
  const y0 = 14;
  return (
    <g>
      <Blur r={cam.s(z) * 4}>
        <path
          d={cam.front(
            x - 4,
            x + fins * finW + 4,
            y0 - 4,
            y0 + height + 4,
            z + 1,
          )}
          fill="#000"
          opacity={0.18}
        />
      </Blur>
      {Array.from({ length: fins }, (_, i) => {
        const fx = x + i * finW;
        return (
          <g key={i}>
            <path
              d={cam.front(fx + 0.6, fx + finW - 0.6, y0, y0 + height, z - 6)}
              fill={color}
            />
            <path
              d={cam.front(
                fx + finW - 2.4,
                fx + finW - 0.6,
                y0,
                y0 + height,
                z - 6,
              )}
              fill="#000"
              opacity={0.14}
            />
            <path
              d={cam.front(fx + 1, fx + 2.6, y0 + 3, y0 + height - 3, z - 6)}
              fill="#fff"
              opacity={0.35}
            />
          </g>
        );
      })}
      <path
        d={cam.front(x, x + fins * finW, y0 + 6, y0 + 9, z - 6.2)}
        fill="#000"
        opacity={0.12}
      />
      <path
        d={cam.front(
          x,
          x + fins * finW,
          y0 + height - 9,
          y0 + height - 6,
          z - 6.2,
        )}
        fill="#000"
        opacity={0.12}
      />
    </g>
  );
};

/** Rectangle of tiles drawn as grout lines on a camera-facing wall. */
export const FrontTiles: React.FC<{
  cam: Camera;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
  size?: number;
  fill: string;
  grout: string;
  offset?: number;
}> = ({ cam, x0, x1, y0, y1, z, size = 15, fill, grout, offset = 0 }) => {
  const lines: string[] = [];
  for (
    let x = Math.ceil((x0 - offset) / size) * size + offset;
    x <= x1;
    x += size
  ) {
    lines.push(poly([cam.p([x, y0, z]), cam.p([x, y1, z])], false));
  }
  for (let y = Math.ceil(y0 / size) * size; y <= y1; y += size) {
    lines.push(poly([cam.p([x0, y, z]), cam.p([x1, y, z])], false));
  }
  return (
    <g>
      <path d={cam.front(x0, x1, y0, y1, z)} fill={fill} />
      <path
        d={lines.join(" ")}
        stroke={grout}
        strokeWidth={Math.max(0.8, cam.s(z) * 0.5)}
        fill="none"
      />
    </g>
  );
};

/** Tiles on a side wall (constant x). */
export const SideTiles: React.FC<{
  cam: Camera;
  x: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  size?: number;
  fill: string;
  grout: string;
}> = ({ cam, x, y0, y1, z0, z1, size = 15, fill, grout }) => {
  const lines: string[] = [];
  for (let z = Math.ceil(z0 / size) * size; z <= z1; z += size) {
    lines.push(poly([cam.p([x, y0, z]), cam.p([x, y1, z])], false));
  }
  for (let y = Math.ceil(y0 / size) * size; y <= y1; y += size) {
    lines.push(poly([cam.p([x, y, z0]), cam.p([x, y, z1])], false));
  }
  return (
    <g>
      <path d={cam.side(x, y0, y1, z0, z1)} fill={fill} />
      <path d={lines.join(" ")} stroke={grout} strokeWidth={1} fill="none" />
    </g>
  );
};

/** Floor tiles (constant y = 0). */
export const FloorTiles: React.FC<{
  cam: Camera;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  size?: number;
  fill: string;
  alt?: string;
  grout: string;
}> = ({ cam, x0, x1, z0, z1, size = 30, fill, alt, grout }) => {
  const lines: string[] = [];
  const cells: React.ReactNode[] = [];
  for (let x = Math.ceil(x0 / size) * size; x <= x1; x += size) {
    lines.push(poly([cam.p([x, 0, z0]), cam.p([x, 0, z1])], false));
  }
  for (let z = Math.ceil(z0 / size) * size; z <= z1; z += size) {
    lines.push(poly([cam.p([x0, 0, z]), cam.p([x1, 0, z])], false));
  }
  if (alt) {
    for (let x = Math.floor(x0 / size) * size; x < x1; x += size) {
      for (let z = Math.floor(z0 / size) * size; z < z1; z += size) {
        if ((Math.round(x / size) + Math.round(z / size)) % 2 === 0) {
          cells.push(
            <path
              key={`${x}:${z}`}
              d={cam.flat(
                0,
                Math.max(x, x0),
                Math.min(x + size, x1),
                Math.max(z, z0),
                Math.min(z + size, z1),
              )}
              fill={alt}
            />,
          );
        }
      }
    }
  }
  return (
    <g>
      <path d={cam.flat(0, x0, x1, z0, z1)} fill={fill} />
      {cells}
      <path d={lines.join(" ")} stroke={grout} strokeWidth={1.2} fill="none" />
    </g>
  );
};

/** Vignette and a soft light falloff that ties every set together. */
export const Vignette: React.FC<{ strength?: number }> = ({
  strength = 0.45,
}) => {
  const id = `vig-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      <radialGradient id={id} cx="50%" cy="45%" r="75%">
        <stop offset="55%" stopColor="#000" stopOpacity={0} />
        <stop offset="100%" stopColor="#000" stopOpacity={strength} />
      </radialGradient>
      <rect width={W} height={H} fill={`url(#${id})`} />
    </>
  );
};
