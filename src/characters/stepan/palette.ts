export const STEPAN_HEIGHT_CM = 170;

// Body units: floor at y = 0, crown at -850; the head is 1/6.6 of his height.
export const HEAD_K = 850 / 6.6 / 407;
export const HEAD_Y = -850 + 205 * HEAD_K;

export const skin = {
  base: "#e8b994",
  shade: "#c99270",
  deep: "#a66b4e",
  line: "#93603f",
  lip: "#bd7a66",
};
export const hair = { base: "#18171c", hi: "#44434f" };
export const suit = {
  base: "#212128",
  hi: "#454552",
  shade: "#0f0f13",
  stripe: "#ececef",
  stripeShade: "#b5b5bb",
  line: "#09090b",
  zip: "#9a9aa3",
};
export const tee = { base: "#f1efea", shade: "#cfcac1" };
export const shoe = {
  upper: "#1d1d22",
  shade: "#08080a",
  sole: "#f1f0ec",
  line: "#000000",
};
