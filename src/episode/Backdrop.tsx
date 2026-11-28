import React from "react";
import { AbsoluteFill } from "remotion";
import { LocationId } from "./script";

const LABELS: Record<LocationId, string> = {
  classroom: "Класс",
  corridor: "Коридор",
  restroom: "Школьный туалет",
  booth1: "Кабинка 1",
  booth2: "Кабинка 2",
  booth3: "Кабинка 3",
  teacherToilet: "Учительский туалет",
};

/** Background for a shot; replaced by the location artwork once it exists. */
export const Backdrop: React.FC<{ location: LocationId }> = ({ location }) => (
  <AbsoluteFill
    style={{
      background: "linear-gradient(180deg, #3b4a45 0%, #1f2725 100%)",
      justifyContent: "center",
      alignItems: "center",
      color: "rgba(255,255,255,0.25)",
      fontSize: 90,
      fontWeight: 800,
    }}
  >
    {LABELS[location]}
  </AbsoluteFill>
);
