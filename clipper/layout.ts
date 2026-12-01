import type { Box, WebcamRect } from "./face.ts";

export const OUT_W = 1080;
export const OUT_H = 1920;
// Webcam on top, game below, like most stream clips on TikTok and Shorts.
export const CAM_H = 800;
export const GAME_H = OUT_H - CAM_H;

// Fractions of the source frame.
export type Rect = { x: number; y: number; w: number; h: number };

export type Layout =
  | { kind: "split"; cam: Rect; game: Rect }
  // The camera fills the stream (just chatting, IRL): crop 9:16 around the face.
  | { kind: "face"; crop: Rect }
  // No face found: whole frame over a blurred copy of itself.
  | { kind: "blur" };

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

// A crop of `w`x`h` centered on (cx, cy), shrunk to fit and kept inside the frame.
function fit(cx: number, cy: number, w: number, h: number): Rect {
  const scale = Math.min(1, 1 / w, 1 / h);
  w *= scale;
  h *= scale;
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
}

// `aspect` is the source frame's width / height. `rect` holds the webcam
// overlay's borders where they were found.
export function chooseLayout(faces: Box[], aspect: number, rect: WebcamRect | null = null): Layout {
  if (faces.length === 0) return { kind: "blur" };
  const x1 = Math.min(...faces.map((f) => f.x));
  const y1 = Math.min(...faces.map((f) => f.y));
  const x2 = Math.max(...faces.map((f) => f.x + f.w));
  const y2 = Math.max(...faces.map((f) => f.y + f.h));
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const face = faces.reduce((a, b) => (b.h > a.h ? b : a));

  if (face.h > 0.22) {
    const w = (OUT_W / OUT_H) / aspect;
    return { kind: "face", crop: fit(cx, 0.5, w, 1) };
  }

  // Where no border was found: wide enough for faces plus shoulders, tight
  // enough to stay inside a typical webcam overlay instead of the game.
  const halfW = Math.max((x2 - x1) / 2 + face.w * 0.9, face.w * 1.5);
  const left = clamp(rect?.left ?? cx - halfW, 0, x1);
  const right = clamp(rect?.right ?? cx + halfW, x2, 1);
  const top = clamp(rect?.top ?? cy - face.h * 1.6, 0, y1);
  const bottom = clamp(rect?.bottom ?? cy + face.h * 1.7, y2, 1);

  // The largest TikTok-shaped crop inside the overlay, faces a bit above center.
  const camAspect = OUT_W / CAM_H;
  const regionW = right - left;
  const regionH = bottom - top;
  let cam: Rect;
  if ((regionW * aspect) / regionH > camAspect) {
    const w = (regionH * camAspect) / aspect;
    cam = { x: clamp(cx - w / 2, left, right - w), y: top, w, h: regionH };
  } else {
    const h = (regionW * aspect) / camAspect;
    cam = { x: left, y: clamp(cy - h * 0.42, top, bottom - h), w: regionW, h };
  }

  const gameW = Math.min(1, (OUT_W / GAME_H) / aspect);
  return { kind: "split", cam, game: { x: (1 - gameW) / 2, y: 0, w: gameW, h: 1 } };
}

const crop = (r: Rect) =>
  `crop=w=iw*${r.w.toFixed(4)}:h=ih*${r.h.toFixed(4)}:x=iw*${r.x.toFixed(4)}:y=ih*${r.y.toFixed(4)}`;

// ffmpeg filter graph from [0:v] to [v], with optional subtitles burned in.
export function layoutFilter(layout: Layout, subtitles: string | null) {
  const subs = subtitles ? `,${subtitles}` : "";
  switch (layout.kind) {
    case "split":
      return (
        "[0:v]split=2[c][g];" +
        `[c]${crop(layout.cam)},scale=${OUT_W}:${CAM_H}:flags=lanczos,setsar=1[top];` +
        `[g]${crop(layout.game)},scale=${OUT_W}:${GAME_H}:flags=lanczos,setsar=1[bottom];` +
        `[top][bottom]vstack${subs}[v]`
      );
    case "face":
      return `[0:v]${crop(layout.crop)},scale=${OUT_W}:${OUT_H}:flags=lanczos,setsar=1${subs}[v]`;
    case "blur":
      return (
        "[0:v]split=2[a][b];" +
        `[a]scale=${OUT_W}:${OUT_H}:force_original_aspect_ratio=increase,crop=${OUT_W}:${OUT_H},boxblur=20:2[bg];` +
        `[b]scale=${OUT_W}:-2[fg];` +
        `[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1${subs}[v]`
      );
  }
}

// Where the moment's name goes: on the seam between webcam and game, or just
// above the picture in the other layouts.
export const titleY = (layout: Layout) =>
  layout.kind === "split" ? CAM_H : layout.kind === "blur" ? Math.round(OUT_H * 0.27) : Math.round(OUT_H * 0.18);
