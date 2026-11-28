export const EGOR_HEIGHT_CM = 185;

// Body units: floor at y = 0, crown of the head at -925. The head is drawn in
// head units (crown -205, chin 202) and scaled to 1/6.8 of his height.
export const HEAD_K = 925 / 6.8 / 407;
export const HEAD_Y = -925 + 205 * HEAD_K;

export const skin = {
  base: "#efc4a2",
  shade: "#d49c7d",
  deep: "#b0765a",
  line: "#9c6449",
  blush: "#e39b86",
  lip: "#c98472",
};
export const hair = {
  base: "#b48751",
  shade: "#8a6236",
  hi: "#d9b27c",
  line: "#5e4225",
};
export const cap = {
  base: "#1c1c21",
  hi: "#45454f",
  seam: "#34343c",
  edge: "#0b0b0e",
};
export const jacket = {
  base: "#262930",
  hi: "#4a505c",
  shade: "#121317",
  rib: "#1c1e23",
  lining: "#e57a2c",
  line: "#0d0e11",
};
export const tee = { base: "#f3f1ec", shade: "#cfc9bf", line: "#b9b3a8" };
export const jeans = {
  base: "#45618a",
  shade: "#2a3f5e",
  hi: "#7192bb",
  thread: "#c89a52",
  line: "#22324a",
};
export const shoe = {
  upper: "#f4f3ef",
  shade: "#c9c6be",
  sole: "#ffffff",
  line: "#8f8b82",
};
