import { loadFont } from "@remotion/google-fonts/Rubik";

// Rubik covers Cyrillic; the sandbox and most render machines have no Russian-capable display font installed.
export const { fontFamily } = loadFont("normal", {
  weights: ["500", "800"],
  subsets: ["cyrillic", "latin"],
});
