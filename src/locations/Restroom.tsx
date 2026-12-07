import React from "react";
import { poly, Pt } from "../characters/svg";
import {
  Fly,
  FlyPath,
  Hinge,
  PaperSign,
  Puddle,
  Sink,
  Stink,
  Toilet,
} from "./fixtures";
import {
  Blur,
  Camera,
  camera,
  Clip,
  FloorTiles,
  FrontTiles,
  Lamp,
  Rough,
  Scene,
  SideTiles,
  Txt,
  V3,
  Vignette,
} from "./kit";

// World layout in cm. The camera looks at the back wall with the row of three cubicles.
const ROOM = { left: -300, right: 300, back: 640, ceiling: 300 };
const TILE_TOP = 165;
const PARTITIONS = [-30, 63, 156, 249];
const FRONT = 510;
const PANEL_BOTTOM = 12;
const PANEL_TOP = 180;
export const BOOTH_CENTERS = [16.5, 109.5, 202.5] as const;

const tile = { fill: "#aac2c4", grout: "#879fa1", shade: "#7f9799" };
const panel = {
  base: "#6f8f9a",
  shade: "#557380",
  edge: "#4a6470",
  light: "#8eaab3",
};
const paint = { wall: "#d9d8c9", stain: "#b5a77d" };

// Wide shot: characters stand 77 cm in front of the cubicles.
const WIDE_STAND_Z = 1300 / 3;
const wideCam = camera({ f: 1300, eye: 150, horizon: 510 });
export const RESTROOM_FLOOR_Y = Math.round(wideCam.floorY(WIDE_STAND_Z));
export const RESTROOM_PX_PER_CM = 3;

// Close views: the camera is 3.6 m from the cubicle front, eye-level of a tall teen, looking slightly down.
const BOOTH_CAM_Z = FRONT - 2000 / 5.6;
const boothCam = (n: 1 | 2 | 3) =>
  camera({
    f: 2000,
    eye: 165,
    horizon: 125,
    x: BOOTH_CENTERS[n - 1],
    z: BOOTH_CAM_Z,
  });
/** Floor line and scale at the cubicle doorway in the close views. */
export const BOOTH_FLOOR_Y = Math.round(boothCam(1).floorY(FRONT));
export const BOOTH_PX_PER_CM = 5.6;

export type RestroomProps = {
  /** Brightness of the flickering tube, 0–1; animate it for the flicker. */
  lamp?: number;
  /** Door of cubicle 3 (the "not flushed" one) open. */
  booth3Open?: boolean;
};

const near = (cam: Camera) => cam.z + 25;

const Room: React.FC<{ cam: Camera; lamp: number }> = ({ cam, lamp }) => {
  const z0 = near(cam);
  // Blurred shapes that reach the near plane get huge and break the filter region.
  const zs = Math.max(z0, 360);
  const { left, right, back, ceiling } = ROOM;
  return (
    <g>
      {/* ceiling */}
      <path d={cam.flat(ceiling, left, right, z0, back)} fill="#d8d6c8" />
      {/* side walls: tiles below, old paint above */}
      <path d={cam.side(left, TILE_TOP, ceiling, z0, back)} fill={paint.wall} />
      <path d={cam.side(right, TILE_TOP, ceiling, z0, back)} fill="#d3d2c3" />
      <SideTiles
        cam={cam}
        x={left}
        y0={0}
        y1={TILE_TOP}
        z0={z0}
        z1={back}
        fill={tile.fill}
        grout={tile.grout}
      />
      <SideTiles
        cam={cam}
        x={right}
        y0={0}
        y1={TILE_TOP}
        z0={z0}
        z1={back}
        fill="#a3bbbd"
        grout={tile.grout}
      />
      {/* back wall */}
      <path
        d={cam.front(left, right, TILE_TOP, ceiling, back)}
        fill={paint.wall}
      />
      <FrontTiles
        cam={cam}
        x0={left}
        x1={right}
        y0={0}
        y1={TILE_TOP}
        z={back}
        fill={tile.fill}
        grout={tile.grout}
      />
      {/* tile cap line */}
      <path
        d={cam.front(left, right, TILE_TOP, TILE_TOP + 2, back - 0.5)}
        fill="#9db4b6"
      />
      <path
        d={cam.side(left, TILE_TOP, TILE_TOP + 2, z0, back)}
        fill="#9db4b6"
      />
      <path
        d={cam.side(right, TILE_TOP, TILE_TOP + 2, z0, back)}
        fill="#9db4b6"
      />
      {/* missing and cracked tiles */}
      {(
        [
          [-285, 45],
          [-270, 30],
          [-75, 120],
          [255, 75],
          [270, 15],
        ] as const
      ).map(([x, y]) => (
        <path
          key={`${x}${y}`}
          d={cam.front(x + 0.6, x + 14.4, y + 0.6, y + 14.4, back - 0.3)}
          fill="#8c8a7c"
        />
      ))}
      <path
        d={poly(
          [
            cam.p([-200, 150, back - 0.3]),
            cam.p([-192, 141, back - 0.3]),
            cam.p([-195, 128, back - 0.3]),
            cam.p([-186, 116, back - 0.3]),
          ],
          false,
        )}
        stroke="#5d6f70"
        strokeWidth={1.2}
        fill="none"
      />
      {/* floor: worn metlakh tiles */}
      <FloorTiles
        cam={cam}
        x0={left}
        x1={right}
        z0={z0}
        z1={back}
        size={20}
        fill="#9f6a51"
        alt="#b48a6a"
        grout="#6e4a3a"
      />
      <Blur r={cam.s(500) * 25}>
        <path
          d={cam.flat(0, -120, 120, 380, 560)}
          fill="#d8c2a2"
          opacity={0.3}
        />
        <path
          d={cam.flat(0, left, left + 30, zs, back)}
          fill="#3b2a20"
          opacity={0.5}
        />
        <path
          d={cam.flat(0, right - 30, right, zs, back)}
          fill="#3b2a20"
          opacity={0.5}
        />
        <path
          d={cam.flat(0, left, right, back - 25, back)}
          fill="#3b2a20"
          opacity={0.5}
        />
      </Blur>
      {/* light falls off toward the ceiling corners */}
      <Blur r={cam.s(back) * 30}>
        <path
          d={cam.flat(ceiling, left, left + 90, zs, back)}
          fill="#57584c"
          opacity={0.35}
        />
        <path
          d={cam.flat(ceiling, right - 90, right, zs, back)}
          fill="#57584c"
          opacity={0.3}
        />
        <path
          d={cam.front(left, right, ceiling - 40, ceiling + 20, back - 0.2)}
          fill="#57584c"
          opacity={0.25}
        />
        <path
          d={cam.side(left, 0, ceiling, zs, zs + 120)}
          fill="#2e3a35"
          opacity={0.3}
        />
        <path
          d={cam.side(right, 0, ceiling, zs, zs + 120)}
          fill="#2e3a35"
          opacity={0.3}
        />
      </Blur>
      {/* skirting drain pipe along the back wall */}
      <path d={cam.front(left, right, 18, 26, back - 6)} fill="#5d655e" />
      <path
        d={cam.front(left, right, 24, 25.5, back - 6.1)}
        fill="#fff"
        opacity={0.2}
      />
      {/* frosted window high on the back wall */}
      <BackWindow cam={cam} />
      {/* water stains and flaking paint */}
      <Blur r={cam.s(back) * 10}>
        <path
          d={cam.front(-160, -40, 240, 300, back - 0.2)}
          fill={paint.stain}
          opacity={0.5}
        />
        <path
          d={cam.flat(ceiling - 0.2, 80, 180, 450, 560)}
          fill={paint.stain}
          opacity={0.45}
        />
      </Blur>
      {(
        [
          [-250, 230, 24, 14],
          [210, 260, 18, 10],
        ] as const
      ).map(([x, y, w, h]) => (
        <path
          key={x}
          d={poly(
            (
              [
                [0, 0],
                [w * 0.6, -h * 0.2],
                [w, h * 0.3],
                [w * 0.7, h],
                [w * 0.2, h * 0.8],
              ] as Pt[]
            ).map(([dx, dy]) => cam.p([x + dx, y - dy, back - 0.2])),
          )}
          fill="#efeee6"
          stroke="#a29f8e"
          strokeWidth={1}
        />
      ))}
      {/* sinks with a cracked mirror and a missing one */}
      <Mirror cam={cam} x={-240} />
      <path
        d={cam.front(-172, -128, 118, 162, back - 0.2)}
        fill="#c6d2d2"
        stroke="#b7c3c3"
      />
      {(
        [
          [-170, 120],
          [-130, 120],
          [-170, 160],
          [-130, 160],
        ] as const
      ).map(([x, y]) => {
        const [px, py] = cam.p([x, y, back]);
        return (
          <circle
            key={`${x}${y}`}
            cx={px}
            cy={py}
            r={cam.s(back) * 0.7}
            fill="#4c4a44"
          />
        );
      })}
      <Sink cam={cam} x={-240} wall={back} dirty />
      <Sink cam={cam} x={-150} wall={back} dirty />
      {/* the door of cubicle 1 leans against the left wall */}
      <LooseDoor cam={cam} />
      {/* entrance door with the "М" plate on the right wall */}
      <EntranceDoor cam={cam} />
      <Bucket cam={cam} x={275} z={600} />
      {/* ceiling lamps: one dead, one flickering */}
      <Lamp
        cam={cam}
        x={-170}
        y={ceiling}
        z={470}
        along="z"
        length={120}
        on={0}
      />
      <Lamp
        cam={cam}
        x={110}
        y={ceiling}
        z={560}
        along="z"
        length={120}
        on={lamp}
      />
      <path
        d={poly(
          [cam.p([110, ceiling - 6, 620]), cam.p([110, ceiling - 6, 625])],
          false,
        )}
        stroke="#555"
        strokeWidth={2}
      />
    </g>
  );
};

const BackWindow: React.FC<{ cam: Camera }> = ({ cam }) => {
  const z = ROOM.back - 0.4;
  const x0 = 30;
  const x1 = 200;
  const y0 = 200;
  const y1 = 282;
  return (
    <g>
      <path d={cam.front(x0 - 6, x1 + 6, y0 - 6, y1 + 6, z)} fill="#c9c6b6" />
      <path d={cam.front(x0, x1, y0, y1, z - 0.1)} fill="#d9e1de" />
      {/* upper panes clear (grey winter sky), lower half painted white for privacy */}
      <path d={cam.front(x0, x1, y0 + 45, y1, z - 0.2)} fill="#b9c8cf" />
      <path d={cam.front(x0, x1, y0, y0 + 45, z - 0.2)} fill="#eef0ea" />
      <Blur r={cam.s(z) * 3}>
        <path
          d={cam.front(x0 + 10, x0 + 60, y0 + 50, y1 - 5, z - 0.3)}
          fill="#fff"
          opacity={0.5}
        />
      </Blur>
      <path
        d={cam.front((x0 + x1) / 2 - 2.5, (x0 + x1) / 2 + 2.5, y0, y1, z - 0.4)}
        fill="#d6d3c4"
      />
      <path d={cam.front(x0, x1, y0 + 43, y0 + 47, z - 0.4)} fill="#d6d3c4" />
      <path d={cam.flat(y0 - 6, x0 - 8, x1 + 8, z - 10, z)} fill="#b8b5a6" />
    </g>
  );
};

const Mirror: React.FC<{ cam: Camera; x: number }> = ({ cam, x }) => {
  const z = ROOM.back - 0.6;
  return (
    <g>
      <path d={cam.front(x - 23, x + 23, 116, 164, z)} fill="#8e9a99" />
      <path d={cam.front(x - 21, x + 21, 118, 162, z - 0.1)} fill="#9fb2b5" />
      <Blur r={cam.s(z) * 3}>
        <path
          d={cam.front(x - 16, x - 4, 122, 160, z - 0.2)}
          fill="#e8f2f2"
          opacity={0.7}
        />
      </Blur>
      <path
        d={poly(
          [
            cam.p([x - 21, 150, z - 0.3]),
            cam.p([x - 6, 140, z - 0.3]),
            cam.p([x + 4, 145, z - 0.3]),
            cam.p([x + 21, 128, z - 0.3]),
          ],
          false,
        )}
        stroke="#f4f7f7"
        strokeWidth={1.3}
        fill="none"
      />
      <path
        d={poly(
          [cam.p([x - 6, 140, z - 0.3]), cam.p([x - 2, 118, z - 0.3])],
          false,
        )}
        stroke="#f4f7f7"
        strokeWidth={1}
        fill="none"
      />
    </g>
  );
};

const LooseDoor: React.FC<{ cam: Camera }> = ({ cam }) => {
  const x = ROOM.left;
  const za = 470;
  const zb = 557;
  const pts: V3[] = [
    [x + 16, 0, za],
    [x + 16, 0, zb],
    [x + 1, 164, zb],
    [x + 1, 164, za],
  ];
  const edge: V3[] = [
    [x + 16, 0, za],
    [x + 13, 0, za - 0.1],
    [x - 2, 164, za - 0.1],
    [x + 1, 164, za],
  ];
  const lerp = (u: number, v: number): V3 => [
    x + 16 - 15 * v,
    164 * v,
    za + (zb - za) * u,
  ];
  return (
    <g>
      <Blur r={cam.s(510) * 5}>
        <path
          d={cam.quad([
            [x, 0, za],
            [x + 22, 0, za],
            [x + 22, 0, zb + 4],
            [x, 0, zb + 4],
          ])}
          fill="#000"
          opacity={0.4}
        />
      </Blur>
      <path d={cam.quad(edge)} fill={panel.edge} />
      <path d={cam.quad(pts)} fill={panel.base} />
      <Clip d={cam.quad(pts)}>
        <Blur r={cam.s(470) * 8}>
          <path
            d={cam.quad([lerp(0, 0), lerp(1, 0), lerp(1, 0.4), lerp(0, 0.4)])}
            fill={panel.shade}
          />
        </Blur>
        {/* torn hinge holes */}
        {[0.15, 0.85].map((v) => (
          <path
            key={v}
            d={cam.quad([
              lerp(0.9, v - 0.04),
              lerp(0.97, v - 0.04),
              lerp(0.97, v + 0.04),
              lerp(0.9, v + 0.04),
            ])}
            fill="#d6cfb7"
          />
        ))}
      </Clip>
      {/* painted number of the cubicle it belongs to */}
      <g transform={`${cam.at(x + 8, 95, 513)}`}>
        <g transform="skewY(-14) scale(0.55 1)">
          <Rough scale={1}>
            <Txt
              x={0}
              y={0}
              size={30}
              weight={800}
              fill="#e9e5d2"
              opacity={0.8}
            >
              1
            </Txt>
          </Rough>
        </g>
      </g>
    </g>
  );
};

const EntranceDoor: React.FC<{ cam: Camera }> = ({ cam }) => {
  const x = ROOM.right - 0.5;
  const za = 425;
  const zb = 515;
  const sMid = cam.s((za + zb) / 2);
  return (
    <g>
      <path d={cam.side(x, 0, 212, za - 6, zb + 6)} fill="#c7c3b0" />
      <path d={cam.side(x - 0.2, 0, 205, za, zb)} fill="#d8d3bd" />
      <Blur r={sMid * 6}>
        <path
          d={cam.side(x - 0.3, 0, 60, za, zb)}
          fill="#8c8670"
          opacity={0.6}
        />
      </Blur>
      <path d={cam.side(x - 0.4, 98, 104, za + 72, za + 82)} fill="#8d8a80" />
      {/* "М" plate, squashed onto the receding wall */}
      <path d={cam.side(x - 0.5, 150, 182, za + 25, za + 55)} fill="#2f5d8a" />
      <path
        d={cam.side(x - 0.6, 152, 180, za + 27, za + 53)}
        fill="none"
        stroke="#e8eef5"
        strokeWidth={Math.max(1, sMid * 0.6)}
      />
      {(() => {
        const [a, b, c, d, e] = (
          [
            [160, za + 32],
            [174, za + 32],
            [164, za + 40],
            [174, za + 48],
            [160, za + 48],
          ] as const
        ).map(([y, z]) => cam.p([x - 0.7, y, z]));
        return (
          <path
            d={poly([a, b, c, d, e], false)}
            stroke="#f4f6f8"
            strokeWidth={sMid * 2.4}
            strokeLinejoin="miter"
            fill="none"
          />
        );
      })()}
    </g>
  );
};

const Bucket: React.FC<{ cam: Camera; x: number; z: number }> = ({
  cam,
  x,
  z,
}) => (
  <g>
    <Blur r={cam.s(z) * 3}>
      <path d={cam.ring(x, 0, z, 18, 18)} fill="#000" opacity={0.4} />
    </Blur>
    <path
      d={poly([
        cam.p([x - 15, 32, z - 12]),
        cam.p([x + 15, 32, z - 12]),
        cam.p([x + 12, 0, z - 10]),
        cam.p([x - 12, 0, z - 10]),
      ])}
      fill="#8e979b"
    />
    <path d={cam.ring(x, 32, z, 15, 12)} fill="#5e676b" />
    <path d={cam.ring(x, 30, z + 1, 13, 10)} fill="#6e6a55" />
    <path
      d={poly([
        cam.p([x - 12, 30, z - 11.5]),
        cam.p([x - 8, 30, z - 11.5]),
        cam.p([x - 6, 2, z - 10]),
        cam.p([x - 9, 2, z - 10]),
      ])}
      fill="#fff"
      opacity={0.25}
    />
    {/* mop handle leaning into the corner */}
    <path
      d={poly(
        [cam.p([x - 2, 28, z]), cam.p([x + 22, 175, ROOM.back - 6])],
        false,
      )}
      stroke="#9a7a4f"
      strokeWidth={cam.s(z) * 2.6}
      strokeLinecap="round"
    />
    <path d={cam.ring(x - 2, 33, z, 9, 7)} fill="#bcb39a" />
  </g>
);

const Partition: React.FC<{ cam: Camera; x: number; dark: boolean }> = ({
  cam,
  x,
  dark,
}) => {
  const sideFace = cam.side(x, PANEL_BOTTOM, PANEL_TOP, FRONT, ROOM.back);
  return (
    <g>
      {/* steel legs */}
      <path
        d={cam.side(x, 0, PANEL_BOTTOM, FRONT + 4, FRONT + 6)}
        fill="#9aa0a3"
      />
      <path d={sideFace} fill={dark ? panel.shade : panel.base} />
      <Clip d={sideFace}>
        <Blur r={cam.s(575) * 14}>
          <path
            d={cam.side(x, PANEL_BOTTOM, PANEL_TOP, FRONT + 70, ROOM.back + 20)}
            fill="#203038"
            opacity={0.45}
          />
        </Blur>
      </Clip>
    </g>
  );
};

/** Door of a cubicle hinged on its left jamb, swung `angle` degrees into the cubicle. */
const BoothDoor: React.FC<{
  cam: Camera;
  x0: number;
  x1: number;
  angle: number;
  children?: React.ReactNode;
}> = ({ cam, x0, x1, angle, children }) => {
  const a = (angle * Math.PI) / 180;
  const w = x1 - x0;
  const fx = x0 + w * Math.cos(a);
  const fz = FRONT + w * Math.sin(a);
  const y0 = PANEL_BOTTOM;
  const y1 = PANEL_TOP - 4;
  const face = cam.quad([
    [x0, y0, FRONT],
    [fx, y0, fz],
    [fx, y1, fz],
    [x0, y1, FRONT],
  ]);
  if (angle > 0) {
    return (
      <g>
        <path d={face} fill={panel.shade} />
        <Clip d={face}>
          <Blur r={cam.s(FRONT) * 10}>
            <path
              d={cam.quad([
                [fx, y0, fz],
                [fx, y1, fz],
                [x0 + w * 0.4 * Math.cos(a), y1, FRONT + w * 0.4 * Math.sin(a)],
                [x0 + w * 0.4 * Math.cos(a), y0, FRONT + w * 0.4 * Math.sin(a)],
              ])}
              fill="#1b2a31"
              opacity={0.5}
            />
          </Blur>
        </Clip>
        <path
          d={cam.quad([
            [fx, y0, fz],
            [fx - 2 * Math.sin(a), y0, fz],
            [fx - 2 * Math.sin(a), y1, fz],
            [fx, y1, fz],
          ])}
          fill={panel.edge}
        />
      </g>
    );
  }
  return (
    <g>
      <path d={face} fill={panel.base} />
      <Clip d={face}>
        <Blur r={cam.s(FRONT) * 6}>
          <path
            d={cam.front(x0, x1, y0, y0 + 40, FRONT - 0.1)}
            fill={panel.shade}
            opacity={0.6}
          />
          <path
            d={cam.front(x0 + 6, x0 + 18, y0 + 50, y1 - 10, FRONT - 0.1)}
            fill={panel.light}
            opacity={0.6}
          />
        </Blur>
      </Clip>
      {/* latch and handle */}
      <path
        d={cam.front(x1 - 9, x1 - 4, 96, 108, FRONT - 0.2)}
        fill="#9ea3a5"
      />
      <path
        d={cam.front(x1 - 8, x1 - 5, 99, 105, FRONT - 0.3)}
        fill="#6d7274"
      />
      {children}
    </g>
  );
};

const Frontage: React.FC<{ cam: Camera; booth3Open: boolean }> = ({
  cam,
  booth3Open,
}) => {
  const [p0, p1, p2, p3] = PARTITIONS;
  return (
    <g>
      {/* doors behind the pilasters */}
      <BoothDoor cam={cam} x0={p1 + 3} x1={p2 - 3} angle={80} />
      <BoothDoor cam={cam} x0={p2 + 3} x1={p3 - 3} angle={booth3Open ? 78 : 0}>
        {booth3Open ? null : (
          <>
            <PaperSign
              cam={cam}
              x={(p2 + p3) / 2}
              y={150}
              z={FRONT - 0.5}
              lines={["НЕ СМЫТО", "С 2019 ГОДА"]}
              width={30}
              height={22}
            />
            <Scribble cam={cam} x={p2 + 14} y={70} text="тут был Вован" />
          </>
        )}
      </BoothDoor>
      {/* pilasters with steel feet */}
      {PARTITIONS.map((x) => (
        <g key={x}>
          <path
            d={cam.front(x - 3, x + 3, PANEL_BOTTOM - 2, PANEL_TOP, FRONT - 1)}
            fill={panel.base}
          />
          <path
            d={cam.front(
              x - 3,
              x - 1.5,
              PANEL_BOTTOM - 2,
              PANEL_TOP,
              FRONT - 1.1,
            )}
            fill={panel.light}
            opacity={0.6}
          />
          <path
            d={cam.front(
              x + 1.5,
              x + 3,
              PANEL_BOTTOM - 2,
              PANEL_TOP,
              FRONT - 1.1,
            )}
            fill={panel.edge}
            opacity={0.7}
          />
          <path
            d={cam.front(x - 3, x + 3, PANEL_TOP - 1.5, PANEL_TOP, FRONT - 1.2)}
            fill="#a8afb2"
          />
          <path
            d={cam.front(x - 2, x + 2, 0, PANEL_BOTTOM - 2, FRONT)}
            fill="#a9afb2"
          />
          <path
            d={cam.front(x - 3.5, x + 3.5, 0, 1.2, FRONT - 1.2)}
            fill="#8b9194"
          />
        </g>
      ))}
      {/* cubicle 1: door ripped off, bare hinges and a paler ghost of the door frame */}
      <path
        d={cam.front(
          p0 + 3,
          p0 + 6,
          PANEL_BOTTOM + 4,
          PANEL_TOP - 4,
          FRONT - 1.1,
        )}
        fill={panel.light}
        opacity={0.5}
      />
      <Hinge cam={cam} x={p0 + 4} y={150} z={FRONT - 1.3} torn />
      <Hinge cam={cam} x={p0 + 4} y={35} z={FRONT - 1.3} torn />
      <Scribble cam={cam} x={p1 - 1.5} y={130} text="ЦСКА" vertical />
      <Hinge cam={cam} x={p1 + 4} y={150} z={FRONT - 1.3} />
      <Hinge cam={cam} x={p1 + 4} y={35} z={FRONT - 1.3} />
      <Hinge cam={cam} x={p2 + 4} y={150} z={FRONT - 1.3} />
      <Hinge cam={cam} x={p2 + 4} y={35} z={FRONT - 1.3} />
    </g>
  );
};

const Scribble: React.FC<{
  cam: Camera;
  x: number;
  y: number;
  text: string;
  vertical?: boolean;
}> = ({ cam, x, y, text, vertical }) => (
  <g transform={`${cam.at(x, y, FRONT - 1.4)} rotate(${vertical ? -90 : -6})`}>
    <Rough scale={0.4} seed={11}>
      <Txt
        x={0}
        y={0}
        size={vertical ? 3.6 : 5}
        weight={500}
        fill="#1d2630"
        opacity={0.65}
        anchor="start"
      >
        {text}
      </Txt>
    </Rough>
  </g>
);

/** Interior of one cubicle: shading, toilet and its gag. */
const BoothInside: React.FC<{ cam: Camera; n: 1 | 2 | 3; open: boolean }> = ({
  cam,
  n,
  open,
}) => {
  const x0 = PARTITIONS[n - 1];
  const x1 = PARTITIONS[n];
  const cx = BOOTH_CENTERS[n - 1];
  const s = cam.s(600);
  return (
    <g>
      {cam.x > x0 ? <Partition cam={cam} x={x0} dark={false} /> : null}
      {cam.x < x1 ? <Partition cam={cam} x={x1} dark /> : null}
      {/* dim light inside the cubicle */}
      <Clip d={cam.front(x0, x1, 0, PANEL_TOP, ROOM.back - 0.5)}>
        <Blur r={s * 14}>
          <path
            d={cam.front(
              x0 - 10,
              x1 + 10,
              100,
              PANEL_TOP + 40,
              ROOM.back - 0.5,
            )}
            fill="#1f2b2d"
            opacity={0.45}
          />
          <path
            d={cam.front(
              x0 - 10,
              x0 + 12,
              -10,
              PANEL_TOP + 40,
              ROOM.back - 0.5,
            )}
            fill="#1f2b2d"
            opacity={0.35}
          />
          <path
            d={cam.front(
              x1 - 12,
              x1 + 10,
              -10,
              PANEL_TOP + 40,
              ROOM.back - 0.5,
            )}
            fill="#1f2b2d"
            opacity={0.35}
          />
        </Blur>
      </Clip>
      <Clip d={cam.flat(0, x0, x1, FRONT, ROOM.back)}>
        <Blur r={s * 10}>
          <path
            d={cam.flat(0, x0 - 10, x1 + 10, FRONT + 60, ROOM.back + 10)}
            fill="#1f1a16"
            opacity={0.35}
          />
        </Blur>
      </Clip>
      {n === 2 ? (
        <>
          <Puddle
            cam={cam}
            x={cx - 4}
            z={575}
            shape={[
              [-30, -40],
              [-6, -52],
              [22, -38],
              [36, -6],
              [28, 22],
              [-10, 30],
              [-36, 10],
            ]}
          />
          <Puddle
            cam={cam}
            x={cx + 22}
            z={538}
            shape={[
              [-14, -10],
              [4, -16],
              [16, -6],
              [12, 8],
              [-6, 10],
            ]}
          />
        </>
      ) : null}
      {n === 3 && open ? <Calendar cam={cam} x={x1 - 12} /> : null}
      <Toilet
        cam={cam}
        x={cx}
        wall={ROOM.back}
        lid={n === 1 ? "none" : n === 3 ? "closed" : "seat"}
        wet={n === 2}
        dirty={n !== 1}
      />
      {n === 3 && open ? <LidTape cam={cam} x={cx} /> : null}
    </g>
  );
};

/** Crossed duct tape on the closed lid of cubicle 3. */
const LidTape: React.FC<{ cam: Camera; x: number }> = ({ cam, x }) => {
  const y = 45.7;
  const cz = ROOM.back - 36;
  const strip = (a: number): V3[] => {
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const L = 22;
    const w = 3;
    return [
      [x - c * L - sn * w, y, cz - sn * L + c * w],
      [x + c * L - sn * w, y, cz + sn * L + c * w],
      [x + c * L + sn * w, y, cz + sn * L - c * w],
      [x - c * L + sn * w, y, cz - sn * L - c * w],
    ];
  };
  const lid = cam.ring(x, y, cz, 18, 25);
  return (
    <Clip d={lid}>
      <path d={cam.quad(strip(0.6))} fill="#b9b6a8" />
      <path d={cam.quad(strip(-0.6))} fill="#c9c6b8" />
    </Clip>
  );
};

/** A 2019 wall calendar that nobody has turned since. */
const Calendar: React.FC<{ cam: Camera; x: number }> = ({ cam, x }) => (
  <g transform={cam.at(x - 14, 150, ROOM.back - 0.6)}>
    <rect
      x={-10.4}
      y={-14.4}
      width={21}
      height={29}
      fill="#000"
      opacity={0.2}
    />
    <rect x={-11} y={-15} width={21} height={29} fill="#f1ede0" />
    <rect x={-11} y={-15} width={21} height={11} fill="#7aa0b8" />
    <path
      d="M -11 -6 L -4 -11 L 1 -7 L 6 -12 L 10 -8 L 10 -4 L -11 -4 Z"
      fill="#5c7f65"
    />
    <Txt x={-0.5} y={1} size={4.2} weight={800} fill="#b3261e">
      2019
    </Txt>
    <Txt x={-0.5} y={4.6} size={2.2} weight={500} fill="#4a4a44">
      МАРТ
    </Txt>
    {Array.from({ length: 20 }, (_, i) => (
      <rect
        key={i}
        x={-9 + (i % 5) * 3.8}
        y={6 + Math.floor(i / 5) * 1.8}
        width={2.4}
        height={0.9}
        fill="#8d8a7e"
      />
    ))}
  </g>
);

const Stinks: React.FC<{ cam: Camera; open: boolean }> = ({ cam, open }) => {
  const cx = BOOTH_CENTERS[2];
  const sFront = cam.s(FRONT);
  const sIn = cam.s(ROOM.back - 36);
  const flies: [number, number, number, number][] = open
    ? [
        [cx - 6, 50, ROOM.back - 40, 20],
        [cx + 9, 47, ROOM.back - 30, -40],
        [cx - 14, 72, ROOM.back - 50, 60],
        [cx + 18, 88, ROOM.back - 45, -15],
        [cx + 2, 104, ROOM.back - 55, 35],
      ]
    : [
        [cx - 30, 196, FRONT - 6, 20],
        [cx + 4, 205, FRONT - 10, -30],
        [cx + 26, 190, FRONT - 4, 50],
        [cx - 12, 8, FRONT - 14, -10],
        [cx + 34, 120, FRONT - 6, 70],
      ];
  return (
    <g>
      {open ? (
        <>
          {(() => {
            const [x, y] = cam.p([cx, 48, ROOM.back - 36]);
            return (
              <Stink
                x={x}
                y={y}
                height={sIn * 55}
                width={sIn * 30}
                stroke={sIn * 1.1}
              />
            );
          })()}
        </>
      ) : (
        <>
          {(() => {
            const [x, y] = cam.p([cx, PANEL_TOP + 10, FRONT + 40]);
            return (
              <Stink
                x={x}
                y={y}
                height={sFront * 60}
                width={sFront * 50}
                stroke={sFront * 1.1}
                count={3}
              />
            );
          })()}
          {(() => {
            const [x, y] = cam.p([cx + 8, 4, FRONT - 4]);
            return (
              <Stink
                x={x}
                y={y}
                height={sFront * 45}
                width={sFront * 34}
                stroke={sFront * 0.9}
                count={2}
              />
            );
          })()}
        </>
      )}
      {flies.map(([x, y, z, a], i) => {
        const [px, py] = cam.p([x, y, z]);
        const sz = cam.s(z) * 3.2;
        return (
          <g key={i}>
            <FlyPath
              d={`M ${px - sz * 6} ${py + sz * 2} C ${px - sz * 3} ${py - sz * 4} ${px + sz * 4} ${py + sz * 5} ${px - sz * 1.4} ${py + sz * 0.6}`}
              width={Math.max(1.2, sz * 0.35)}
            />
            <Fly x={px} y={py} size={sz} angle={a} />
          </g>
        );
      })}
    </g>
  );
};

/** Puddle from cubicle 2 creeping out under the door into the room. */
const Spill: React.FC<{ cam: Camera }> = ({ cam }) => (
  <Puddle
    cam={cam}
    x={BOOTH_CENTERS[1] + 6}
    z={FRONT - 8}
    shape={[
      [-26, -4],
      [-14, -18],
      [8, -26],
      [26, -14],
      [34, 6],
      [10, 12],
      [-20, 10],
    ]}
  />
);

const RestroomWorld: React.FC<{ cam: Camera } & RestroomProps> = ({
  cam,
  lamp = 1,
  booth3Open = false,
}) => {
  const order = ([1, 2, 3] as const)
    .slice()
    .sort(
      (a, b) =>
        Math.abs(BOOTH_CENTERS[b - 1] - cam.x) -
        Math.abs(BOOTH_CENTERS[a - 1] - cam.x),
    );
  const [lx, ly] = cam.p([110, 0, 560]);
  return (
    <Scene bg="#d6d6c8">
      <Room cam={cam} lamp={lamp} />
      {order.map((n) => (
        <BoothInside key={n} cam={cam} n={n} open={n === 3 && booth3Open} />
      ))}
      <Frontage cam={cam} booth3Open={booth3Open} />
      <Spill cam={cam} />
      <Stinks cam={cam} open={booth3Open} />
      {/* light pool from the flickering tube and a cold greenish cast */}
      <Blur r={cam.s(560) * 40}>
        <ellipse
          cx={lx}
          cy={ly}
          rx={cam.s(560) * 200}
          ry={cam.s(560) * 60}
          fill="#fff9df"
          opacity={0.18 * lamp}
        />
      </Blur>
      <rect
        width={1920}
        height={1080}
        fill="#3d5a44"
        opacity={0.08 + 0.12 * (1 - lamp)}
      />
      <rect
        width={1920}
        height={1080}
        fill="#000"
        opacity={0.35 * (1 - lamp)}
      />
      <Vignette strength={0.55} />
    </Scene>
  );
};

/** Wide view of the boys' toilet with the three cubicles. */
export const Restroom: React.FC<RestroomProps> = (props) => (
  <RestroomWorld cam={wideCam} {...props} />
);

export const Booth1: React.FC<Pick<RestroomProps, "lamp">> = (props) => (
  <RestroomWorld cam={boothCam(1)} {...props} />
);

export const Booth2: React.FC<Pick<RestroomProps, "lamp">> = (props) => (
  <RestroomWorld cam={boothCam(2)} {...props} />
);

export const Booth3: React.FC<{ lamp?: number; doorOpen?: boolean }> = ({
  doorOpen = false,
  ...props
}) => <RestroomWorld cam={boothCam(3)} booth3Open={doorOpen} {...props} />;
