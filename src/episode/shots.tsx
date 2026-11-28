import React from "react";
import {
  AbsoluteFill,
  Easing,
  Sequence,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { EGOR_HEIGHT_CM } from "../characters/Egor";
import * as FX from "./fx";
import {
  Actor,
  addShake,
  Bg,
  Camera,
  closeUp,
  cue,
  endOf,
  shakeAt,
  span,
  tween,
  Vec,
} from "./stage";
import { TimedLine, TimedShot } from "./timeline";

// One component per shot: where the camera is, who stands where, and which gag
// fires on which word. Timings follow the voiceover, so re-recording a line
// moves its gags with it.

export type Director = React.FC<{ shot: TimedShot }>;

const NO_LINE: TimedLine = {
  id: "",
  speaker: "narrator",
  text: "",
  voiceover: null,
  from: 0,
  durationInFrames: 30,
};

const linesOf = (shot: TimedShot) => (id: string) =>
  shot.lines.find((line) => line.id === id) ?? NO_LINE;

// Close-ups: 11 px per cm makes a head about 300 px tall. Both boys share one
// floor, so Stepan stays 15 cm shorter than Egor.
const CLOSE = 11;
const closeFloor = (crownY: number, pxPerCm = CLOSE) =>
  closeUp(crownY, EGOR_HEIGHT_CM, pxPerCm);

const S1: Director = ({ shot }) => {
  const frame = useCurrentFrame();
  const line = linesOf(shot);
  const nar = line("s1-01");
  const egor = line("s1-02");
  const cutlet = cue(nar, "котлет", 0.6);
  const urgent = cue(nar, "срочно", 0.9);
  const intro = frame < nar.from;
  const quake = addShake(
    shakeAt(frame, urgent, 34, 16),
    shakeAt(frame, egor.from, 14, 8),
  );
  const tremble = frame > urgent ? Math.sin(frame * 2.1) * 3 : 0;
  const [label = "", value = ""] = (shot.onScreen ?? "")
    .split(":")
    .map((part) => part.trim());

  return (
    <AbsoluteFill>
      <Camera
        zoom={
          intro
            ? tween(frame, 0, nar.from, 1.03, 1.12)
            : tween(frame, nar.from, endOf(egor), 1.5, 1.66)
        }
        fx={intro ? 960 : 900}
        fy={intro ? 560 : 470}
        blur={intro ? 0 : 5}
        shake={quake}
      >
        <Bg name="classroom" />
      </Camera>
      {intro ? (
        <FX.TitleSting
          title="ЕГОР ДЕЛАЕТ"
          subtitle="серия 1 · школьный туалет"
        />
      ) : (
        <>
          <Actor
            who="egor"
            x={700}
            floorY={closeFloor(240)}
            pxPerCm={CLOSE}
            talk={egor}
            dx={quake[0] * 1.4 + tremble}
            dy={quake[1]}
            scale={tween(frame, egor.from - 8, egor.from + 8, 1, 1.14)}
          />
          <FX.Desk />
        </>
      )}
      <Sequence from={nar.from + 4} durationInFrames={62}>
        <FX.NameTag text="ЕГОР" note="главный герой" x={1240} y={330} />
      </Sequence>
      <Sequence from={cutlet} durationInFrames={span(cutlet, urgent + 4)}>
        <FX.CutletInset x={1420} y={380} />
      </Sequence>
      <Sequence from={urgent}>
        <FX.ThreatMeter
          x={1440}
          y={330}
          label={`${label}:`}
          value={value}
          valueAt={Math.max(12, egor.from - urgent + 14)}
        />
        <FX.Sweat x={700} y={330} />
      </Sequence>
      <FX.Tint
        color="#d11f1f"
        opacity={
          frame >= urgent ? 0.28 * Math.max(0, 1 - (frame - urgent) / 22) : 0
        }
      />
    </AbsoluteFill>
  );
};

const S2: Director = ({ shot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const line = linesOf(shot);
  const nar = line("s2-01");
  const offer = line("s2-02");
  const egor = line("s2-03");
  const taunt = line("s2-04");
  const enter = cue(nar, "степан", 0.2);
  const slide = spring({
    frame: frame - enter,
    fps,
    config: { damping: 13, stiffness: 120 },
  });
  const insult = cue(taunt, "ссыкло", 0);
  const jab = shakeAt(frame, insult, 16, 10);
  const lean =
    tween(frame, insult, insult + 6, 0, 1) -
    tween(frame, insult + 18, insult + 28, 0, 1);
  const leave = tween(
    frame,
    endOf(taunt) + 2,
    endOf(taunt) + 16,
    0,
    1,
    Easing.in(Easing.cubic),
  );
  const freeze = frame >= enter + 12 && frame < offer.from - 4;
  const pan =
    tween(frame, offer.from - 6, offer.from + 6, 0, 1) -
    tween(frame, egor.from - 6, egor.from + 6, 0, 2) +
    tween(frame, taunt.from - 6, taunt.from + 6, 0, 2);

  return (
    <AbsoluteFill>
      <AbsoluteFill
        style={{
          filter: freeze ? "grayscale(0.85) contrast(1.15)" : undefined,
        }}
      >
        <Camera zoom={1.55} fx={900 + pan * 60} fy={470} blur={5} shake={jab}>
          <Bg name="classroom" />
        </Camera>
        <Actor
          who="egor"
          view="threeQuarter"
          x={590}
          floorY={closeFloor(230)}
          pxPerCm={CLOSE}
          talk={egor}
          dx={-lean * 40 - leave * 1300 + jab[0]}
          rotate={-lean * 3}
        />
        <Actor
          who="stepan"
          view="threeQuarter"
          flip
          x={1340}
          floorY={closeFloor(230)}
          pxPerCm={CLOSE}
          talk={frame < egor.from ? offer : taunt}
          dx={(1 - slide) * 1000 - lean * 90}
          rotate={-lean * 5}
        />
        <FX.Desk />
      </AbsoluteFill>
      <Sequence
        from={enter + 12}
        durationInFrames={span(enter + 12, offer.from - 4)}
      >
        <FX.IntroCard text={shot.onScreen ?? ""} x={960} y={250} />
      </Sequence>
      <Sequence from={insult} durationInFrames={30}>
        <FX.Impact text="ССЫКЛО!" x={960} y={230} size={180} />
      </Sequence>
    </AbsoluteFill>
  );
};

const S3a: Director = ({ shot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const line = linesOf(shot);
  const nar = line("s3-01");
  const egor = line("s3-02");
  const stepan = line("s3-03");

  if (frame < nar.from) {
    const walk = tween(frame, 0, nar.from, 0, 1, Easing.out(Easing.quad));
    return (
      <AbsoluteFill>
        <Camera zoom={tween(frame, 0, nar.from, 1.03, 1.12)} fx={1100} fy={620}>
          <Bg name="restroom" />
          <Actor
            who="egor"
            view="side"
            flip
            x={2200 - walk * 1000}
            floorY={968}
            pxPerCm={3}
            dy={-Math.abs(Math.sin(frame * 0.5)) * 10}
          />
          <Actor
            who="stepan"
            view="side"
            flip
            x={2460 - walk * 960}
            floorY={980}
            pxPerCm={3}
            dy={-Math.abs(Math.sin(frame * 0.5 + 1.3)) * 10}
          />
        </Camera>
        <FX.LocationCard
          title="ШКОЛЬНЫЙ ТУАЛЕТ"
          note="уровень сложности: кошмар"
        />
      </AbsoluteFill>
    );
  }

  const egorIn = spring({
    frame: frame - (egor.from - 8),
    fps,
    config: { damping: 14 },
  });
  const stepanIn = spring({
    frame: frame - (stepan.from - 6),
    fps,
    config: { damping: 12 },
  });
  return (
    <AbsoluteFill>
      <Camera
        zoom={tween(frame, nar.from, endOf(stepan), 1.03, 1.16)}
        fx={960}
        fy={560}
      >
        <Bg name="booth1" />
        <Sequence from={egor.from + 8}>
          <FX.MissingDoor
            x={690}
            y={70}
            width={540}
            height={880}
            label="ДВЕРЬ: 0 ШТ."
          />
        </Sequence>
      </Camera>
      <Sequence
        from={nar.from}
        durationInFrames={span(nar.from, egor.from + 6)}
      >
        <FX.BoothTitle n={1} />
      </Sequence>
      <Actor
        who="egor"
        x={320}
        floorY={closeFloor(250, 10)}
        pxPerCm={10}
        talk={egor}
        dx={(egorIn - 1) * 800}
      />
      <Actor
        who="stepan"
        view="threeQuarter"
        flip
        x={1620}
        floorY={closeFloor(250, 10)}
        pxPerCm={10}
        talk={stepan}
        dx={(1 - stepanIn) * 800}
      />
    </AbsoluteFill>
  );
};

const S3b: Director = ({ shot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const line = linesOf(shot);
  const nar = line("s3-04");
  const egor = line("s3-05");
  const stepan = line("s3-06");
  const yelling = frame >= egor.from && frame < endOf(egor);
  const yell = shakeAt(frame, egor.from + 3, egor.durationInFrames, 10);
  const stepanIn = spring({
    frame: frame - (stepan.from - 6),
    fps,
    config: { damping: 12 },
  });

  return (
    <AbsoluteFill>
      <Camera
        zoom={tween(frame, nar.from, egor.from + 10, 1.03, 1.2)}
        fx={960}
        fy={760}
        shake={yell}
      >
        <Bg name="booth2" />
        <Sequence from={egor.from + 14}>
          <FX.WetSign x={1150} y={930} />
        </Sequence>
      </Camera>
      <Sequence
        from={nar.from}
        durationInFrames={span(nar.from, egor.from + 6)}
      >
        <FX.BoothTitle n={2} />
      </Sequence>
      <Sequence from={egor.from + 2} durationInFrames={egor.durationInFrames}>
        <FX.SpeedLines />
      </Sequence>
      <Actor
        who="egor"
        x={320}
        floorY={closeFloor(250, 10)}
        pxPerCm={10}
        talk={egor}
        dx={yell[0] * 2}
        dy={yell[1]}
        rotate={yelling ? Math.sin(frame * 1.3) * 1.2 : 0}
        scale={1 + 0.06 * tween(frame, egor.from, egor.from + 6, 0, 1)}
      />
      <Actor
        who="stepan"
        view="threeQuarter"
        flip
        x={1620}
        floorY={closeFloor(250, 10)}
        pxPerCm={10}
        talk={stepan}
        dx={(1 - stepanIn) * 800}
      />
      <Sequence
        from={stepan.from + 4}
        durationInFrames={stepan.durationInFrames + 12}
      >
        <FX.NameTag text="ВИНОВНИК" x={1500} y={250} />
      </Sequence>
    </AbsoluteFill>
  );
};

const S3c: Director = ({ shot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const line = linesOf(shot);
  const nar = line("s3-07");
  const egor = line("s3-08");
  const open = cue(egor, "кто", 0.3);
  const stampAt = cue(egor, "давно", 0.85);
  const close = endOf(egor) + 10;
  const isOpen = frame >= open && frame < close;
  const sick = tween(frame, open + 6, open + 40, 0, 1);
  const recoil = spring({
    frame: frame - open,
    fps,
    config: { damping: 9, stiffness: 150 },
  });
  const jolt = addShake(
    shakeAt(frame, open, 14, 14),
    shakeAt(frame, close, 12, 16),
  );

  return (
    <AbsoluteFill>
      <Camera
        zoom={frame < open ? tween(frame, nar.from, open, 1.03, 1.35) : 1.08}
        fx={960}
        fy={frame < open ? 300 : 560}
        shake={jolt}
      >
        <Bg name="booth3" />
        {isOpen ? (
          <AbsoluteFill style={{ opacity: tween(frame, open, open + 4, 0, 1) }}>
            <Bg name="booth3-open" />
          </AbsoluteFill>
        ) : null}
        <Sequence from={open} durationInFrames={span(open, close)}>
          <FX.Stink x={960} y={880} />
          <FX.Flies x={960} y={430} />
        </Sequence>
      </Camera>
      <Sequence
        from={nar.from}
        durationInFrames={span(nar.from, egor.from + 6)}
      >
        <FX.BoothTitle n={3} />
      </Sequence>
      <Actor
        who="egor"
        x={320}
        floorY={closeFloor(250, 10)}
        pxPerCm={10}
        talk={egor}
        dx={-recoil * 70 + jolt[0]}
        rotate={-recoil * 6}
        filter={
          sick > 0
            ? `sepia(${sick * 0.9}) hue-rotate(${sick * 55}deg) saturate(${1 + sick})`
            : undefined
        }
      />
      <Sequence
        from={stampAt}
        durationInFrames={span(stampAt, shot.durationInFrames)}
      >
        <FX.Stamp text={shot.onScreen ?? ""} x={1180} y={300} size={84} />
      </Sequence>
    </AbsoluteFill>
  );
};

const S4a: Director = ({ shot }) => {
  const frame = useCurrentFrame();
  const line = linesOf(shot);
  const pitch = line("s4-01");
  const egor = line("s4-02");
  const guard = line("s4-03");
  const chosen = cue(pitch, "избранных", 0.25);
  const perks: [string, number][] = [
    ["бумага", cue(pitch, "бумага", 0.55)],
    ["мыло", cue(pitch, "мыло", 0.65)],
    ["никто не срёт мимо", cue(pitch, "никто", 0.75)],
  ];
  const go = endOf(guard) + 2;
  const toEgor =
    tween(frame, egor.from - 6, egor.from + 6, 0, 1) -
    tween(frame, guard.from - 6, guard.from + 6, 0, 1);
  const toStepan =
    tween(frame, guard.from - 6, guard.from + 6, 0, 1) -
    tween(frame, go, go + 10, 0, 1);
  const walk = tween(frame, go, go + 16, 0, 1);
  const stepping = walk > 0 && walk < 1;

  return (
    <AbsoluteFill>
      <Camera
        zoom={1.45 + 0.3 * (toEgor + toStepan)}
        fx={960 - 260 * toEgor + 270 * toStepan}
        fy={660}
      >
        <Bg
          name={
            frame >= go + 8 && frame < go + 26 ? "corridor-open" : "corridor"
          }
        />
        <Sequence from={chosen} durationInFrames={span(chosen, egor.from - 4)}>
          <FX.GodRays x={960} y={600} r={560} />
          <FX.Sparkles box={[760, 300, 400, 560]} />
        </Sequence>
        <Actor
          who="egor"
          view="threeQuarter"
          x={620}
          floorY={962}
          pxPerCm={3}
          talk={egor}
          dx={walk * 330}
          dy={stepping ? -Math.abs(Math.sin(frame * 0.7)) * 8 : 0}
          opacity={1 - tween(frame, go + 14, go + 20, 0, 1)}
        />
        <Actor
          who="stepan"
          view={frame >= go + 6 ? "front" : "threeQuarter"}
          flip={frame < go + 6}
          x={1290}
          floorY={962}
          pxPerCm={3}
          talk={frame < egor.from ? pitch : guard}
        />
      </Camera>
      {perks.map(([text, at], i) => (
        <Sequence
          key={text}
          from={at}
          durationInFrames={span(at, egor.from - 4)}
        >
          <FX.Check text={text} x={960} y={400 + i * 96} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

const S4b: Director = ({ shot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const line = linesOf(shot);
  const nar = line("s4-04");
  const knock = line("s4-05");
  const egor = line("s4-06");
  const sit = cue(nar, "сел", 0.1);
  const joy = cue(nar, "счастье", 0.6);
  const exact = cue(nar, "ровно", 0.75);
  const tick = Math.max(8, Math.round((knock.from - 4 - exact) / 4.4));

  if (frame >= knock.from && frame < egor.from) {
    const first = knock.from + 2;
    const second = knock.from + 11;
    const swing = (at: number) =>
      tween(frame, at - 3, at, 0, 1) - tween(frame, at, at + 5, 0, 1);
    return (
      <AbsoluteFill>
        <Camera
          zoom={1.7}
          fx={960}
          fy={610}
          shake={addShake(
            shakeAt(frame, first, 8, 14),
            shakeAt(frame, second, 8, 14),
          )}
        >
          <Bg name="corridor" />
        </Camera>
        <FX.Headmaster x={560} knock={Math.max(swing(first), swing(second))} />
        <Sequence from={first} durationInFrames={14}>
          <FX.Impact text="ТУК!" x={1260} y={280} size={150} />
        </Sequence>
        <Sequence from={second} durationInFrames={16}>
          <FX.Impact text="ТУК!" x={1430} y={450} size={190} rotate={7} />
        </Sequence>
        <Sequence
          from={knock.from + 14}
          durationInFrames={span(knock.from + 14, egor.from)}
        >
          <FX.IntroCard text={shot.onScreen ?? ""} x={1330} y={690} />
        </Sequence>
      </AbsoluteFill>
    );
  }

  const caught = frame >= egor.from;
  const seated = frame >= sit;
  const drop = spring({
    frame: frame - sit,
    fps,
    config: { damping: 9, stiffness: 140 },
  });
  const over = exact + tick * 4;
  const bliss =
    seated && !caught
      ? tween(frame, joy - 6, joy + 10, 0, 1) -
        tween(frame, over, over + 4, 0, 1)
      : 0;
  const panic: Vec = caught ? shakeAt(frame, egor.from, 30, 14) : [0, 0];

  return (
    <AbsoluteFill>
      <Camera
        zoom={seated ? 1.75 : tween(frame, 0, sit, 1.03, 1.2)}
        fx={1000}
        fy={seated ? 520 : 560}
        blur={seated ? 4 : 0}
        shake={panic}
      >
        <Bg name="teacher-toilet" />
      </Camera>
      {seated ? (
        <Actor
          who="egor"
          x={800}
          floorY={closeFloor(250)}
          pxPerCm={CLOSE}
          talk={egor}
          dx={panic[0] * 2}
          dy={(drop - 1) * 700 - Math.sin(frame * 0.07) * 8 * bliss + panic[1]}
        />
      ) : (
        <FX.Sparkles box={[300, 150, 1300, 700]} n={14} />
      )}
      {bliss > 0 ? (
        <>
          <FX.Tint color="#ffd66b" opacity={0.22 * bliss} />
          <FX.Halo x={805} y={150} opacity={bliss} />
          <FX.Sparkles box={[330, 60, 950, 620]} n={10} />
        </>
      ) : null}
      <Sequence from={exact} durationInFrames={span(exact, knock.from)}>
        <FX.HappyTimer x={1430} y={360} tick={tick} />
      </Sequence>
      <Sequence from={egor.from}>
        <FX.Sweat x={800} y={330} />
      </Sequence>
      <Sequence
        from={egor.from + 3}
        durationInFrames={span(egor.from + 3, shot.durationInFrames)}
      >
        <FX.Impact
          text="ЗАНЯТО!"
          x={1340}
          y={390}
          size={200}
          color="#fff"
          rotate={5}
        />
      </Sequence>
    </AbsoluteFill>
  );
};

const S5: Director = ({ shot }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const line = linesOf(shot);
  const panic = line("s5-01");
  const take = line("s5-02");
  const rage = line("s5-03");
  const grades = line("s5-04");
  const nar = line("s5-05");
  const rip = endOf(nar) + 10;

  if (frame >= rip) {
    return (
      <AbsoluteFill style={{ backgroundColor: "#0e0c0b" }}>
        <Sequence from={rip}>
          <FX.Pages />
          <FX.Impact text="ХРРРСЬ!" x={960} y={500} size={260} />
        </Sequence>
      </AbsoluteFill>
    );
  }

  const slide = spring({
    frame: frame - (take.from + 4),
    fps,
    config: { damping: 13, stiffness: 110 },
  });
  const fury = shakeAt(frame, cue(rage, "придурок", 0.7), 18, 12);
  const push = tween(frame, nar.from, endOf(nar), 0, 1);
  const twos = cue(grades, "двойки", 0.7);

  return (
    <AbsoluteFill>
      <Camera zoom={1.75 + push * 0.2} fx={1230} fy={700} shake={fury}>
        <Bg name="teacher-toilet" />
      </Camera>
      <Sequence
        from={panic.from + 8}
        durationInFrames={span(panic.from + 8, take.from)}
      >
        <FX.Callout x={846} y={452} label="БУМАГА: 0" />
      </Sequence>
      <Actor
        who="egor"
        x={390}
        floorY={closeFloor(240)}
        pxPerCm={CLOSE}
        talk={frame < rage.from ? panic : rage}
        dx={fury[0] * 2}
        scale={1 + push * 0.08}
      />
      {[take, grades].map((voice) => (
        <Sequence
          key={voice.id}
          from={voice.from}
          durationInFrames={voice.durationInFrames + 8}
        >
          <FX.DoorVoice x={1290} y={250} />
        </Sequence>
      ))}
      {frame >= take.from + 4 ? (
        <FX.Register
          x={1116 + slide * 214}
          y={1040 - slide * 330}
          rotate={-70 + slide * 62 + fury[0]}
          scale={0.35 + slide * 0.65}
        />
      ) : null}
      <Sequence from={twos} durationInFrames={span(twos, nar.from)}>
        <FX.Grades x={1640} y={520} />
      </Sequence>
      <Sequence from={nar.from + 6} durationInFrames={span(nar.from + 6, rip)}>
        <FX.Decision x={1560} y={300} />
      </Sequence>
    </AbsoluteFill>
  );
};

const S6: Director = ({ shot }) => {
  const frame = useCurrentFrame();
  const line = linesOf(shot);
  const teacher = line("s6-01");
  const nar = line("s6-02");
  const none = cue(nar, "двойки", 0.4);
  const card = cue(nar, "егор", 0.6);
  const subscribe = cue(nar, "подписывайся", 0.8);

  if (frame < nar.from) {
    // The register blinks out of existence on the teacher's desk.
    const gone = frame > teacher.from + 16 || Math.floor(frame / 4) % 2 === 1;
    return (
      <AbsoluteFill>
        <Camera
          zoom={tween(frame, 0, teacher.from + 24, 1.1, 2.1)}
          fx={905}
          fy={640}
        >
          <Bg name={gone ? "classroom-empty-desk" : "classroom"} />
        </Camera>
        <Sequence from={teacher.from + 16}>
          <FX.Question x={900} y={330} />
          <FX.Question x={1100} y={420} />
        </Sequence>
      </AbsoluteFill>
    );
  }

  if (frame < card) {
    return (
      <AbsoluteFill>
        <Camera zoom={1.55} fx={900} fy={470} blur={5}>
          <Bg name="classroom-empty-desk" />
        </Camera>
        <Actor who="egor" x={640} floorY={closeFloor(230)} pxPerCm={CLOSE} />
        <Actor who="stepan" x={1310} floorY={closeFloor(230)} pxPerCm={CLOSE} />
        <FX.Desk />
        <Sequence from={nar.from}>
          <FX.Notes x={840} y={420} />
          <FX.Notes x={1480} y={560} />
        </Sequence>
        <Sequence from={none} durationInFrames={span(none, card)}>
          <FX.Stamp
            text="ДВОЕК В ЖУРНАЛЕ: 0"
            x={960}
            y={150}
            size={84}
            color="#1f8a3d"
            rotate={-3}
          />
        </Sequence>
      </AbsoluteFill>
    );
  }

  return (
    <Sequence from={card}>
      <FX.EndCard subscribeAt={Math.max(0, subscribe - card)} />
    </Sequence>
  );
};

export const DIRECTORS: Record<string, Director> = {
  s1: S1,
  s2: S2,
  s3a: S3a,
  s3b: S3b,
  s3c: S3c,
  s4a: S4a,
  s4b: S4b,
  s5: S5,
  s6: S6,
};

/** Used for a shot that has no direction yet: just the set and the subtitles. */
export const PlainShot: Director = () => (
  <AbsoluteFill>
    <Camera>
      <Bg name="classroom" />
    </Camera>
  </AbsoluteFill>
);
