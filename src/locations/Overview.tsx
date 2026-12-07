import React from "react";
import { AbsoluteFill } from "remotion";
import { fontFamily } from "../fonts";
import { Classroom } from "./Classroom";
import { Corridor } from "./Corridor";
import { Booth1, Booth2, Booth3, Restroom } from "./Restroom";
import { TeacherToilet } from "./TeacherToilet";

const THUMB_W = 438;
const THUMB_H = (THUMB_W * 9) / 16;

const cards: { title: string; note: string; view: React.ReactNode }[] = [
  {
    title: "Класс",
    note: "Сцены 1–2. Доска, парты, журнал на столе учителя.",
    view: <Classroom />,
  },
  {
    title: "Класс — журнал пропал",
    note: "Сцена 6. Тот же класс, на столе учителя пусто.",
    view: <Classroom registerOnDesk={false} />,
  },
  {
    title: "Коридор",
    note: "Сцена 4. Дверь «Только для учителей», Степан на стрёме.",
    view: <Corridor />,
  },
  {
    title: "Учительский туалет",
    note: "Сцена 5. Мыло, освежитель, орхидея… а бумаги нет.",
    view: <TeacherToilet registerProgress={0.55} />,
  },
  {
    title: "Туалет для мальчиков",
    note: "Сцена 3. Три кабинки, мигающая лампа, кафель.",
    view: <Restroom />,
  },
  {
    title: "Кабинка 1",
    note: "Двери нет совсем — только вырванные петли.",
    view: <Booth1 />,
  },
  {
    title: "Кабинка 2",
    note: "Всё мокрое: лужи на полу и на сиденье.",
    view: <Booth2 />,
  },
  {
    title: "Кабинка 3",
    note: "«НЕ СМЫТО С 2019 ГОДА». Мухи и вонь.",
    view: <Booth3 />,
  },
];

/** All locations on one sheet with Russian labels. */
export const LocationsOverview: React.FC = () => (
  <AbsoluteFill
    style={{
      background: "linear-gradient(180deg, #efebe2 0%, #e2dccf 100%)",
      fontFamily,
      padding: "52px 56px",
      color: "#26231f",
    }}
  >
    <div style={{ fontSize: 46, fontWeight: 800, letterSpacing: 1 }}>
      ЕГОР ДЕЛАЕТ{" "}
      <span style={{ color: "#6f685c", fontWeight: 500 }}>· локации</span>
    </div>
    <div
      style={{
        marginTop: 60,
        display: "grid",
        gridTemplateColumns: `repeat(4, ${THUMB_W}px)`,
        columnGap: 18,
        rowGap: 70,
      }}
    >
      {cards.map((card, i) => (
        <div key={card.title}>
          <div
            style={{
              width: THUMB_W,
              height: THUMB_H,
              borderRadius: 14,
              overflow: "hidden",
              boxShadow: "0 10px 24px rgba(40, 30, 20, 0.22)",
            }}
          >
            {card.view}
          </div>
          <div
            style={{
              marginTop: 16,
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                background: i === 3 ? "#7b2430" : "#26231f",
                color: "#fff",
                fontSize: 19,
                fontWeight: 800,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              {i + 1}
            </div>
            <div style={{ fontSize: 27, fontWeight: 800 }}>{card.title}</div>
          </div>
          <div
            style={{
              marginTop: 8,
              fontSize: 20,
              lineHeight: 1.3,
              color: "#5c564b",
              paddingRight: 10,
            }}
          >
            {card.note}
          </div>
        </div>
      ))}
    </div>
  </AbsoluteFill>
);
