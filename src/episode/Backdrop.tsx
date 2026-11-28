import React from "react";
import { AbsoluteFill } from "remotion";
import {
  Booth1,
  Booth2,
  Booth3,
  Classroom,
  Corridor,
  TeacherToilet,
  Restroom,
} from "../locations";
import { LocationId } from "./script";

/** The set behind a shot. */
export const Backdrop: React.FC<{
  location: LocationId;
  /** The class register has disappeared from the teacher's desk. */
  registerGone?: boolean;
}> = ({ location, registerGone = false }) => (
  <AbsoluteFill>
    {location === "classroom" ? (
      <Classroom registerOnDesk={!registerGone} />
    ) : location === "corridor" ? (
      <Corridor />
    ) : location === "restroom" ? (
      <Restroom />
    ) : location === "booth1" ? (
      <Booth1 />
    ) : location === "booth2" ? (
      <Booth2 />
    ) : location === "booth3" ? (
      <Booth3 />
    ) : (
      <TeacherToilet />
    )}
  </AbsoluteFill>
);
