import { config } from "@remotion/eslint-config-flat";

// The clipper panel is plain browser JavaScript served as is.
const browserGlobals = Object.fromEntries(
  [
    "window", "document", "history", "location", "fetch", "confirm", "Image", "EventSource", "structuredClone",
    "setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame",
    "ResizeObserver", "FileReader", "Event", "matchMedia", "performance",
  ].map((name) => [name, "readonly"]),
);

export default [
  ...config,
  {
    files: ["clipper/panel/**/*.js"],
    languageOptions: { globals: browserGlobals },
    // Not a Remotion video: confetti and floating emoji are meant to be random.
    rules: { "@remotion/deterministic-randomness": "off" },
  },
];
