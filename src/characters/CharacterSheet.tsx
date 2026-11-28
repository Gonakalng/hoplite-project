import React from "react";
import { AbsoluteFill } from "remotion";
import { fontFamily } from "../fonts";
import { OUTLINE, PX_PER_CM } from "./Character";
import { Egor, egorLook } from "./Egor";
import { Stepan, stepanLook } from "./Stepan";

const SCALE = 0.8;
const FLOOR_Y = 950;
const EGOR_X = 772;
const STEPAN_X = 1148;

const headTopY = (heightCm: number) => FLOOR_Y - heightCm * PX_PER_CM * SCALE;

const Card: React.FC<{
  left: number;
  name: string;
  role: string;
  accent: string;
  traits: string[];
}> = ({ left, name, role, accent, traits }) => (
  <div
    style={{
      position: "absolute",
      left,
      top: 330,
      width: 440,
      boxSizing: "border-box",
      padding: "34px 36px 38px",
      borderRadius: 30,
      border: `7px solid ${OUTLINE}`,
      backgroundColor: "#fffdf6",
      color: OUTLINE,
    }}
  >
    <div style={{ fontSize: 78, fontWeight: 800, lineHeight: 1 }}>{name}</div>
    <div
      style={{
        display: "inline-block",
        marginTop: 16,
        padding: "6px 18px",
        borderRadius: 999,
        backgroundColor: accent,
        color: "#ffffff",
        fontSize: 30,
        fontWeight: 800,
      }}
    >
      {role}
    </div>
    <ul
      style={{
        margin: "26px 0 0",
        paddingLeft: 30,
        fontSize: 32,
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

const HeightMark: React.FC<{
  heightCm: number;
  label: string;
  align: "left" | "right";
}> = ({ heightCm, label, align }) => (
  <div
    style={{
      position: "absolute",
      left: 588,
      width: 1208,
      top: headTopY(heightCm),
      borderTop: `5px dashed ${OUTLINE}`,
      opacity: 0.55,
    }}
  >
    <div
      style={{
        position: "absolute",
        [align]: 0,
        bottom: 10,
        fontSize: 30,
        fontWeight: 800,
        color: OUTLINE,
      }}
    >
      {label}
    </div>
  </div>
);

export const CharacterSheet: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#f4ecd8", fontFamily }}>
      {/* School corridor: painted wall panel and floor */}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 560,
          height: FLOOR_Y - 560,
          backgroundColor: "#a8cfae",
          borderTop: "10px solid #7fae88",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: FLOOR_Y,
          bottom: 0,
          backgroundColor: "#d2b48c",
          borderTop: `7px solid ${OUTLINE}`,
        }}
      />

      <div
        style={{
          position: "absolute",
          left: 124,
          top: 56,
          fontSize: 46,
          fontWeight: 800,
          letterSpacing: 3,
          color: OUTLINE,
        }}
      >
        ЕГОР ДЕЛАЕТ · ПЕРСОНАЖИ
      </div>

      <HeightMark
        heightCm={egorLook.heightCm}
        label={`≈ ${egorLook.heightCm} см`}
        align="right"
      />
      <HeightMark
        heightCm={stepanLook.heightCm}
        label={`${stepanLook.heightCm} см`}
        align="right"
      />

      {[EGOR_X, STEPAN_X].map((x) => (
        <div
          key={x}
          style={{
            position: "absolute",
            left: x - 150,
            top: FLOOR_Y - 8,
            width: 300,
            height: 34,
            borderRadius: "50%",
            backgroundColor: "rgba(0, 0, 0, 0.18)",
          }}
        />
      ))}

      <div
        style={{
          position: "absolute",
          left: EGOR_X,
          bottom: 1080 - FLOOR_Y - 6 * SCALE,
          translate: "-50% 0",
        }}
      >
        <Egor scale={SCALE} />
      </div>
      <div
        style={{
          position: "absolute",
          left: STEPAN_X,
          bottom: 1080 - FLOOR_Y - 6 * SCALE,
          translate: "-50% 0",
        }}
      >
        <Stepan scale={SCALE} />
      </div>

      <Card
        left={124}
        name="ЕГОР"
        role="главный герой"
        accent="#2f6fd6"
        traits={[
          "высокий, ≈185 см",
          "русые волосы средней длины",
          "кепка набекрень",
          "вечно влипает в истории",
        ]}
      />
      <Card
        left={1356}
        name="СТЕПАН"
        role="подстрекатель"
        accent="#c0392b"
        traits={[
          "рост 170 см",
          "чёрные волосы",
          "наглая ухмылка",
          "хулиган с пластырем",
        ]}
      />
    </AbsoluteFill>
  );
};
