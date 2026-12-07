import type { Box, WebcamRect } from "./face.ts";

export const OUT_W = 1080;
export const OUT_H = 1920;
// Webcam on top, game below, like most stream clips on TikTok and Shorts.
// The webcam panel's height follows the webcam's shape within these limits,
// so the whole webcam fits instead of a zoomed-in piece of it.
export const CAM_MIN_H = 640;
export const CAM_MAX_H = 1000;

// Fractions of the source frame.
export type Rect = { x: number; y: number; w: number; h: number };

export type Layout =
  | { kind: "split"; cam: Rect; camH: number; game: Rect }
  // The camera fills the stream (just chatting, IRL): crop 9:16 around the face.
  | { kind: "face"; crop: Rect }
  // No face found: whole frame over a blurred copy of itself.
  | { kind: "blur" }
  // A picture chosen in the panel instead of a webcam, game below. The
  // picture is the second ffmpeg input.
  | { kind: "image"; camH: number }
  // Webcam-only stream: the camera on top, a satisfying animation below
  // (the second ffmpeg input).
  | { kind: "fidget"; cam: Rect; camH: number };

// Height of the camera over the animation: the face is the main thing.
export const FIDGET_CAM_H = 1000;

// The part of a 16:9 (or any) camera frame that fills the top panel, around the faces.
export function fidgetLayout(faces: Box[], aspect: number): Layout {
  const camH = FIDGET_CAM_H;
  const w = Math.min(1, OUT_W / camH / aspect);
  const h = Math.min(1, (w * aspect * camH) / OUT_W);
  if (faces.length === 0) return { kind: "fidget", camH, cam: { x: (1 - w) / 2, y: (1 - h) / 2, w, h } };
  const cx = faces.reduce((s, f) => s + f.x + f.w / 2, 0) / faces.length;
  const cy = faces.reduce((s, f) => s + f.y + f.h / 2, 0) / faces.length;
  return { kind: "fidget", camH, cam: { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h * 0.42, 0, 1 - h), w, h } };
}

// Height of the picture panel: like a typical webcam panel.
export const IMAGE_H = 760;
// Without a webcam: how tall the game is drawn and where its top edge sits.
const BLUR_GAME_H = 860;
const BLUR_GAME_Y = 430;

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const even = (v: number) => 2 * Math.round(v / 2);

// A crop of `w`x`h` centered on (cx, cy), shrunk to fit and kept inside the frame.
function fit(cx: number, cy: number, w: number, h: number): Rect {
  const scale = Math.min(1, 1 / w, 1 / h);
  w *= scale;
  h *= scale;
  return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w, h };
}

// Webcam overlays are almost always 16:9; missing borders are filled in
// from that, and a box far from it means an edge was misread.
const WEBCAM_ASPECT = 16 / 9;

// The webcam overlay as fractions of the frame, from the borders found and
// the faces inside it. `aspect` is the frame's width / height.
export function webcamBox(faces: Box[], aspect: number, rect: WebcamRect | null): Rect {
  const x1 = Math.min(...faces.map((f) => f.x));
  const y1 = Math.min(...faces.map((f) => f.y));
  const x2 = Math.max(...faces.map((f) => f.x + f.w));
  const y2 = Math.max(...faces.map((f) => f.y + f.h));
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const face = faces.reduce((a, b) => (b.h > a.h ? b : a));

  let left = rect?.left ?? null;
  let right = rect?.right ?? null;
  let top = rect?.top ?? null;
  let bottom = rect?.bottom ?? null;
  // A "border" hugging the face is a chair, curtain or hair, not the
  // overlay's edge; a webcam shows at least the shoulders.
  if (left !== null && x1 - left < face.w * 1.4) left = null;
  if (right !== null && right - x2 < face.w * 1.4) right = null;
  if (top !== null && y1 - top < face.h * 0.6) top = null;
  if (bottom !== null && bottom - y2 < face.h * 0.3) bottom = null;
  // Webcams are a few faces wide and tall; anything bigger means the search
  // ran into the frame edge or into the game.
  if (left !== null && right !== null && right - left > face.w * 14) left = right = null;
  if (top !== null && bottom !== null && bottom - top > face.h * 7) top = bottom = null;
  if (left !== null && right !== null && top !== null && bottom !== null) {
    const shape = ((right - left) * aspect) / (bottom - top);
    if (shape > 2.6 || shape < 0.8) top = bottom = null;
  }

  // Without borders: room for a couple of shoulders' width either side.
  const defaultW = Math.max(x2 - x1 + face.w * 5, face.w * 8);
  let w =
    left !== null && right !== null
      ? right - left
      : top !== null && bottom !== null
        ? ((bottom - top) * WEBCAM_ASPECT) / aspect
        : defaultW;
  w = Math.max(w, x2 - x1 + face.w);
  let h = top !== null && bottom !== null ? bottom - top : (w * aspect) / WEBCAM_ASPECT;
  h = Math.max(h, y2 - y1 + face.h);
  const x = left ?? (right !== null ? right - w : cx - w / 2);
  // Faces sit a bit above the middle of a webcam picture.
  const y = top ?? (bottom !== null ? bottom - h : cy - h * 0.42);
  const box = { x: clamp(x, 0, 1), y: clamp(y, 0, 1), w, h };
  box.w = Math.min(box.w, 1 - box.x);
  box.h = Math.min(box.h, 1 - box.y);
  return box;
}

export function chooseLayout(
  faces: Box[],
  aspect: number,
  rect: WebcamRect | null = null,
  zoom = 1,
): Layout {
  if (faces.length === 0) return { kind: "blur" };
  const face = faces.reduce((a, b) => (b.h > a.h ? b : a));
  const cx = faces.reduce((s, f) => s + f.x + f.w / 2, 0) / faces.length;
  const cy = faces.reduce((s, f) => s + f.y + f.h / 2, 0) / faces.length;

  if (face.h > 0.22) {
    const w = (OUT_W / OUT_H) / aspect;
    return { kind: "face", crop: fit(cx, 0.5, w, 1) };
  }

  const box = webcamBox(faces, aspect, rect);
  const boxShape = (box.w * aspect) / box.h;
  const camH = even(clamp(OUT_W / boxShape, CAM_MIN_H, CAM_MAX_H));
  const slotShape = OUT_W / camH;
  let cam: Rect;
  if (boxShape > slotShape) {
    // Wider than the panel: trim the sides, keeping the faces in the middle.
    const w = (box.h * slotShape) / aspect;
    cam = { x: clamp(cx - w / 2, box.x, box.x + box.w - w), y: box.y, w, h: box.h };
  } else {
    const h = (box.w * aspect) / slotShape;
    cam = { x: box.x, y: clamp(cy - h * 0.42, box.y, box.y + box.h - h), w: box.w, h };
  }

  // Zoom in on the faces: a smaller crop centered on them, kept inside the
  // webcam and never so tight that a face gets cut.
  if (zoom > 1) {
    const x1 = Math.min(...faces.map((f) => f.x));
    const x2 = Math.max(...faces.map((f) => f.x + f.w));
    const y1 = Math.min(...faces.map((f) => f.y));
    const y2 = Math.max(...faces.map((f) => f.y + f.h));
    const minW = Math.max((x2 - x1) * 1.6, ((y2 - y1) * 2.2 * OUT_W) / (aspect * camH));
    const w = Math.max(cam.w / zoom, Math.min(cam.w, minW));
    const h = (w * aspect * camH) / OUT_W;
    cam = {
      x: clamp(cx - w / 2, cam.x, cam.x + cam.w - w),
      y: clamp(cy - h * 0.45, cam.y, cam.y + cam.h - h),
      w,
      h,
    };
  }

  const gameW = Math.min(1, (OUT_W / (OUT_H - camH)) / aspect);
  return { kind: "split", cam, camH, game: { x: (1 - gameW) / 2, y: 0, w: gameW, h: 1 } };
}

const crop = (r: Rect) =>
  `crop=w=iw*${r.w.toFixed(4)}:h=ih*${r.h.toFixed(4)}:x=iw*${r.x.toFixed(4)}:y=ih*${r.y.toFixed(4)}`;

// ffmpeg filter graph from the `video` label (the stream by default) to [v],
// with optional subtitles burned in.
export function layoutFilter(layout: Layout, subtitles: string | null, video = "[0:v]") {
  const subs = subtitles ? `,${subtitles}` : "";
  switch (layout.kind) {
    case "split":
      return (
        `${video}split=2[c][g];` +
        `[c]${crop(layout.cam)},scale=${OUT_W}:${layout.camH}:flags=lanczos,setsar=1[top];` +
        `[g]${crop(layout.game)},scale=${OUT_W}:${OUT_H - layout.camH}:flags=lanczos,setsar=1[bottom];` +
        `[top][bottom]vstack${subs}[v]`
      );
    case "face":
      return `${video}${crop(layout.crop)},scale=${OUT_W}:${OUT_H}:flags=lanczos,setsar=1${subs}[v]`;
    case "fidget":
      return (
        `${video}${crop(layout.cam)},scale=${OUT_W}:${layout.camH}:flags=lanczos,format=yuv420p,setsar=1[top];` +
        `[1:v]scale=${OUT_W}:${OUT_H - layout.camH},format=yuv420p,setsar=1[bottom];` +
        `[top][bottom]vstack=shortest=1${subs}[v]`
      );
    case "blur":
      // The game a bit cropped at the sides so it fills more of the phone,
      // over a dark blurred copy, slightly above centre to leave room for captions.
      return (
        `${video}split=2[a][b];` +
        `[a]scale=${OUT_W / 4}:${OUT_H / 4}:force_original_aspect_ratio=increase,crop=${OUT_W / 4}:${OUT_H / 4},boxblur=12:3,eq=brightness=-0.18:saturation=1.2,scale=${OUT_W}:${OUT_H}[bg];` +
        `[b]scale=-2:${BLUR_GAME_H}:flags=lanczos,crop='min(iw,${OUT_W})':${BLUR_GAME_H}[fg];` +
        `[bg][fg]overlay=(W-w)/2:${BLUR_GAME_Y},setsar=1${subs}[v]`
      );
    case "image": {
      // Any shape of picture fits whole, over a blurred copy of itself; the
      // game is the middle of the frame, as tall as the stream.
      const h = layout.camH;
      const gameH = OUT_H - h;
      return (
        "[1:v]split=2[ia][ib];" +
        `[ia]scale=${OUT_W}:${h}:force_original_aspect_ratio=increase,crop=${OUT_W}:${h},boxblur=20:2[ibg];` +
        `[ib]scale=${OUT_W}:${h}:force_original_aspect_ratio=decrease:force_divisible_by=2[ifg];` +
        `[ibg][ifg]overlay=(W-w)/2:(H-h)/2,format=yuv420p,setsar=1[top];` +
        `${video}crop='min(iw,ih*${OUT_W}/${gameH})':ih,scale=${OUT_W}:${gameH}:flags=lanczos,format=yuv420p,setsar=1[bottom];` +
        `[top][bottom]vstack=shortest=1${subs}[v]`
      );
    }
  }
}

// Where the moment's name goes: on the seam between webcam and game, or just
// above the picture in the other layouts.
export const titleY = (layout: Layout) =>
  layout.kind === "split" || layout.kind === "image" || layout.kind === "fidget"
    ? layout.camH
    : layout.kind === "blur"
      ? BLUR_GAME_Y - 100
      : Math.round(OUT_H * 0.18);
