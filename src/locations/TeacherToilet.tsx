import React from "react";
import { smooth } from "../characters/svg";
import { Sink, Toilet } from "./fixtures";
import {
  Blur,
  camera,
  Clip,
  FloorTiles,
  FrontTiles,
  Scene,
  SideTiles,
  Txt,
  V3,
  Vignette,
} from "./kit";

// A small, clean single toilet. The door is on the right wall; the toilet faces the camera.
const ROOM = { left: -110, right: 110, back: 380, ceiling: 270 };
const DOOR = { z0: 270, z1: 350, top: 200, gap: 2.5 };
const TOILET_X = 30;
const STAND_Z = 320;
const cam = camera({ f: 1000, eye: 150, horizon: 450 });

/** Floor line and scale just in front of the toilet. */
export const TEACHER_TOILET_FLOOR_Y = Math.round(cam.floorY(STAND_Z));
export const TEACHER_TOILET_PX_PER_CM = cam.s(STAND_Z);
/** Screen x of the toilet's centre line. */
export const TEACHER_TOILET_X = Math.round(cam.p([TOILET_X, 0, STAND_Z])[0]);

const c = {
  tile: "#f2e4d6",
  tileSide: "#efe0d0",
  tileShade: "#e3cfbd",
  grout: "#dcc8b5",
  band: "#7fb3ad",
  floor: "#e0d2bf",
  floorAlt: "#d2c1ab",
  ceiling: "#f6f1e8",
  door: "#f7f5ef",
};

export type TeacherToiletProps = {
  /** 0 = no register, 0..1 = the class register sliding in under the door, 1 = fully inside. */
  registerProgress?: number;
};

const Walls: React.FC = () => {
  const { left, right, back, ceiling } = ROOM;
  const z0 = 60;
  return (
    <g>
      <path d={cam.flat(ceiling, left, right, z0, back)} fill={c.ceiling} />
      <SideTiles
        cam={cam}
        x={left}
        y0={0}
        y1={ceiling}
        z0={z0}
        z1={back}
        size={25}
        fill={c.tileSide}
        grout={c.grout}
      />
      <SideTiles
        cam={cam}
        x={right}
        y0={0}
        y1={ceiling}
        z0={z0}
        z1={back}
        size={25}
        fill={c.tileShade}
        grout={c.grout}
      />
      <FrontTiles
        cam={cam}
        x0={left}
        x1={right}
        y0={0}
        y1={ceiling}
        z={back}
        size={25}
        fill={c.tile}
        grout={c.grout}
        offset={5}
      />
      {/* decorative band */}
      <path d={cam.front(left, right, 118, 124, back - 0.2)} fill={c.band} />
      <path d={cam.side(left + 0.2, 118, 124, z0, back)} fill={c.band} />
      <path d={cam.side(right - 0.2, 118, 124, z0, back)} fill="#6da29c" />
      <FloorTiles
        cam={cam}
        x0={left}
        x1={right}
        z0={z0}
        z1={back}
        size={40}
        fill={c.floor}
        alt={c.floorAlt}
        grout="#c4b29c"
      />
      {/* soft warm light from the ceiling lamp, darker corners */}
      <Blur r={50}>
        <path
          d={cam.front(left, right, 0, 60, back - 0.3)}
          fill="#a98d72"
          opacity={0.25}
        />
        <path
          d={cam.side(left + 0.3, 0, ceiling, 140, back)}
          fill="#a98d72"
          opacity={0.2}
        />
        <path
          d={cam.side(right - 0.3, 0, ceiling, 140, back)}
          fill="#a98d72"
          opacity={0.3}
        />
        <path
          d={cam.flat(0, -60, 80, 250, 370)}
          fill="#fffaf0"
          opacity={0.35}
        />
      </Blur>
    </g>
  );
};

const Mirror: React.FC = () => (
  <g transform={cam.at(-62, 182, ROOM.back - 1)}>
    <rect
      x={-25}
      y={1}
      width={50}
      height={64}
      rx={4}
      fill="#000"
      opacity={0.2}
    />
    <rect x={-25} y={0} width={50} height={64} rx={4} fill="#c9a75e" />
    <rect x={-22} y={3} width={44} height={58} rx={3} fill="#cfe1e6" />
    <path d="M -22 40 L 22 18 L 22 61 L -22 61 Z" fill="#b7cdd3" />
    <path d="M -14 6 L -6 6 L -20 34 L -20 22 Z" fill="#fff" opacity={0.6} />
    <path d="M -2 6 L 2 6 L -20 50 L -20 44 Z" fill="#fff" opacity={0.4} />
  </g>
);

const SinkProps: React.FC = () => (
  <g>
    {/* liquid soap and a little hand cream */}
    <g transform={cam.at(-80, 82, ROOM.back - 8)}>
      <rect x={-3.5} y={-13} width={7} height={13} rx={2} fill="#f3b6c6" />
      <rect x={-1.2} y={-17} width={2.4} height={4} fill="#e9e9e9" />
      <path d="M -1 -17 L 4 -17 L 4 -15.6 L 1 -15.6 Z" fill="#e9e9e9" />
      <rect x={-2.6} y={-11} width={1.4} height={9} fill="#fff" opacity={0.5} />
    </g>
    <g transform={cam.at(-44, 82, ROOM.back - 8)}>
      <ellipse cx={0} cy={-2.5} rx={5} ry={2.5} fill="#9fd0c8" />
      <rect x={-5} y={-5} width={10} height={2.5} fill="#9fd0c8" />
      <ellipse cx={0} cy={-5} rx={5} ry={2} fill="#bfe3dc" />
    </g>
  </g>
);

const Shelf: React.FC = () => (
  <g>
    <path
      d={cam.flat(132, TOILET_X - 30, TOILET_X + 30, ROOM.back - 16, ROOM.back)}
      fill="#f9f8f4"
    />
    <path
      d={cam.front(TOILET_X - 30, TOILET_X + 30, 130, 132, ROOM.back - 16)}
      fill="#d8d4ca"
    />
    <Blur r={4}>
      <path
        d={cam.front(TOILET_X - 28, TOILET_X + 30, 122, 130, ROOM.back - 0.4)}
        fill="#000"
        opacity={0.2}
      />
    </Blur>
    {/* air freshener */}
    <g transform={cam.at(TOILET_X - 18, 132, ROOM.back - 8)}>
      <rect x={-3.6} y={-20} width={7.2} height={20} rx={1.2} fill="#7cc4e0" />
      <rect x={-3.6} y={-14} width={7.2} height={8} fill="#f4f6f8" />
      <Txt x={0} y={-8.6} size={2.2} weight={800} fill="#2f5d8a">
        ЛАНДЫШ
      </Txt>
      <rect x={-3} y={-24} width={6} height={4} rx={1} fill="#e9eef1" />
      <rect
        x={-2.6}
        y={-19}
        width={1.2}
        height={17}
        fill="#fff"
        opacity={0.45}
      />
    </g>
    {/* orchid in a pot */}
    <g transform={cam.at(TOILET_X + 14, 132, ROOM.back - 8)}>
      <path d="M -5 0 L -6 -9 L 6 -9 L 5 0 Z" fill="#f4f1ea" />
      <path d="M 1 -9 L 2 0 L 5 0 L 6 -9 Z" fill="#000" opacity={0.1} />
      <path
        d={smooth([
          [-1, -9],
          [-12, -12],
          [-15, -9],
          [-8, -8],
        ])}
        fill="#3f7a46"
      />
      <path
        d={smooth([
          [1, -9],
          [11, -13],
          [14, -10],
          [7, -8],
        ])}
        fill="#4f8a52"
      />
      <path
        d="M 0 -10 C 1 -22 4 -30 10 -33"
        stroke="#5b6b3a"
        strokeWidth={0.7}
        fill="none"
      />
      {[
        [3, -24],
        [7, -29],
        [11, -32],
      ].map(([fx, fy]) => (
        <g key={fx} transform={`translate(${fx} ${fy})`}>
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse
              key={a}
              cx={0}
              cy={-2}
              rx={1.5}
              ry={2.4}
              fill="#e9a8d0"
              transform={`rotate(${a})`}
            />
          ))}
          <circle r={1} fill="#c2407e" />
        </g>
      ))}
    </g>
  </g>
);

/** Chrome holder with only a bare cardboard tube left on it. */
const EmptyPaperHolder: React.FC = () => (
  <g transform={`${cam.at(TOILET_X + 44, 74, ROOM.back - 0.5)} scale(1.5)`}>
    <rect x={-8} y={-4} width={4} height={8} rx={1} fill="#cfd5d8" />
    <rect x={-6.5} y={-3.5} width={1} height={7} fill="#fff" opacity={0.6} />
    <rect x={-5} y={-1.2} width={14} height={2.4} fill="#c3c9cc" />
    {/* bare tube */}
    <rect x={-3} y={-2.6} width={10} height={5.2} rx={1} fill="#b8885a" />
    <rect x={-3} y={-2.6} width={10} height={1.4} rx={0.6} fill="#d2a679" />
    <path
      d="M -1 2.6 L 0.5 -2.6 M 2 2.6 L 3.5 -2.6 M 5 2.6 L 6.5 -2.6"
      stroke="#9a6d45"
      strokeWidth={0.3}
    />
    {/* one sad torn scrap */}
    <path d="M 2 2.6 L 4.5 2.6 L 4 5 L 3.2 4.2 L 2.6 5.4 Z" fill="#fbfaf6" />
  </g>
);

const TowelRail: React.FC = () => {
  const x = ROOM.left + 4;
  return (
    <g>
      {[150, 120].map((y) => (
        <path
          key={y}
          d={cam.side(x + 2, y - 1.5, y + 1.5, 150, 230)}
          fill="#d6dde0"
        />
      ))}
      <path d={cam.side(x + 3, 95, 151, 160, 205)} fill="#9fc7c2" />
      <path d={cam.side(x + 3.2, 95, 100, 160, 205)} fill="#7fb3ad" />
      <path d={cam.side(x + 3.2, 140, 145, 160, 205)} fill="#7fb3ad" />
      {/* framed seaside print */}
      <path d={cam.side(x, 165, 215, 250, 320)} fill="#c9a75e" />
      <path d={cam.side(x + 0.2, 168, 212, 254, 316)} fill="#a9d2e8" />
      <path d={cam.side(x + 0.4, 168, 185, 254, 316)} fill="#4f8fb8" />
      <path d={cam.side(x + 0.5, 168, 176, 254, 316)} fill="#e9d6a8" />
      <path
        d={cam.quad([
          [x + 0.6, 185, 285],
          [x + 0.6, 200, 293],
          [x + 0.6, 185, 300],
        ] as V3[])}
        fill="#f4f6f8"
      />
    </g>
  );
};

const CeilingLight: React.FC = () => {
  const [lx, ly] = cam.p([0, ROOM.ceiling - 3, 250]);
  return (
    <g>
      <Blur r={60}>
        <ellipse
          cx={lx}
          cy={ly + 30}
          rx={330}
          ry={140}
          fill="#fff6dc"
          opacity={0.45}
        />
      </Blur>
      <path d={cam.ring(0, ROOM.ceiling - 4, 250, 24, 24)} fill="#fffaf0" />
      <path d={cam.ring(0, ROOM.ceiling - 4.2, 250, 18, 18)} fill="#ffffff" />
    </g>
  );
};

/** Right wall with the door; drawn after the register so the wall hides the part still outside. */
const DoorWall: React.FC = () => {
  const x = ROOM.right;
  const { z0, z1, top, gap } = DOOR;
  const zm = (z0 + z1) / 2;
  return (
    <g>
      <path d={cam.side(x, 0, ROOM.ceiling, 60, z0 - 6)} fill={c.tileShade} />
      <path
        d={cam.side(x, 0, ROOM.ceiling, z1 + 6, ROOM.back)}
        fill={c.tileShade}
      />
      <path
        d={cam.side(x, top + 6, ROOM.ceiling, z0 - 6, z1 + 6)}
        fill={c.tileShade}
      />
      <Clip d={cam.side(x, 0, ROOM.ceiling, 60, ROOM.back)}>
        <SideTiles
          cam={cam}
          x={x - 0.01}
          y0={0}
          y1={ROOM.ceiling}
          z0={60}
          z1={ROOM.back}
          size={25}
          fill="none"
          grout={c.grout}
        />
      </Clip>
      <path d={cam.side(x - 0.3, 118, 124, 60, z0 - 6)} fill="#6da29c" />
      <path d={cam.side(x - 0.3, 118, 124, z1 + 6, ROOM.back)} fill="#6da29c" />
      {/* casing and door leaf */}
      <path d={cam.side(x - 0.5, 0, top + 6, z0 - 6, z0)} fill="#f2efe6" />
      <path d={cam.side(x - 0.5, 0, top + 6, z1, z1 + 6)} fill="#e6e2d8" />
      <path d={cam.side(x - 0.5, top, top + 6, z0, z1)} fill="#f2efe6" />
      <path d={cam.side(x - 0.3, gap, top, z0, z1)} fill={c.door} />
      <Clip d={cam.side(x - 0.3, gap, top, z0, z1)}>
        <Blur r={20}>
          <path
            d={cam.side(x - 0.3, gap, 60, z0, z1)}
            fill="#cfc8b6"
            opacity={0.6}
          />
        </Blur>
      </Clip>
      {/* bolt, handle, coat hook */}
      <path d={cam.side(x - 1, 120, 124, z0 + 6, z0 + 16)} fill="#c9b27a" />
      <path d={cam.side(x - 1.2, 118, 126, z0 + 14, z0 + 17)} fill="#b39a62" />
      <path d={cam.side(x - 1, 98, 102, z0 + 6, z0 + 18)} fill="#c9b27a" />
      <path d={cam.side(x - 1, 170, 178, zm - 2, zm + 2)} fill="#c9b27a" />
    </g>
  );
};

export const TeacherToilet: React.FC<TeacherToiletProps> = ({
  registerProgress = 0,
}) => {
  const { z0, z1, gap } = DOOR;
  const zm = (z0 + z1) / 2;
  const regX = ROOM.right + 16 - registerProgress * 52;
  const register: V3[] = [
    [regX - 16, 0, zm - 11],
    [regX + 16, 0, zm - 11],
    [regX + 16, 0, zm + 11],
    [regX - 16, 0, zm + 11],
  ];
  const lift = (pts: V3[], y: number) => pts.map(([x, , z]): V3 => [x, y, z]);
  return (
    <Scene bg={c.ceiling}>
      <Walls />
      {/* bright corridor light behind the gap under the door, spilling onto the floor */}
      <path d={cam.side(ROOM.right + 1, 0, gap + 0.5, z0, z1)} fill="#fff8de" />
      <Blur r={10}>
        <path
          d={cam.quad([
            [ROOM.right, 0, z0 + 4],
            [ROOM.right - 40, 0, z0 - 10],
            [ROOM.right - 40, 0, z1 + 10],
            [ROOM.right, 0, z1 - 4],
          ])}
          fill="#fff8de"
          opacity={0.6}
        />
      </Blur>
      {registerProgress > 0 ? (
        <g>
          <Blur r={3}>
            <path d={cam.quad(register)} fill="#000" opacity={0.35} />
          </Blur>
          <path
            d={cam.quad([
              register[0],
              register[1],
              ...lift([register[1], register[0]], 2),
            ])}
            fill="#efe9d8"
          />
          <path d={cam.quad(lift(register, 2))} fill="#7b2430" />
          <path
            d={cam.quad(
              lift(
                [
                  register[0],
                  [regX - 13, 0, zm - 11],
                  [regX - 13, 0, zm + 11],
                  register[3],
                ],
                2.05,
              ),
            )}
            fill="#5c1822"
          />
        </g>
      ) : null}
      <DoorWall />
      <TowelRail />
      <Mirror />
      <Sink cam={cam} x={-62} wall={ROOM.back} nice />
      <SinkProps />
      <Shelf />
      <EmptyPaperHolder />
      {/* fluffy rug */}
      <path
        d={cam.ring(TOILET_X, 0.4, ROOM.back - 40, 34, 26)}
        fill="#9fc7c2"
      />
      <path
        d={cam.ring(TOILET_X, 0.6, ROOM.back - 40, 30, 22)}
        fill="#b5d6d1"
      />
      <Toilet
        cam={cam}
        x={TOILET_X}
        wall={ROOM.back}
        lid="up"
        cistern="tank"
        nice
      />
      <CeilingLight />
      <Vignette strength={0.3} />
    </Scene>
  );
};
