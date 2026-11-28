import { Caption, createTikTokStyleCaptions } from "@remotion/captions";
import { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

// Words closer together than this share one caption page.
const COMBINE_WORDS_WITHIN_MS = 3500;

export const Captions: React.FC<{
  captions: Caption[];
  /** Shown as a static subtitle when there is no generated audio yet. */
  fallbackText: string;
  highlightColor: string;
}> = ({ captions, fallbackText, highlightColor }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeMs = (frame / fps) * 1000;

  const pages = useMemo(
    () =>
      createTikTokStyleCaptions({
        captions,
        combineTokensWithinMilliseconds: COMBINE_WORDS_WITHIN_MS,
      }).pages,
    [captions],
  );

  // Keep the last page on screen through pauses instead of flickering off.
  const page = pages.filter((p) => p.startMs <= timeMs).at(-1) ?? pages[0];

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        padding: "0 160px 110px",
      }}
    >
      <div
        style={{
          fontSize: 52,
          fontWeight: 600,
          lineHeight: 1.3,
          textAlign: "center",
          whiteSpace: "pre-wrap",
          textWrap: "balance",
          textShadow: "0 2px 12px rgba(0,0,0,0.85)",
        }}
      >
        {page ? (
          page.tokens.map((token) => (
            <span
              key={token.fromMs}
              style={{
                color:
                  timeMs >= token.fromMs
                    ? highlightColor
                    : "rgba(255,255,255,0.55)",
              }}
            >
              {token.text}
            </span>
          ))
        ) : (
          <span style={{ color: "rgba(255,255,255,0.75)" }}>
            {fallbackText}
          </span>
        )}
      </div>
    </AbsoluteFill>
  );
};
