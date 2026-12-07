import React from "react";
import { AbsoluteFill } from "remotion";
import { fontFamily } from "../fonts";
import { Egor, EGOR_HEIGHT_CM } from "./Egor";
import { Stepan, STEPAN_HEIGHT_CM } from "./Stepan";
import { PX_PER_CM } from "./svg";

const INK = "#24211d";
const MUTED = "#6f675c";
const FLOOR_Y = 1000;
const SCALE = 0.9;
const EGOR_X = 765;
const STEPAN_X = 1155;

const crownY = (heightCm: number) => FLOOR_Y - heightCm * PX_PER_CM * SCALE;

// Matches the default box of <Figure>: 230 units either side, 80 above the head.
const BodyAt: React.FC<{
  x: number;
  heightCm: number;
  children: React.ReactNode;
}> = ({ x, heightCm, children }) => (
  <div
    style={{
      position: "absolute",
      left: x - 230 * SCALE,
      top: FLOOR_Y - (heightCm * PX_PER_CM + 80) * SCALE,
    }}
  >
    {children}
  </div>
);

const Card: React.FC<{
  left: number;
  name: string;
  role: string;
  accent: string;
  traits: string[];
  portrait: React.ReactNode;
}> = ({ left, name, role, accent, traits, portrait }) => (
  <div style={{ position: "absolute", left, top: 120, width: 400, color: INK }}>
    <div
      style={{
        height: 362,
        borderRadius: 24,
        overflow: "hidden",
        background: "linear-gradient(180deg, #e2dbcf 0%, #c7bdae 100%)",
        boxShadow: "0 18px 40px rgba(40, 30, 20, 0.18)",
      }}
    >
      {portrait}
    </div>
    <div
      style={{ marginTop: 26, fontSize: 64, fontWeight: 800, lineHeight: 1 }}
    >
      {name}
    </div>
    <div
      style={{
        display: "inline-block",
        marginTop: 14,
        padding: "6px 16px",
        borderRadius: 999,
        backgroundColor: accent,
        color: "#ffffff",
        fontSize: 26,
        fontWeight: 800,
      }}
    >
      {role}
    </div>
    <ul
      style={{
        margin: "20px 0 0",
        paddingLeft: 26,
        fontSize: 25,
        fontWeight: 500,
        lineHeight: 1.45,
      }}
    >
      {traits.map((trait) => (
        <li key={trait}>{trait}</li>
      ))}
    </ul>
  </div>
);

const HeightMark: React.FC<{ heightCm: number }> = ({ heightCm }) => (
  <div
    style={{
      position: "absolute",
      left: 560,
      width: 820,
      top: crownY(heightCm),
      borderTop: `3px dashed ${MUTED}`,
      opacity: 0.6,
    }}
  >
    <div
      style={{
        position: "absolute",
        right: 0,
        bottom: 6,
        fontSize: 24,
        fontWeight: 800,
        color: MUTED,
      }}
    >
      {heightCm} см
    </div>
  </div>
);

export const CharacterSheet: React.FC = () => {
  return (
    <AbsoluteFill
      style={{
        background: "linear-gradient(180deg, #efeae1 0%, #ddd5c8 100%)",
        fontFamily,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: FLOOR_Y,
          bottom: 0,
          background: "linear-gradient(180deg, #cbc2b3 0%, #bfb5a5 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 70,
          top: 44,
          fontSize: 40,
          fontWeight: 800,
          letterSpacing: 2,
          color: INK,
        }}
      >
        ЕГОР ДЕЛАЕТ
        <span style={{ fontWeight: 500, color: MUTED }}> · персонажи</span>
      </div>

      <HeightMark heightCm={EGOR_HEIGHT_CM} />
      <HeightMark heightCm={STEPAN_HEIGHT_CM} />

      <BodyAt x={EGOR_X} heightCm={EGOR_HEIGHT_CM}>
        <Egor scale={SCALE} />
      </BodyAt>
      <BodyAt x={STEPAN_X} heightCm={STEPAN_HEIGHT_CM}>
        <Stepan scale={SCALE} />
      </BodyAt>

      <Card
        left={70}
        name="ЕГОР"
        role="главный герой"
        accent="#c8302f"
        portrait={
          <Egor
            scale={400 / 254}
            crop={{ x: -117, y: -967, width: 254, height: 230 }}
          />
        }
        traits={[
          "рост ≈185 см",
          "русые волосы средней длины",
          "кепка Blackhawks набок",
          "бомбер, футболка, джинсы",
        ]}
      />
      <Card
        left={1450}
        name="СТЕПАН"
        role="подстрекатель"
        accent="#2b2b33"
        portrait={
          <Stepan
            scale={400 / 254}
            crop={{ x: -127, y: -885, width: 254, height: 230 }}
          />
        }
        traits={[
          "рост 170 см",
          "чёрный короткий кроп, фейд",
          "прищур, ухмылка, шрам",
          "спортивка, руки в карманах",
        ]}
      />
    </AbsoluteFill>
  );
};
