import React from "react";
import { smooth } from "../characters/svg";
import {
  Blur,
  camera,
  Clip,
  FloorTiles,
  Lamp,
  Radiator,
  Scene,
  Txt,
  Vignette,
} from "./kit";

// Looking straight at the corridor wall with the teachers' toilet door in the middle.
const WALL = 520;
const CEILING = 320;
const PAINT_TOP = 150;
const STAND_Z = 1300 / 3;
const cam = camera({ f: 1300, eye: 150, horizon: 510 });

/** Floor line and scale 87 cm in front of the wall (where Stepan guards the door). */
export const CORRIDOR_FLOOR_Y = Math.round(cam.floorY(STAND_Z));
export const CORRIDOR_PX_PER_CM = 3;
/** Screen x of the middle of the teachers' toilet door. */
export const CORRIDOR_DOOR_X = 960;

const DOOR = { x0: -45, x1: 45, top: 205 };
const c = {
  paint: "#7f9db0",
  paintShade: "#5f7d91",
  white: "#e9e5d7",
  ceiling: "#eceae1",
  door: "#e4dfcf",
  doorShade: "#bdb6a2",
  casing: "#d2ccb9",
};

export type CorridorProps = {
  /** Teachers' toilet door open (swung into the toilet). */
  doorOpen?: boolean;
  /** The class register sticks out from under the door (Stepan slides it in). */
  registerUnderDoor?: boolean;
};

const Door: React.FC<{ open: boolean; register: boolean }> = ({
  open,
  register,
}) => {
  const { x0, x1, top } = DOOR;
  const z = WALL;
  return (
    <g>
      {/* casing */}
      <Blur r={6}>
        <path
          d={cam.front(x0 - 10, x1 + 10, 0, top + 10, z)}
          fill="#000"
          opacity={0.25}
        />
      </Blur>
      <path
        d={cam.front(x0 - 8, x1 + 8, 0, top + 8, z - 1.5)}
        fill={c.casing}
      />
      <path
        d={cam.front(x0 - 8, x0 - 6.5, 0, top + 8, z - 1.6)}
        fill="#fff"
        opacity={0.4}
      />
      {open ? (
        <g>
          {/* inside the teachers' toilet: warm light, pink tiles and a fluffy rug */}
          <path d={cam.front(x0, x1, 0, top, z - 0.5)} fill="#f3dcd2" />
          <Clip d={cam.front(x0, x1, 0, top, z - 0.5)}>
            <path d={cam.front(x0, x1, 0, top, z + 220)} fill="#f1d8cf" />
            <path
              d={Array.from(
                { length: 12 },
                (_, i) =>
                  `M ${cam.p([x0, i * 20, z + 220]).join(" ")} L ${cam.p([x1, i * 20, z + 220]).join(" ")}`,
              ).join(" ")}
              stroke="#dcbcb0"
              strokeWidth={1}
            />
            <path d={cam.flat(0, x0, x1, z, z + 220)} fill="#d9c7b8" />
            <path d={cam.ring(5, 0.5, z + 160, 30, 22)} fill="#9fc7c2" />
            <Blur r={10}>
              <path
                d={cam.front(x0 - 10, x0 + 25, 0, top, z + 10)}
                fill="#000"
                opacity={0.25}
              />
              <path
                d={cam.front(x0 + 30, x1, 120, top, z + 200)}
                fill="#fff6dc"
                opacity={0.6}
              />
            </Blur>
            {/* the door swung inside against the left reveal */}
            <path
              d={cam.quad([
                [x0, 0, z],
                [x0 + 10, 0, z + 85],
                [x0 + 10, top, z + 85],
                [x0, top, z],
              ])}
              fill={c.doorShade}
            />
          </Clip>
        </g>
      ) : (
        <g>
          <path d={cam.front(x0, x1, 1.5, top, z - 2)} fill={c.door} />
          <Clip d={cam.front(x0, x1, 1.5, top, z - 2)}>
            <Blur r={10}>
              <path
                d={cam.front(x0, x1, 0, 50, z - 2)}
                fill={c.doorShade}
                opacity={0.6}
              />
              <path
                d={cam.front(x0 + 8, x0 + 22, 60, top - 10, z - 2)}
                fill="#fff"
                opacity={0.5}
              />
              <path
                d={cam.front(x1 - 12, x1, 0, top, z - 2)}
                fill={c.doorShade}
                opacity={0.4}
              />
            </Blur>
          </Clip>
          {/* panel mouldings */}
          <path
            d={cam.front(x0 + 9, x1 - 9, 112, top - 12, z - 2.1)}
            fill="none"
            stroke={c.doorShade}
            strokeWidth={1.4}
          />
          <path
            d={cam.front(x0 + 9, x1 - 9, 14, 96, z - 2.1)}
            fill="none"
            stroke={c.doorShade}
            strokeWidth={1.4}
          />
          {/* light from the toilet leaking through the gap under the door */}
          <path d={cam.front(x0 + 1, x1 - 1, 0, 1.5, z - 1.9)} fill="#fff3c8" />
          <Blur r={5}>
            <path
              d={cam.flat(0.1, x0 + 4, x1 - 4, z - 14, z - 2)}
              fill="#fff3c8"
              opacity={0.5}
            />
          </Blur>
          {/* handle and lock */}
          <g transform={cam.at(x1 - 9, 100, z - 2.5)}>
            <rect x={-2} y={-8} width={4} height={18} rx={1} fill="#b8a776" />
            <rect
              x={-8}
              y={-1.6}
              width={9}
              height={2.6}
              rx={1.2}
              fill="#cbb984"
            />
            <circle cx={0} cy={6} r={1} fill="#4a3f2a" />
            <rect
              x={-1.2}
              y={-7}
              width={0.8}
              height={16}
              fill="#fff"
              opacity={0.5}
            />
          </g>
          {/* WC pictogram and the stern sign */}
          <g transform={cam.at(0, 186, z - 2.3)}>
            <rect
              x={-11}
              y={-1}
              width={22}
              height={14}
              rx={1.5}
              fill="#2f5d8a"
            />
            <Txt x={0} y={9.6} size={9} weight={800} fill="#f4f6f8">
              WC
            </Txt>
          </g>
          <g transform={cam.at(0, 160, z - 2.3)}>
            <rect
              x={-30}
              y={0.8}
              width={60}
              height={22}
              fill="#000"
              opacity={0.2}
            />
            <rect x={-30} y={0} width={60} height={22} rx={1} fill="#f7f4ea" />
            <rect
              x={-28}
              y={2}
              width={56}
              height={18}
              fill="none"
              stroke="#b3261e"
              strokeWidth={0.8}
            />
            <Txt x={0} y={10} size={6.6} weight={800} fill="#b3261e">
              ТОЛЬКО ДЛЯ
            </Txt>
            <Txt x={0} y={17.6} size={6.6} weight={800} fill="#b3261e">
              УЧИТЕЛЕЙ
            </Txt>
          </g>
          {register ? (
            <g>
              {/* the register lying flat, half under the door */}
              <path
                d={cam.quad([
                  [-14, 0.3, z - 2],
                  [12, 0.3, z - 2],
                  [12, 0.3, z - 26],
                  [-14, 0.3, z - 26],
                ])}
                fill="#7b2430"
              />
              <path d={cam.front(-14, 12, 0, 0.8, z - 26)} fill="#efe9d8" />
            </g>
          ) : null}
        </g>
      )}
    </g>
  );
};

const Bench: React.FC<{ x0: number; x1: number }> = ({ x0, x1 }) => {
  const z0 = WALL - 38;
  const seat = 45;
  return (
    <g>
      <Blur r={8}>
        <path d={cam.flat(0, x0, x1, z0, WALL)} fill="#000" opacity={0.3} />
      </Blur>
      {[x0 + 8, x1 - 12].map((x) => (
        <g key={x}>
          <path d={cam.front(x, x + 4, 0, 90, WALL - 5)} fill="#4f5355" />
          <path d={cam.front(x, x + 4, 0, seat, z0 + 4)} fill="#5e6366" />
        </g>
      ))}
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={cam.flat(seat, x0, x1, z0 + i * 12.5, z0 + i * 12.5 + 11)}
          fill="#b07a46"
        />
      ))}
      <path d={cam.front(x0, x1, seat - 3, seat, z0)} fill="#8a5a30" />
      {[0, 1].map((i) => (
        <path
          key={i}
          d={cam.front(x0, x1, 62 + i * 14, 72 + i * 14, WALL - 7)}
          fill="#a8723f"
        />
      ))}
    </g>
  );
};

const Stand: React.FC<{
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  color: string;
  kind: "photos" | "table";
}> = ({ x, y, w, h, title, color, kind }) => (
  <g transform={cam.at(x, y, WALL - 1)}>
    <rect x={-w / 2 + 1} y={1} width={w} height={h} fill="#000" opacity={0.2} />
    <rect
      x={-w / 2}
      y={0}
      width={w}
      height={h}
      fill="#f6f3ea"
      stroke="#9b8f78"
      strokeWidth={1}
    />
    <rect x={-w / 2} y={0} width={w} height={11} fill={color} />
    <Txt x={0} y={8} size={6.4} weight={800} fill="#fff">
      {title}
    </Txt>
    {kind === "photos"
      ? Array.from({ length: 6 }, (_, i) => {
          const px = -w / 2 + 5 + (i % 3) * ((w - 10) / 3);
          const py = 16 + Math.floor(i / 3) * ((h - 20) / 2);
          const pw = (w - 10) / 3 - 4;
          const ph = (h - 20) / 2 - 5;
          return (
            <g key={i}>
              <rect
                x={px}
                y={py}
                width={pw}
                height={ph}
                fill={["#9fb8c9", "#c9b38f", "#a9c49a"][i % 3]}
              />
              <circle
                cx={px + pw / 2}
                cy={py + ph * 0.45}
                r={ph * 0.18}
                fill="#e3c3a5"
              />
              <rect
                x={px + pw * 0.25}
                y={py + ph * 0.62}
                width={pw * 0.5}
                height={ph * 0.38}
                fill="#3d4a5c"
              />
            </g>
          );
        })
      : Array.from({ length: 8 }, (_, i) => (
          <g key={i}>
            <rect
              x={-w / 2 + 4}
              y={15 + i * ((h - 18) / 8)}
              width={w - 8}
              height={(h - 18) / 8 - 1}
              fill={i % 2 ? "#eef1f4" : "#dfe6ec"}
            />
            <Txt
              x={-w / 2 + 6}
              y={15 + i * ((h - 18) / 8) + 4.6}
              size={3.6}
              fill="#2a3440"
              anchor="start"
            >
              {`${i + 1} урок`}
            </Txt>
            <Txt
              x={w / 2 - 6}
              y={15 + i * ((h - 18) / 8) + 4.6}
              size={3.6}
              fill="#2a3440"
              anchor="end"
            >
              {
                [
                  "8:30–9:15",
                  "9:25–10:10",
                  "10:30–11:15",
                  "11:35–12:20",
                  "12:30–13:15",
                  "13:25–14:10",
                  "14:20–15:05",
                  "15:15–16:00",
                ][i]
              }
            </Txt>
          </g>
        ))}
  </g>
);

const Ficus: React.FC<{ x: number; z: number }> = ({ x, z }) => (
  <g transform={cam.at(x, 0, z)}>
    <ellipse cx={0} cy={0} rx={22} ry={4} fill="#000" opacity={0.25} />
    <path d="M -16 0 L -19 -34 L 19 -34 L 16 0 Z" fill="#7a4a2c" />
    <rect x={-21} y={-38} width={42} height={5} rx={1.5} fill="#8d5a36" />
    <path d="M 6 -34 L 9 0 L 16 0 L 19 -34 Z" fill="#000" opacity={0.18} />
    <path
      d="M 0 -36 C -2 -60 3 -80 -1 -110"
      stroke="#6b4a30"
      strokeWidth={3}
      fill="none"
    />
    {[
      [-14, -62, -30],
      [12, -70, 30],
      [-12, -84, -40],
      [14, -92, 35],
      [-6, -104, -20],
      [8, -112, 20],
      [-16, -100, -50],
      [18, -80, 50],
      [0, -122, 0],
    ].map(([lx, ly, a]) => (
      <path
        key={`${lx}${ly}`}
        d={smooth([
          [0, 0],
          [6, -4],
          [14, 0],
          [6, 4],
        ])}
        transform={`translate(${lx > 0 ? 0 : 0} ${ly}) rotate(${a}) scale(${lx > 0 ? 1.4 : -1.4} 1.4)`}
        fill={Math.abs(lx) > 13 ? "#3f6b34" : "#4f8040"}
      />
    ))}
  </g>
);

const Extinguisher: React.FC<{ x: number }> = ({ x }) => (
  <g transform={cam.at(x, 120, WALL - 8)}>
    <rect x={-6} y={-2} width={12} height={3} fill="#3a3a3a" />
    <rect x={-6} y={0} width={12} height={46} rx={5} fill="#c8302c" />
    <rect x={-4.6} y={4} width={2.4} height={38} fill="#fff" opacity={0.3} />
    <rect x={-5} y={18} width={10} height={12} fill="#f4efe0" />
    <path
      d="M 0 -2 L 0 -8 L 8 -8 L 10 -4"
      stroke="#222"
      strokeWidth={2}
      fill="none"
    />
    <path
      d="M 6 2 C 12 10 12 24 8 34"
      stroke="#222"
      strokeWidth={1.6}
      fill="none"
    />
  </g>
);

const Slogan: React.FC = () => (
  <g transform={cam.at(-230, 285, WALL - 0.6)}>
    <rect x={-96} y={1} width={192} height={24} fill="#000" opacity={0.15} />
    <rect x={-96} y={0} width={192} height={24} fill="#f7f4ea" />
    <rect x={-96} y={0} width={192} height={3} fill="#b3261e" />
    <rect x={-96} y={21} width={192} height={3} fill="#b3261e" />
    <Txt x={0} y={17} size={13} weight={800} fill="#b3261e" spacing={1}>
      ЗНАНИЕ — СИЛА!
    </Txt>
  </g>
);

/** The electric school bell above the door. */
const Bell: React.FC<{ x: number; y: number }> = ({ x, y }) => (
  <g transform={cam.at(x, y, WALL - 4)}>
    <path d="M 0 -30 L 0 -10" stroke="#5a5a5a" strokeWidth={1} />
    <path d="M 0 -60 L 0 -30" stroke="#d6d2c4" strokeWidth={2} />
    <rect x={-6} y={-10} width={12} height={8} rx={1} fill="#3a3a3a" />
    <circle cx={0} cy={6} r={10} fill="#c8302c" />
    <circle cx={-3} cy={3} r={3.5} fill="#e8675c" />
    <circle cx={0} cy={6} r={2} fill="#7a1a16" />
  </g>
);

export const Corridor: React.FC<CorridorProps> = ({
  doorOpen = false,
  registerUnderDoor = false,
}) => {
  const left = -420;
  const right = 420;
  const z0 = 400;
  return (
    <Scene bg="#e9e5d7">
      <path d={cam.flat(CEILING, left, right, z0, WALL)} fill={c.ceiling} />
      <path
        d={cam.front(left, right, PAINT_TOP, CEILING, WALL)}
        fill={c.white}
      />
      <path d={cam.front(left, right, 0, PAINT_TOP, WALL)} fill={c.paint} />
      <path
        d={cam.front(left, right, PAINT_TOP - 1, PAINT_TOP + 1.5, WALL - 0.2)}
        fill="#4f6d81"
      />
      {/* light on the wall from the windows behind the camera */}
      <Blur r={60}>
        {[-300, -40, 220].map((x) => (
          <path
            key={x}
            d={cam.front(x, x + 150, 40, 260, WALL - 0.3)}
            fill="#fffbe8"
            opacity={0.28}
          />
        ))}
        <path
          d={cam.front(left, right, 260, CEILING, WALL - 0.3)}
          fill="#a5a08c"
          opacity={0.25}
        />
      </Blur>
      {/* scuffs at shoe and bag height */}
      <Blur r={4}>
        {[
          [-250, 22],
          [-170, 35],
          [120, 18],
          [260, 30],
          [330, 60],
        ].map(([x, y]) => (
          <path
            key={x}
            d={cam.front(x, x + 14, y, y + 3, WALL - 0.3)}
            fill="#3e4a52"
            opacity={0.35}
          />
        ))}
      </Blur>
      <FloorTiles
        cam={cam}
        x0={left}
        x1={right}
        z0={z0 - 60}
        z1={WALL}
        size={40}
        fill="#b4a990"
        alt="#9c917a"
        grout="#857a64"
      />
      <Blur r={20}>
        <path
          d={cam.flat(0, left, right, WALL - 30, WALL)}
          fill="#3a3326"
          opacity={0.3}
        />
        <path
          d={cam.flat(0, -150, 150, 360, 470)}
          fill="#fffbe8"
          opacity={0.2}
        />
      </Blur>
      {/* skirting */}
      <path d={cam.front(left, right, 0, 8, WALL - 0.5)} fill="#4d5f6a" />
      <Stand
        x={-230}
        y={200}
        w={90}
        h={62}
        title="РАСПИСАНИЕ ЗВОНКОВ"
        color="#2f5d8a"
        kind="table"
      />
      <Stand
        x={220}
        y={205}
        w={110}
        h={70}
        title="НАША ШКОЛЬНАЯ ЖИЗНЬ"
        color="#b3261e"
        kind="photos"
      />
      <Bench x0={-300} x1={-150} />
      <Extinguisher x={-105} />
      {/* radiator with its riser pipes */}
      {[146, 250].map((x) => (
        <path
          key={x}
          d={cam.front(x, x + 3, 0, CEILING, WALL - 2)}
          fill="#dcd8cb"
        />
      ))}
      <Radiator cam={cam} x={150} z={WALL} fins={12} />
      <path d={cam.front(146, 150, 60, 63, WALL - 3)} fill="#d2cec0" />
      <path d={cam.front(246, 250, 20, 23, WALL - 3)} fill="#d2cec0" />
      <Slogan />
      <Bell x={70} y={250} />
      <Door open={doorOpen} register={registerUnderDoor} />
      <Ficus x={340} z={WALL - 30} />
      {/* ceiling lamps running along the corridor */}
      {[-260, 0, 260].map((x) => (
        <Lamp
          key={x}
          cam={cam}
          x={x}
          y={CEILING}
          z={470}
          along="x"
          length={120}
        />
      ))}
      <Vignette strength={0.35} />
    </Scene>
  );
};
