import { createTikTokStyleCaptions } from "@remotion/captions";
import React, { useMemo } from "react";
import {
  AbsoluteFill,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { cast, SpeakerId } from "./script";
import { TimedLine } from "./timeline";

const INK = "#16120f";

const ACCENT: Record<SpeakerId, string> = {
  narrator: "#ffe14a",
  egor: "#5ad1ff",
  stepan: "#ff6a5c",
  director: "#b0b7ff",
  teacher: "#f6a6ff",
};

// Delivery cues from the script, shown next to the speaker's name.
const CUES: Record<string, string> = {
  whispers: "шёпотом",
  shouting: "орёт",
  mocking: "с издёвкой",
  "deep voice": "басом",
};

// Words closer together than this share one subtitle page.
const PAGE_MS = 2600;

/** Speaker chip and the line's words, lighting up as they are spoken. */
export const Subtitle: React.FC<{ line: TimedLine }> = ({ line }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeMs = (frame / fps) * 1000;
  const accent = ACCENT[line.speaker];

  const pages = useMemo(
    () =>
      createTikTokStyleCaptions({
        captions: line.voiceover?.captions ?? [],
        combineTokensWithinMilliseconds: PAGE_MS,
      }).pages,
    [line],
  );
  // Keep the last page on screen through pauses instead of flickering off.
  const page = pages.filter((p) => p.startMs <= timeMs).at(-1) ?? pages[0];

  const cueName = /\[([^\]]+)\]/.exec(line.text)?.[1] ?? "";
  const enter = spring({
    frame,
    fps,
    config: { damping: 200 },
    durationInFrames: 6,
  });

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: 54,
        opacity: enter,
      }}
    >
      <div
        style={{
          marginBottom: 10,
          padding: "4px 22px 6px",
          borderRadius: 999,
          backgroundColor: accent,
          border: `5px solid ${INK}`,
          color: INK,
          fontSize: 34,
          fontWeight: 800,
          whiteSpace: "nowrap",
        }}
      >
        {cast[line.speaker].name}
        {CUES[cueName] ? (
          <span style={{ fontWeight: 500 }}> · {CUES[cueName]}</span>
        ) : null}
      </div>
      <div
        style={{
          maxWidth: 1560,
          textAlign: "center",
          fontSize: 66,
          fontWeight: 800,
          lineHeight: 1.2,
          color: "#fff",
          WebkitTextStroke: `12px ${INK}`,
          paintOrder: "stroke fill",
          textWrap: "balance",
          // The outline eats into the gaps between words, so they are widened.
          wordSpacing: "0.28em",
        }}
      >
        {page
          ? page.tokens.map((token, i) => {
              const active = timeMs >= token.fromMs && timeMs < token.toMs;
              return (
                <React.Fragment key={token.fromMs}>
                  {i > 0 ? " " : null}
                  <span
                    style={{
                      display: "inline-block",
                      color: active
                        ? accent
                        : timeMs >= token.fromMs
                          ? "#fff"
                          : "rgba(255,255,255,0.7)",
                      scale: active ? 1.05 : 1,
                      translate: active ? "0px -5px" : undefined,
                    }}
                  >
                    {token.text.trim()}
                  </span>
                </React.Fragment>
              );
            })
          : line.text.replace(/\[[^\]]*\]\s*/g, "")}
      </div>
    </AbsoluteFill>
  );
};
