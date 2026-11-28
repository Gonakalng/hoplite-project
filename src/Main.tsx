import { Audio } from "@remotion/media";
import {
  AbsoluteFill,
  interpolate,
  Series,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Captions } from "./Captions";
import { SceneScript } from "./voiceover/script";
import { SceneVoiceover } from "./voiceover/types";

export type TimedScene = SceneScript & {
  /** `null` until `pnpm voiceover` has generated audio for this text. */
  voiceover: SceneVoiceover | null;
  durationInFrames: number;
};

export type MainProps = {
  scenes: TimedScene[];
};

const HUES = [255, 200, 330];

const Scene: React.FC<{ scene: TimedScene; index: number }> = ({
  scene,
  index,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const hue = HUES[index % HUES.length];

  const enter = spring({ frame, fps, config: { damping: 200 } });
  const exit = interpolate(
    frame,
    [durationInFrames - 8, durationInFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 30% 20%, hsl(${hue} 70% 22%), #0b0b12 70%)`,
        fontFamily: "Inter, system-ui, sans-serif",
        color: "white",
        opacity: exit,
      }}
    >
      {scene.voiceover ? (
        <Audio src={staticFile(scene.voiceover.file)} />
      ) : null}
      <AbsoluteFill
        style={{
          justifyContent: "center",
          padding: "0 160px 180px",
        }}
      >
        <div
          style={{
            width: 140 * enter,
            height: 10,
            borderRadius: 5,
            backgroundColor: `hsl(${hue} 90% 68%)`,
            marginBottom: 36,
          }}
        />
        <h1
          style={{
            fontSize: 120,
            lineHeight: 1.05,
            fontWeight: 800,
            margin: 0,
            opacity: enter,
            translate: `0px ${interpolate(enter, [0, 1], [50, 0])}px`,
          }}
        >
          {scene.title}
        </h1>
      </AbsoluteFill>
      <Captions
        captions={scene.voiceover?.captions ?? []}
        fallbackText={scene.text}
        highlightColor={`hsl(${hue} 90% 72%)`}
      />
    </AbsoluteFill>
  );
};

export const Main: React.FC<MainProps> = ({ scenes }) => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#0b0b12" }}>
      <Series>
        {scenes.map((scene, index) => (
          <Series.Sequence
            key={scene.id}
            name={scene.title}
            durationInFrames={scene.durationInFrames}
          >
            <Scene scene={scene} index={index} />
          </Series.Sequence>
        ))}
      </Series>
    </AbsoluteFill>
  );
};
