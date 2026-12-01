import { config } from "@remotion/eslint-config-flat";

// The clipper panel is plain browser JavaScript served as is.
const browserGlobals = Object.fromEntries(
  ["window", "document", "history", "location", "fetch", "confirm", "Image", "EventSource", "structuredClone", "setTimeout", "FileReader", "Event"].map(
    (name) => [name, "readonly"],
  ),
);

export default [
  ...config,
  { files: ["clipper/panel/**/*.js"], languageOptions: { globals: browserGlobals } },
];
