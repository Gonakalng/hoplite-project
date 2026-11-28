import { Composition, Still } from "remotion";
import { CharacterSheet } from "./characters/CharacterSheet";
import { TurnaroundStills } from "./characters/turnaround";
import { Episode } from "./episode/Episode";
import { calculateEpisodeMetadata, FPS } from "./episode/timeline";
import { LocationStills } from "./locations";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Episode"
        component={Episode}
        durationInFrames={1}
        fps={FPS}
        width={1920}
        height={1080}
        defaultProps={{ shots: [] }}
        calculateMetadata={calculateEpisodeMetadata}
      />
      <Still
        id="Characters"
        component={CharacterSheet}
        width={1920}
        height={1080}
      />
      <TurnaroundStills />
      <LocationStills />
    </>
  );
};
