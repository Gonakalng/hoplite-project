import React from "react";
import { poly, smooth } from "../characters/svg";
import { RegisterFlat } from "./fixtures";
import {
  Blur,
  camera,
  Clip,
  Lamp,
  Rough,
  Scene,
  Txt,
  V3,
  Vignette,
} from "./kit";

// View from the back of the classroom down the left aisle toward the blackboard.
// Windows are on the left, as in every Russian classroom.
const ROOM = { left: -280, right: 280, front: 680, ceiling: 320 };
const PAINT_TOP = 150;
const STAND_Z = 400;
const cam = camera({ f: 1200, eye: 150, horizon: 500, x: -97.5 });

/** Floor line and scale in the aisle between the second and third rows. */
export const CLASSROOM_FLOOR_Y = Math.round(cam.floorY(STAND_Z));
export const CLASSROOM_PX_PER_CM = cam.s(STAND_Z);
/** Screen x of the left aisle (where the camera looks along). */
export const CLASSROOM_AISLE_X = 960;

const c = {
  paint: "#8fae9f",
  paintShade: "#6f8f80",
  paintSide: "#9cb9aa",
  white: "#ece7d8",
  whiteSide: "#f2eee2",
  ceiling: "#efece2",
  floor: "#8a4b36",
  floorLine: "#6a3626",
  board: "#2f4a3d",
  boardWing: "#36533f",
  frame: "#8a5a36",
  desk: "#c9b48a",
  deskEdge: "#9e8862",
  deskFrame: "#5a6b73",
  chair: "#b28457",
  chairShade: "#8a5f3a",
  chalk: "#eef0e6",
};

export type ClassroomProps = {
  /** The class register (классный журнал) lies on the teacher's desk. */
  registerOnDesk?: boolean;
  /** Date chalked on the board. */
  date?: string;
};

const Walls: React.FC = () => {
  const { left, right, front, ceiling } = ROOM;
  const z0 = 40;
  return (
    <g>
      <path d={cam.flat(ceiling, left, right, z0, front)} fill={c.ceiling} />
      <path d={cam.side(left, 0, PAINT_TOP, z0, front)} fill={c.paintSide} />
      <path
        d={cam.side(left, PAINT_TOP, ceiling, z0, front)}
        fill={c.whiteSide}
      />
      <path d={cam.side(right, 0, PAINT_TOP, z0, front)} fill={c.paintShade} />
      <path d={cam.side(right, PAINT_TOP, ceiling, z0, front)} fill="#dcd6c4" />
      <path d={cam.front(left, right, 0, PAINT_TOP, front)} fill={c.paint} />
      <path
        d={cam.front(left, right, PAINT_TOP, ceiling, front)}
        fill={c.white}
      />
      {/* thin painted border between the green and the whitewash */}
      <path
        d={cam.front(left, right, PAINT_TOP, PAINT_TOP + 2, front - 0.1)}
        fill="#5f7f70"
      />
      <path
        d={cam.side(left + 0.1, PAINT_TOP, PAINT_TOP + 2, z0, front)}
        fill="#5f7f70"
      />
      <path
        d={cam.side(right - 0.1, PAINT_TOP, PAINT_TOP + 2, z0, front)}
        fill="#5f7f70"
      />
      {/* painted floorboards running toward the board */}
      <path d={cam.flat(0, left, right, z0, front)} fill={c.floor} />
      <path
        d={Array.from({ length: 41 }, (_, i) => left + i * 14)
          .map((x) => poly([cam.p([x, 0, 160]), cam.p([x, 0, front])], false))
          .join(" ")}
        stroke={c.floorLine}
        strokeWidth={1.4}
        opacity={0.7}
      />
      {/* skirting */}
      <path d={cam.front(left, right, 0, 8, front - 0.2)} fill="#6a3a2a" />
      <path d={cam.side(left + 0.2, 0, 8, z0, front)} fill="#7a4532" />
      <path d={cam.side(right - 0.2, 0, 8, z0, front)} fill="#5a3022" />
      {/* worn paint down the aisles */}
      <Blur r={18}>
        <path
          d={cam.flat(0, -125, -70, 200, front - 40)}
          fill="#b57a5a"
          opacity={0.35}
        />
        <path
          d={cam.flat(0, 70, 125, 300, front - 40)}
          fill="#b57a5a"
          opacity={0.3}
        />
        <path
          d={cam.flat(0, -200, 120, front - 120, front)}
          fill="#b57a5a"
          opacity={0.25}
        />
      </Blur>
      {/* corner shading */}
      <Blur r={40}>
        <path
          d={cam.front(right - 40, right, 0, ceiling, front - 0.3)}
          fill="#2a3a34"
          opacity={0.25}
        />
        <path
          d={cam.flat(ceiling - 0.2, left, right, front - 60, front)}
          fill="#8a8574"
          opacity={0.25}
        />
        <path
          d={cam.side(right - 0.3, 0, ceiling, 450, front)}
          fill="#2a3a34"
          opacity={0.25}
        />
      </Blur>
    </g>
  );
};

const Window: React.FC<{ z0: number; z1: number }> = ({ z0, z1 }) => {
  const x = ROOM.left;
  const depth = 26;
  const sill = 88;
  const top = 292;
  const zm = (z0 + z1) / 2;
  const glassX = x - depth + 6;
  const glass = cam.side(glassX, sill, top, z0, z1);
  const s = cam.s(zm);
  const at = (y: number, z: number) => cam.p([glassX - 0.1, y, z]);
  const birch = (z: number, w: number) =>
    poly([
      at(sill, z - w),
      at(sill, z + w),
      at(top, z + w * 0.6),
      at(top, z - w * 0.6),
    ]);
  return (
    <g>
      {/* reveal: far jamb faces the camera, head seen from below */}
      <path d={cam.front(x - depth, x, sill, top, z1)} fill="#e7e2d3" />
      <path d={cam.flat(top, x - depth, x, z0, z1)} fill="#d7d1c0" />
      <path d={glass} fill="#c9d5dc" />
      <Clip d={glass}>
        {/* grey November sky, a birch and the school across the yard */}
        <path
          d={cam.side(glassX - 0.1, sill + 110, top, z0, z1)}
          fill="#dfe6ea"
        />
        <path
          d={poly([
            at(sill, z0),
            at(sill + 70, z0),
            at(sill + 90, zm),
            at(sill + 70, z1),
            at(sill, z1),
          ])}
          fill="#b9a99a"
        />
        {Array.from({ length: 6 }, (_, i) => (
          <path
            key={i}
            d={cam.side(
              glassX - 0.2,
              sill + 20 + (i % 3) * 22,
              sill + 32 + (i % 3) * 22,
              z0 + 12 + Math.floor(i / 3) * 50,
              z0 + 30 + Math.floor(i / 3) * 50,
            )}
            fill="#8fa3ad"
          />
        ))}
        <path d={birch(z0 + (z1 - z0) * 0.7, 3)} fill="#f2f0ea" />
        <path
          d={[0.35, 0.55, 0.75]
            .map((k) =>
              poly(
                [
                  at(sill + 140 + k * 60, z0 + (z1 - z0) * 0.7),
                  at(sill + 175 + k * 40, z0 + (z1 - z0) * (0.45 + k * 0.4)),
                ],
                false,
              ),
            )
            .join(" ")}
          stroke="#5a4a40"
          strokeWidth={s * 0.8}
          fill="none"
        />
        <Blur r={s * 10}>
          <path
            d={cam.side(glassX - 0.3, sill, top, z0, zm)}
            fill="#fff"
            opacity={0.35}
          />
        </Blur>
      </Clip>
      {/* white wooden frame */}
      {[z0 + 3, zm, z1 - 3].map((z) => (
        <path
          key={z}
          d={cam.side(glassX - 0.5, sill, top, z - 3, z + 3)}
          fill="#f4f2ea"
        />
      ))}
      <path d={cam.side(glassX - 0.5, sill, sill + 6, z0, z1)} fill="#f4f2ea" />
      <path d={cam.side(glassX - 0.5, top - 6, top, z0, z1)} fill="#f4f2ea" />
      <path d={cam.side(glassX - 0.5, 225, 230, z0, z1)} fill="#f4f2ea" />
      {/* fortochka (small vent pane) open a crack */}
      <path
        d={cam.side(glassX - 2, 236, top - 8, zm + 4, z1 - 8)}
        fill="#c3d0d7"
        stroke="#f4f2ea"
        strokeWidth={s * 2}
        opacity={0.9}
      />
      {/* sill */}
      <path
        d={cam.flat(sill, x - depth, x + 22, z0 - 4, z1 + 4)}
        fill="#f3f1ea"
      />
      <path
        d={cam.front(x - depth, x + 22, sill - 3, sill, z0 - 4)}
        fill="#d6d2c6"
      />
      <path
        d={cam.side(x + 22, sill - 3, sill, z0 - 4, z1 + 4)}
        fill="#dedad0"
      />
      {/* tulle */}
      <path
        d={cam.side(x + 4, sill + 4, top + 6, z0 - 10, z0 + 22)}
        fill="#ffffff"
        opacity={0.45}
      />
      <path
        d={cam.side(x + 4, sill + 4, top + 6, z1 - 22, z1 + 10)}
        fill="#ffffff"
        opacity={0.45}
      />
      <path
        d={[z0 - 4, z0 + 4, z0 + 12, z0 + 18, z1 - 16, z1 - 8, z1, z1 + 6]
          .map((z) =>
            poly(
              [cam.p([x + 4, sill + 6, z]), cam.p([x + 4, top + 4, z])],
              false,
            ),
          )
          .join(" ")}
        stroke="#ffffff"
        strokeWidth={s * 0.9}
        opacity={0.7}
      />
      {/* curtain rail */}
      <path
        d={cam.side(x + 6, top + 6, top + 9, z0 - 30, z1 + 30)}
        fill="#9a8f7c"
      />
    </g>
  );
};

/** Radiator along the left wall under a window. */
const SideRadiator: React.FC<{ z0: number; z1: number }> = ({ z0, z1 }) => {
  const x = ROOM.left + 8;
  const fins = Math.floor((z1 - z0) / 8);
  return (
    <g>
      <path
        d={cam.side(ROOM.left + 0.3, 10, 74, z0 - 3, z1 + 3)}
        fill="#3d5148"
        opacity={0.25}
      />
      {Array.from({ length: fins }, (_, i) => {
        const za = z0 + i * 8;
        return (
          <g key={i}>
            <path
              d={cam.front(ROOM.left, x, 14, 70, za + 7.4)}
              fill="#d9d5c8"
            />
            <path d={cam.side(x, 14, 70, za + 0.6, za + 7.4)} fill="#efebdf" />
            <path
              d={cam.side(x + 0.1, 14, 70, za + 5.6, za + 7.4)}
              fill="#000"
              opacity={0.12}
            />
          </g>
        );
      })}
    </g>
  );
};

/** Billboard plant on a window sill, drawn in cm. */
const Plant: React.FC<{
  x: number;
  y: number;
  z: number;
  kind: "geranium" | "spider";
}> = ({ x, y, z, kind }) => (
  <g transform={cam.at(x, y, z)}>
    <ellipse cx={0} cy={0} rx={10} ry={2} fill="#000" opacity={0.2} />
    <path d="M -7 0 L -8.5 -13 L 8.5 -13 L 7 0 Z" fill="#b5653f" />
    <rect x={-9.5} y={-15} width={19} height={3} rx={1} fill="#c97a50" />
    <path d="M 2 -13 L 3.5 0 L 7 0 L 8.5 -13 Z" fill="#000" opacity={0.15} />
    {kind === "geranium" ? (
      <g>
        {[
          [-8, -22, 7],
          [6, -24, 7],
          [-2, -30, 7],
          [9, -16, 5],
          [-10, -16, 5],
        ].map(([lx, ly, r]) => (
          <circle key={`${lx}${ly}`} cx={lx} cy={ly} r={r} fill="#4f7d3b" />
        ))}
        {[
          [-4, -36],
          [5, -33],
          [-9, -29],
        ].map(([fx, fy]) => (
          <g key={fx}>
            <circle cx={fx} cy={fy} r={3.4} fill="#d23b3b" />
            <circle cx={fx - 1} cy={fy - 1} r={1.4} fill="#f06a5a" />
          </g>
        ))}
        <circle cx={-6} cy={-25} r={2.5} fill="#6f9a52" />
      </g>
    ) : (
      <g fill="none" strokeLinecap="round">
        {[-28, -18, -8, 4, 14, 24, 32, -36].map((dx, i) => (
          <path
            key={dx}
            d={`M 0 -14 Q ${dx * 0.4} ${-30 - (i % 3) * 6} ${dx} ${-8 - (i % 2) * 10}`}
            stroke={i % 2 ? "#6e9a45" : "#8fb85a"}
            strokeWidth={2}
          />
        ))}
        {[-10, 0, 10].map((dx) => (
          <path
            key={dx}
            d={`M 0 -14 Q ${dx * 0.3} -34 ${dx} -36`}
            stroke="#9ec46a"
            strokeWidth={2.2}
          />
        ))}
      </g>
    )}
  </g>
);

const Blackboard: React.FC<{ date: string }> = ({ date }) => {
  const z = ROOM.front - 0.5;
  const y0 = 85;
  const y1 = 205;
  return (
    <g>
      <Blur r={6}>
        <path
          d={cam.front(-158, 158, y0 - 8, y1 + 4, z + 0.2)}
          fill="#000"
          opacity={0.3}
        />
      </Blur>
      {/* side wings with the maths grid */}
      <path d={cam.front(-156, -92, y0, y1, z)} fill={c.frame} />
      <path d={cam.front(92, 156, y0, y1, z)} fill={c.frame} />
      <path
        d={cam.front(-153, -94, y0 + 3, y1 - 3, z - 0.1)}
        fill={c.boardWing}
      />
      <path
        d={cam.front(94, 153, y0 + 3, y1 - 3, z - 0.1)}
        fill={c.boardWing}
      />
      <path
        d={[
          ...Array.from({ length: 11 }, (_, i) =>
            poly(
              [
                cam.p([96 + i * 5.5, y0 + 4, z - 0.2]),
                cam.p([96 + i * 5.5, y1 - 4, z - 0.2]),
              ],
              false,
            ),
          ),
          ...Array.from({ length: 21 }, (_, i) =>
            poly(
              [
                cam.p([95, y0 + 6 + i * 5.5, z - 0.2]),
                cam.p([152, y0 + 6 + i * 5.5, z - 0.2]),
              ],
              false,
            ),
          ),
        ].join(" ")}
        stroke="#7f9a86"
        strokeWidth={0.6}
        opacity={0.6}
      />
      <path d={cam.front(-92, 92, y0 - 2, y1 + 2, z - 0.1)} fill={c.frame} />
      <path d={cam.front(-89, 89, y0 + 1, y1 - 1, z - 0.2)} fill={c.board} />
      {/* old chalk wiped with a wet rag */}
      <Blur r={10}>
        <path
          d={cam.front(-80, -20, y0 + 20, y0 + 50, z - 0.3)}
          fill="#a9b8ac"
          opacity={0.25}
        />
        <path
          d={cam.front(20, 80, y0 + 10, y0 + 40, z - 0.3)}
          fill="#a9b8ac"
          opacity={0.18}
        />
        <path
          d={cam.front(-120, -100, y0 + 40, y1 - 20, z - 0.3)}
          fill="#a9b8ac"
          opacity={0.2}
        />
      </Blur>
      <g transform={cam.at(0, y1, z - 0.3)}>
        <Rough scale={0.35} seed={4}>
          <Txt x={84} y={12} size={8} fill={c.chalk} anchor="end">
            {date}
          </Txt>
          <Txt x={0} y={30} size={11} fill={c.chalk}>
            Классная работа
          </Txt>
          <Txt
            x={-70}
            y={52}
            size={7.5}
            fill={c.chalk}
            anchor="start"
            opacity={0.95}
          >
            x² − 5x + 6 = 0
          </Txt>
          <Txt
            x={-70}
            y={66}
            size={7.5}
            fill={c.chalk}
            anchor="start"
            opacity={0.95}
          >
            D = 25 − 24 = 1
          </Txt>
          <Txt
            x={-70}
            y={80}
            size={7.5}
            fill={c.chalk}
            anchor="start"
            opacity={0.95}
          >
            x₁ = 3, x₂ = 2
          </Txt>
          <Txt x={-124} y={40} size={6} fill={c.chalk} opacity={0.9}>
            Дежурные:
          </Txt>
          <Txt x={-124} y={50} size={5.5} fill={c.chalk} opacity={0.9}>
            Егор
          </Txt>
          <Txt x={-124} y={59} size={5.5} fill={c.chalk} opacity={0.9}>
            Степан
          </Txt>
        </Rough>
      </g>
      {/* chalk tray with a stub and a rag */}
      <path d={cam.flat(y0 - 2, -92, 92, z - 9, z)} fill="#9c6c45" />
      <path d={cam.front(-92, 92, y0 - 4, y0 - 2, z - 9)} fill="#6e4528" />
      <path d={cam.front(30, 40, y0 - 2, y0 + 0.5, z - 6)} fill="#f4f4ee" />
      <path d={cam.front(-60, -42, y0 - 2, y0 + 1.5, z - 5)} fill="#8a8172" />
    </g>
  );
};

const Portrait: React.FC = () => (
  <g transform={cam.at(0, 268, ROOM.front - 0.5)}>
    <ellipse cx={1.5} cy={1.5} rx={21} ry={27} fill="#000" opacity={0.25} />
    <ellipse cx={0} cy={0} rx={21} ry={27} fill="#a87b3e" />
    <ellipse cx={0} cy={0} rx={18} ry={24} fill="#cdb98f" />
    {/* a bearded classic writer in a dark coat */}
    <path
      d="M -16 18 C -12 8 -6 6 0 6 C 6 6 12 8 16 18 L 16 24 L -16 24 Z"
      fill="#2f2b28"
    />
    <ellipse cx={0} cy={-6} rx={7.5} ry={9} fill="#d9b28f" />
    <path
      d={smooth([
        [-8, -6],
        [-9, 4],
        [-5, 12],
        [0, 15],
        [5, 12],
        [9, 4],
        [8, -6],
        [5, -1],
        [0, 1],
        [-5, -1],
      ])}
      fill="#8f8a82"
    />
    <path
      d="M -8 -9 C -8 -16 -4 -17 0 -17 C 4 -17 8 -16 8 -9 C 6 -13 -6 -13 -8 -9 Z"
      fill="#7d776e"
    />
    <path
      d="M -3.5 -6 L -1.5 -6 M 1.5 -6 L 3.5 -6"
      stroke="#3a3028"
      strokeWidth={0.8}
    />
    <ellipse
      cx={0}
      cy={0}
      rx={18}
      ry={24}
      fill="none"
      stroke="#7a5528"
      strokeWidth={1}
    />
  </g>
);

const Clock: React.FC = () => (
  <g transform={cam.at(-215, 225, ROOM.front - 0.5)}>
    <circle cx={1} cy={1} r={14} fill="#000" opacity={0.2} />
    <circle r={14} fill="#f5f3ea" stroke="#2f2f2f" strokeWidth={1.6} />
    {Array.from({ length: 12 }, (_, i) => (
      <rect
        key={i}
        x={-0.5}
        y={-12.5}
        width={1}
        height={2.6}
        fill="#333"
        transform={`rotate(${i * 30})`}
      />
    ))}
    <path
      d="M 0 0 L 0 -9"
      stroke="#222"
      strokeWidth={1.2}
      transform="rotate(300)"
    />
    <path
      d="M 0 0 L 0 -11.5"
      stroke="#222"
      strokeWidth={0.8}
      transform="rotate(54)"
    />
    <circle r={1} fill="#b3261e" />
  </g>
);

const Cupboard: React.FC = () => {
  const x0 = 170;
  const x1 = 272;
  const z1 = ROOM.front;
  const z0 = z1 - 45;
  return (
    <g>
      <path d={cam.side(x0, 0, 200, z0, z1)} fill="#a07446" />
      <path d={cam.front(x0, x1, 0, 200, z0)} fill="#b9895a" />
      <path
        d={cam.front(x0 + 3, x1 - 3, 105, 196, z0 - 0.1)}
        fill="#cfe0e3"
        opacity={0.6}
      />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <path
            d={cam.front(x0 + 3, x1 - 3, 130 + i * 30, 132 + i * 30, z0 - 0.2)}
            fill="#8d6238"
          />
          {Array.from({ length: 9 }, (_, k) => (
            <path
              key={k}
              d={cam.front(
                x0 + 6 + k * 10,
                x0 + 13 + k * 10,
                108 + i * 30 + (k % 3) * 2,
                130 + i * 30,
                z0 - 0.3,
              )}
              fill={
                ["#7b2430", "#2f5d8a", "#4f7d3b", "#c9a227", "#6b4a8a"][
                  (k + i) % 5
                ]
              }
              opacity={0.85}
            />
          ))}
        </g>
      ))}
      <path
        d={cam.front(x0 + 3, (x0 + x1) / 2 - 1, 6, 100, z0 - 0.2)}
        fill="#c39466"
      />
      <path
        d={cam.front((x0 + x1) / 2 + 1, x1 - 3, 6, 100, z0 - 0.2)}
        fill="#c39466"
      />
      <path
        d={cam.front((x0 + x1) / 2 - 5, (x0 + x1) / 2 - 3, 50, 60, z0 - 0.3)}
        fill="#5a4a3a"
      />
      <path
        d={cam.front((x0 + x1) / 2 + 3, (x0 + x1) / 2 + 5, 50, 60, z0 - 0.3)}
        fill="#5a4a3a"
      />
      {/* a globe on top */}
      <g transform={cam.at((x0 + x1) / 2, 200, z0 + 20)}>
        <rect x={-6} y={-3} width={12} height={3} fill="#5a4a3a" />
        <rect x={-1} y={-10} width={2} height={8} fill="#5a4a3a" />
        <circle cx={0} cy={-22} r={13} fill="#5b8fb5" />
        <path
          d="M -8 -30 C -2 -32 2 -28 0 -24 C -3 -20 -9 -22 -10 -26 Z M 3 -18 C 8 -20 11 -14 7 -11 C 4 -10 2 -14 3 -18 Z"
          fill="#8bb56a"
        />
        <path
          d="M -13 -22 A 13 13 0 0 1 13 -22"
          stroke="#c9a227"
          strokeWidth={1}
          fill="none"
        />
      </g>
    </g>
  );
};

const NoticeBoard: React.FC = () => (
  <g transform={cam.at(-225, 200, ROOM.front - 0.5)}>
    <rect x={-44} y={0} width={88} height={62} fill="#7a5530" />
    <rect x={-42} y={2} width={84} height={58} fill="#c7a77b" />
    <rect x={-40} y={4} width={80} height={11} fill="#b3261e" />
    <Txt x={0} y={12.5} size={7} weight={800} fill="#f4efe0">
      КЛАССНЫЙ УГОЛОК
    </Txt>
    {[
      [-36, 19, 24, 18, "#f2efe6"],
      [-8, 19, 20, 26, "#e9f1f5"],
      [16, 19, 22, 16, "#fff6d8"],
      [-36, 40, 30, 16, "#f6e7e2"],
      [16, 38, 22, 18, "#f2efe6"],
    ].map(([x, y, w, h, fill]) => (
      <g key={`${x}${y}`}>
        <rect
          x={x as number}
          y={y as number}
          width={w as number}
          height={h as number}
          fill={fill as string}
        />
        {Array.from({ length: Math.floor((h as number) / 4) }, (_, i) => (
          <rect
            key={i}
            x={(x as number) + 2}
            y={(y as number) + 3 + i * 4}
            width={(w as number) - 6 - (i % 2) * 4}
            height={0.8}
            fill="#9a958a"
          />
        ))}
      </g>
    ))}
  </g>
);

const Desk: React.FC<{
  x0: number;
  z0: number;
  w?: number;
  things?: number;
}> = ({ x0, z0, w = 120, things = 0 }) => {
  const x1 = x0 + w;
  const z1 = z0 + 50;
  const top = 76;
  const s = cam.s(z0 + 25);
  const leg = (x: number, z: number) =>
    cam.front(x - 1.5, x + 1.5, 0, top - 3, z);
  return (
    <g>
      <Blur r={s * 4}>
        <path
          d={cam.flat(0, x0 + 4, x1 - 4, z0 + 4, z1 - 2)}
          fill="#2a140c"
          opacity={0.35}
        />
      </Blur>
      {/* far legs, modesty panel facing the board, near legs */}
      <path d={leg(x0 + 4, z1 - 4)} fill={c.deskFrame} />
      <path d={leg(x1 - 4, z1 - 4)} fill={c.deskFrame} />
      <path d={cam.front(x0 + 3, x1 - 3, 40, top - 3, z1 - 3)} fill="#7f6c4f" />
      <path d={cam.flat(58, x0 + 3, x1 - 3, z0 + 8, z1 - 3)} fill="#6f5d44" />
      <path d={cam.front(x0 + 3, x1 - 3, 56, 58, z0 + 8)} fill="#56472f" />
      {cam.x < x0 ? (
        <path d={cam.side(x0 + 3, 4, 7, z0 + 4, z1 - 4)} fill={c.deskFrame} />
      ) : null}
      {cam.x > x1 ? (
        <path d={cam.side(x1 - 3, 4, 7, z0 + 4, z1 - 4)} fill={c.deskFrame} />
      ) : null}
      <path d={leg(x0 + 4, z0 + 4)} fill={c.deskFrame} />
      <path d={leg(x1 - 4, z0 + 4)} fill={c.deskFrame} />
      <path
        d={cam.front(x0 + 3.4, x0 + 4, 0, top - 3, z0 + 3.9)}
        fill="#fff"
        opacity={0.25}
      />
      <path
        d={cam.front(x1 - 4.6, x1 - 4, 0, top - 3, z0 + 3.9)}
        fill="#fff"
        opacity={0.25}
      />
      {/* top */}
      <path d={cam.front(x0, x1, top - 3, top, z0)} fill={c.deskEdge} />
      {cam.x < x0 ? (
        <path d={cam.side(x0, top - 3, top, z0, z1)} fill={c.deskEdge} />
      ) : null}
      {cam.x > x1 ? (
        <path d={cam.side(x1, top - 3, top, z0, z1)} fill={c.deskEdge} />
      ) : null}
      <path d={cam.flat(top, x0, x1, z0, z1)} fill={c.desk} />
      <Clip d={cam.flat(top, x0, x1, z0, z1)}>
        <Blur r={s * 6}>
          <path
            d={cam.flat(top, x0 - 20, x0 + 30, z0 - 10, z1 + 10)}
            fill="#fffbe8"
            opacity={0.35}
          />
        </Blur>
      </Clip>
      {things & 1 ? (
        <>
          <path
            d={cam.flat(top + 0.6, x0 + 12, x0 + 33, z0 + 14, z0 + 42)}
            fill="#2f5d8a"
          />
          <path
            d={cam.flat(top + 1.2, x0 + 14, x0 + 34, z0 + 16, z0 + 40)}
            fill="#f2efe6"
          />
        </>
      ) : null}
      {things & 2 ? (
        <>
          <path
            d={cam.flat(top + 0.6, x1 - 40, x1 - 14, z0 + 10, z0 + 30)}
            fill="#f2efe6"
          />
          <path
            d={cam.flat(top + 0.7, x1 - 40, x1 - 27, z0 + 10, z0 + 30)}
            fill="#e9e4d6"
          />
          <path
            d={cam.flat(top + 0.9, x1 - 50, x1 - 46, z0 + 8, z0 + 36)}
            fill="#c9302c"
          />
        </>
      ) : null}
      {things & 4 ? (
        <path
          d={cam.flat(top + 2, x0 + 50, x0 + 72, z0 + 20, z0 + 26)}
          fill="#6b4a8a"
        />
      ) : null}
    </g>
  );
};

const Chair: React.FC<{ x: number; z: number; bag?: string }> = ({
  x,
  z,
  bag,
}) => {
  const s = cam.s(z);
  const leg = (lx: number, lz: number) =>
    cam.front(lx - 1.2, lx + 1.2, 0, 44, lz);
  const zb = z + 2;
  return (
    <g>
      <Blur r={s * 3}>
        <path
          d={cam.flat(0, x - 18, x + 18, z, z + 36)}
          fill="#2a140c"
          opacity={0.3}
        />
      </Blur>
      <path d={leg(x - 16, z + 34)} fill={c.deskFrame} />
      <path d={leg(x + 16, z + 34)} fill={c.deskFrame} />
      <path d={cam.flat(44, x - 19, x + 19, z + 2, z + 37)} fill={c.chair} />
      <path d={cam.front(x - 19, x + 19, 42, 44, z + 2)} fill={c.chairShade} />
      <path d={leg(x - 16, z + 3)} fill={c.deskFrame} />
      <path d={leg(x + 16, z + 3)} fill={c.deskFrame} />
      {/* back rest on two tubes */}
      <path d={cam.front(x - 16.5, x - 14.5, 44, 66, zb)} fill={c.deskFrame} />
      <path d={cam.front(x + 14.5, x + 16.5, 44, 66, zb)} fill={c.deskFrame} />
      <path
        d={cam.front(x - 19, x + 19, 62, 82, zb - 0.5)}
        fill={c.chairShade}
      />
      <path d={cam.front(x - 19, x + 19, 80, 82, zb - 0.6)} fill={c.chair} />
      {bag ? (
        <g transform={cam.at(x - 4, 80, zb - 2)}>
          <path
            d={smooth([
              [-12, 2],
              [-13, 18],
              [-11, 30],
              [0, 33],
              [11, 30],
              [13, 18],
              [12, 2],
              [0, -1],
            ])}
            fill={bag}
          />
          <path
            d={smooth([
              [-9, 16],
              [-9, 27],
              [0, 29],
              [9, 27],
              [9, 16],
              [0, 15],
            ])}
            fill="#000"
            opacity={0.18}
          />
          <path
            d="M -6 2 C -6 -6 6 -6 6 2"
            stroke="#222"
            strokeWidth={1.6}
            fill="none"
          />
          <rect
            x={-7}
            y={6}
            width={14}
            height={1.4}
            fill="#e8e4d6"
            opacity={0.7}
          />
        </g>
      ) : null}
    </g>
  );
};

const TeacherDesk: React.FC<{ register: boolean }> = ({ register }) => {
  const x0 = -175;
  const x1 = -45;
  const z0 = 585;
  const z1 = 650;
  const top = 77;
  return (
    <g>
      <Blur r={8}>
        <path
          d={cam.flat(0, x0, x1 + 10, z0, z1 + 10)}
          fill="#2a140c"
          opacity={0.4}
        />
      </Blur>
      {/* pedestal desk: front panel facing the class */}
      <path d={cam.side(x1, 0, top - 4, z0, z1)} fill="#7d532f" />
      <path d={cam.front(x0, x1, 0, top - 4, z0)} fill={c.frame} />
      <path
        d={cam.front(x0 + 4, x0 + 40, 4, top - 8, z0 - 0.1)}
        fill="#9d6a40"
      />
      <path
        d={cam.front(x1 - 40, x1 - 4, 4, top - 8, z0 - 0.1)}
        fill="#9d6a40"
      />
      <Blur r={6}>
        <path
          d={cam.front(x0, x1, 0, 30, z0 - 0.2)}
          fill="#3a2214"
          opacity={0.4}
        />
      </Blur>
      <path
        d={cam.front(x0 - 2, x1 + 2, top - 4, top, z0 - 2)}
        fill="#6e4528"
      />
      <path d={cam.flat(top, x0 - 2, x1 + 2, z0 - 2, z1)} fill="#a5754a" />
      <path
        d={cam.flat(top + 0.1, x0 + 10, x0 + 70, z0 + 8, z1 - 8)}
        fill="#3f6150"
        opacity={0.85}
      />
      {/* notebooks to check, pen cup */}
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={cam.flat(
            top + 0.6 + i * 0.6,
            x1 - 38 + i * 0.6,
            x1 - 18 + i * 0.6,
            z0 + 10 - i,
            z0 + 26 - i,
          )}
          fill={i % 2 ? "#e9f1f5" : "#cfe0ec"}
        />
      ))}
      <path
        d={cam.front(x1 - 10, x1 - 4, top, top + 9, z0 + 30)}
        fill="#3a5a8a"
      />
      <path
        d={cam.front(x1 - 9, x1 - 8.4, top + 9, top + 13, z0 + 30)}
        fill="#c9302c"
      />
      <path
        d={cam.front(x1 - 7, x1 - 6.4, top + 9, top + 14, z0 + 30)}
        fill="#2a2a2a"
      />
      {register ? (
        <RegisterFlat
          cam={cam}
          x={x0 + 38}
          y={top + 0.2}
          z={z0 + 30}
          angle={-8}
        />
      ) : null}
    </g>
  );
};

export const Classroom: React.FC<ClassroomProps> = ({
  registerOnDesk = true,
  date = "28 ноября",
}) => {
  const columns = [-255, -60, 135];
  const rows = [470, 370, 270];
  const items: { z: number; x: number; node: React.ReactNode }[] = [];
  const bags = ["#3b5e8c", "#b3261e", "#2b2b33", "#4f7d3b"];
  rows.forEach((z, ri) =>
    columns.forEach((x0, ci) => {
      const k = ri * 3 + ci;
      items.push({
        z: z + 50,
        x: x0 + 60,
        node: <Desk key={`d${k}`} x0={x0} z0={z} things={(k * 5) % 8} />,
      });
      [x0 + 30, x0 + 90].forEach((cx, si) =>
        items.push({
          z: z - 10,
          x: cx,
          node: (
            <Chair
              key={`c${k}${si}`}
              x={cx}
              z={z - 40}
              bag={
                z === 270 && (k + si) % 3 === 0
                  ? bags[(k + si) % bags.length]
                  : undefined
              }
            />
          ),
        }),
      );
    }),
  );
  items.sort(
    (a, b) => b.z - a.z || Math.abs(b.x - cam.x) - Math.abs(a.x - cam.x),
  );
  const lightPatch = (z0: number, z1: number) =>
    cam.quad([
      [ROOM.left, 0, z0 + 40],
      [ROOM.left + 220, 0, z0 + 120],
      [ROOM.left + 220, 0, z1 + 120],
      [ROOM.left, 0, z1 + 40],
    ] as V3[]);
  return (
    <Scene bg="#efece2">
      <Walls />
      {/* daylight from the windows across the floor */}
      <Blur r={30}>
        <path d={lightPatch(250, 380)} fill="#fff6dc" opacity={0.3} />
        <path d={lightPatch(440, 570)} fill="#fff6dc" opacity={0.3} />
      </Blur>
      <Window z0={250} z1={380} />
      <Window z0={440} z1={570} />
      <SideRadiator z0={270} z1={360} />
      <SideRadiator z0={460} z1={550} />
      <Plant x={-268} y={88} z={300} kind="spider" />
      <Plant x={-268} y={88} z={540} kind="geranium" />
      <Plant x={-268} y={88} z={470} kind="spider" />
      {/* door to the corridor on the right wall */}
      <path d={cam.side(ROOM.right - 0.2, 0, 215, 505, 620)} fill="#c9c2ad" />
      <path d={cam.side(ROOM.right - 0.4, 0, 205, 512, 612)} fill="#b9ab8a" />
      <path d={cam.side(ROOM.right - 0.6, 95, 100, 520, 530)} fill="#7a7468" />
      <Blackboard date={date} />
      <Portrait />
      <Clock />
      <NoticeBoard />
      <Cupboard />
      <TeacherDesk register={registerOnDesk} />
      {/* ceiling lamps in two rows */}
      {[440, 560].map((z) => (
        <React.Fragment key={z}>
          <Lamp
            cam={cam}
            x={-150}
            y={ROOM.ceiling}
            z={z}
            along="z"
            length={110}
          />
          <Lamp
            cam={cam}
            x={100}
            y={ROOM.ceiling}
            z={z}
            along="z"
            length={110}
          />
        </React.Fragment>
      ))}
      {items.map((it) => it.node)}
      <Vignette strength={0.35} />
    </Scene>
  );
};
