import React from "react";
import { Still } from "remotion";
import { Egor, EGOR_HEIGHT_CM } from "../Egor";
import { Stepan, STEPAN_HEIGHT_CM } from "../Stepan";
import { View } from "../svg";
import { TurnaroundSheet } from "./TurnaroundSheet";

const EGOR_VIEWS: View[] = ["front", "threeQuarter", "side", "back"];
const STEPAN_VIEWS: View[] = ["front", "threeQuarter", "side", "back"];

const EgorTurnaround: React.FC = () => (
  <TurnaroundSheet
    name="ЕГОР"
    heightCm={EGOR_HEIGHT_CM}
    views={EGOR_VIEWS}
    guides={[
      { label: "подбородок", y: -789 },
      { label: "плечи", y: -750 },
      { label: "пояс", y: -470 },
      { label: "колени", y: -250 },
    ]}
    renderView={(view, scale) => <Egor view={view} scale={scale} />}
  />
);

const StepanTurnaround: React.FC = () => (
  <TurnaroundSheet
    name="СТЕПАН"
    heightCm={STEPAN_HEIGHT_CM}
    views={STEPAN_VIEWS}
    guides={[
      { label: "подбородок", y: -721 },
      { label: "плечи", y: -686 },
      { label: "пояс", y: -424 },
      { label: "колени", y: -230 },
    ]}
    renderView={(view, scale) => <Stepan view={view} scale={scale} />}
  />
);

/** Registers the character turnaround stills in Remotion Studio. */
export const TurnaroundStills: React.FC = () => (
  <>
    <Still
      id="Turnaround-Egor"
      component={EgorTurnaround}
      width={1920}
      height={1080}
    />
    <Still
      id="Turnaround-Stepan"
      component={StepanTurnaround}
      width={1920}
      height={1080}
    />
  </>
);
