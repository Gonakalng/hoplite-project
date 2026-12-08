import { existsSync } from "node:fs";
import path from "node:path";
import type * as OrtModule from "onnxruntime-node";
import { run } from "./tools.ts";

// Ultra-Light-Fast-Generic-Face-Detector-1MB (MIT), 640x480 input.
const MODEL = path.join(import.meta.dirname, "models", "face-rfb-640.onnx");
const W = 640;
const H = 480;

// Everything is in fractions of the source frame (0..1), so crops work for
// any stream resolution.
export type Box = { x: number; y: number; w: number; h: number; score: number };

let session: Promise<{ ort: typeof OrtModule; session: OrtModule.InferenceSession }> | null = null;
// The native module is loaded here and not at start-up: where it can't load
// (no VC++ runtime, an antivirus took the file) only face detection fails, and
// the layout falls back to a blurred background. A failed load is not kept:
// the next clip tries again.
const getSession = () => {
  const created = (session ??= import("onnxruntime-node").then(async (ort) => ({
    ort,
    session: await ort.InferenceSession.create(MODEL, { logSeverityLevel: 3 }),
  })));
  created.catch(() => {
    if (session === created) session = null;
  });
  return created;
};

const iou = (a: Box, b: Box) => {
  const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const inter = ix * iy;
  return inter / (a.w * a.h + b.w * b.h - inter);
};

function nms(boxes: Box[], threshold = 0.3) {
  const kept: Box[] = [];
  for (const box of [...boxes].sort((a, b) => b.score - a.score)) {
    if (kept.every((k) => iou(k, box) < threshold)) kept.push(box);
  }
  return kept;
}

// Runs the detector on one 640x480 picture made from the `crop` part of the
// frame (fractions), fitted without stretching and padded below/right.
async function detectInRegion(
  frame: Uint8Array,
  fw: number,
  fh: number,
  crop: { x: number; y: number; w: number; h: number },
  minScore = 0.8,
) {
  const sx = crop.x * fw;
  const sy = crop.y * fh;
  const sw = crop.w * fw;
  const sh = crop.h * fh;
  const scale = Math.min(W / sw, H / sh);
  const dw = Math.floor(sw * scale);
  const dh = Math.floor(sh * scale);
  const input = new Float32Array(3 * W * H);
  for (let y = 0; y < dh; y++) {
    const srcY = Math.min(fh - 1, Math.floor(sy + (y + 0.5) / scale));
    for (let x = 0; x < dw; x++) {
      const srcX = Math.min(fw - 1, Math.floor(sx + (x + 0.5) / scale));
      const src = (srcY * fw + srcX) * 3;
      const dst = y * W + x;
      for (let c = 0; c < 3; c++) input[c * W * H + dst] = (frame[src + c] - 127) / 128;
    }
  }
  const { ort, session: s } = await getSession();
  const out = await s.run({ input: new ort.Tensor("float32", input, [1, 3, H, W]) });
  const scores = out.scores.data as Float32Array;
  const boxes = out.boxes.data as Float32Array;
  const found: Box[] = [];
  // Model boxes are fractions of the 640x480 input; map them back to the frame.
  const kx = (W / dw) * crop.w;
  const ky = (H / dh) * crop.h;
  for (let i = 0; i < scores.length / 2; i++) {
    const score = scores[i * 2 + 1];
    if (score < minScore) continue;
    const [x1, y1, x2, y2] = boxes.subarray(i * 4, i * 4 + 4);
    found.push({ x: crop.x + x1 * kx, y: crop.y + y1 * ky, w: (x2 - x1) * kx, h: (y2 - y1) * ky, score });
  }
  return found;
}

// The whole frame finds big faces; four overlapping zoomed-in quarters find
// the small webcam overlays most streamers use.
const REGIONS = [
  { x: 0, y: 0, w: 1, h: 1 },
  { x: 0, y: 0, w: 0.55, h: 0.55 },
  { x: 0.45, y: 0, w: 0.55, h: 0.55 },
  { x: 0, y: 0.45, w: 0.55, h: 0.55 },
  { x: 0.45, y: 0.45, w: 0.55, h: 0.55 },
];

async function detectInFrame(frame: Uint8Array, fw: number, fh: number) {
  const found: Box[] = [];
  for (const region of REGIONS) found.push(...(await detectInRegion(frame, fw, fh, region)));
  return nms(found);
}

// Grabs `count` evenly spaced frames from the clip and finds faces on each.
export async function facesInClip(opts: {
  ffmpeg: string;
  cwd: string;
  input: string;
  offset: number;
  duration: number;
  count?: number;
}) {
  const count = opts.count ?? 8;
  const FW = 1280;
  const { stdout, stderr } = await run(
    opts.ffmpeg,
    [
      "-hide_banner",
      "-i", opts.input,
      // Cut in the filter, not with -ss: after an input seek the video starts
      // at a later keyframe than the requested time (as in cutter.ts).
      "-vf",
      `trim=start=${opts.offset.toFixed(3)}:duration=${opts.duration.toFixed(3)},setpts=PTS-${opts.offset.toFixed(3)}/TB,` +
        `fps=${(count / opts.duration).toFixed(4)},scale=${FW}:-2`,
      "-frames:v", String(count),
      "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
    ],
    { cwd: opts.cwd, timeoutMs: 3 * 60_000 },
  );
  const size = /Video: .*?(\d{2,5})x(\d{2,5})/.exec(stderr);
  if (!size) throw new Error("не удалось узнать размер кадра");
  const aspect = Number(size[1]) / Number(size[2]);
  const FH = 2 * Math.round(FW / aspect / 2);
  const frameBytes = FW * FH * 3;
  const frames: Box[][] = [];
  const gray: Uint8Array[] = [];
  for (let at = 0; at + frameBytes <= stdout.length; at += frameBytes) {
    const rgb = stdout.subarray(at, at + frameBytes);
    frames.push(await detectInFrame(rgb, FW, FH));
    const g = new Uint8Array(FW * FH);
    for (let i = 0; i < g.length; i++) g[i] = (rgb[i * 3] * 3 + rgb[i * 3 + 1] * 6 + rgb[i * 3 + 2]) / 10;
    gray.push(g);
  }
  return { frames, aspect, pictures: { gray, width: FW, height: FH } satisfies Frames };
}

// The webcam is where faces stay put for the whole clip. Faces in the game or
// in passing video move around and show up in only some frames.
export function findWebcamFaces(frames: Box[][]): Box[] {
  type Track = { boxes: Box[] };
  const tracks: Track[] = [];
  for (const faces of frames) {
    for (const face of faces) {
      const track = tracks.find((t) => iou(t.boxes.at(-1)!, face) > 0.3);
      if (track) track.boxes.push(face);
      else tracks.push({ boxes: [face] });
    }
  }
  const steady = tracks
    .filter((t) => t.boxes.length >= Math.max(2, frames.length * 0.5))
    .map((t) => {
      const avg = (k: "x" | "y" | "w" | "h" | "score") =>
        t.boxes.reduce((sum, b) => sum + b[k], 0) / t.boxes.length;
      const xs = t.boxes.map((b) => b.x + b.w / 2);
      const ys = t.boxes.map((b) => b.y + b.h / 2);
      const spread = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      // A live person always moves a little; a face that doesn't move by even
      // a few pixels is a picture (ad banner, avatar, statue).
      const still = spread < 0.0015;
      return { x: avg("x"), y: avg("y"), w: avg("w"), h: avg("h"), score: avg("score") * t.boxes.length * (still ? 0.3 : 1), still };
    })
    .sort((a, b) => b.score - a.score);
  const main = steady[0];
  if (!main) return [];
  // Co-streamers sitting next to the main face share the webcam.
  return steady.filter(
    (f) =>
      (f === main || !f.still) &&
      f.h > main.h * 0.5 &&
      f.h < main.h * 2 &&
      Math.abs(f.x + f.w / 2 - (main.x + main.w / 2)) < main.w * 4 &&
      Math.abs(f.y + f.h / 2 - (main.y + main.h / 2)) < main.h * 2,
  );
}

export type Frames = { gray: Uint8Array[]; width: number; height: number };

// Finds the webcam overlay's rectangle around the faces: on each side, the
// nearest long straight edge that holds on most frames. Only frames that
// show the webcam face are used, so scene transitions don't hide the edges.
// Sides without such an edge stay null.
export function findWebcamRect(pictures: Frames, faces: Box[], frames?: Box[][]) {
  const { width: fw, height: fh } = pictures;
  if (faces.length === 0) return null;
  const main = faces[0];
  const gray = pictures.gray.filter((_, i) => !frames || frames[i]?.some((f) => iou(f, main) > 0.2));
  if (gray.length === 0) return null;
  const fx1 = Math.min(...faces.map((f) => f.x)) * fw;
  const fy1 = Math.min(...faces.map((f) => f.y)) * fh;
  const fx2 = Math.max(...faces.map((f) => f.x + f.w)) * fw;
  const fy2 = Math.max(...faces.map((f) => f.y + f.h)) * fh;
  const faceW = main.w * fw;
  const faceH = main.h * fh;
  const px = (g: Uint8Array, x: number, y: number) => g[y * fw + x];

  // Mean brightness jump between line `at` and the one before it, along the
  // span, averaged over the frames.
  const jump = (vertical: boolean, at: number, from: number, to: number) => {
    const a0 = Math.max(0, Math.round(from));
    const a1 = Math.min(vertical ? fh : fw, Math.round(to));
    if (a1 - a0 < 4 || at < 1 || at >= (vertical ? fw : fh)) return 0;
    let sum = 0;
    for (const g of gray) {
      for (let i = a0; i < a1; i++) {
        sum += vertical ? Math.abs(px(g, at, i) - px(g, at - 1, i)) : Math.abs(px(g, i, at) - px(g, i, at - 1));
      }
    }
    return sum / gray.length / (a1 - a0);
  };
  // A border is a sharp ridge: clearly stronger than the lines a few pixels
  // away on both sides. Soft room details and gradients are not. Returns its
  // strength, or 0.
  const ridge = (vertical: boolean, at: number, from: number, to: number) => {
    const here = Math.max(jump(vertical, at, from, to), jump(vertical, at + 1, from, to));
    if (here < 10) return 0;
    const around = Math.max(jump(vertical, at - 3, from, to), jump(vertical, at + 4, from, to));
    return here >= around * 2.5 ? here : 0;
  };

  // The overlay border separates two unrelated pictures along a perfectly
  // straight line, so it is among the strongest ridges around the face;
  // shoulders, hair and furniture are weaker. Take the nearest ridge that is
  // close in strength to the strongest one. The frame edge counts as a weak
  // ridge, so an overlay in the corner still gets a side.
  const search = (vertical: boolean, start: number, end: number, from: number, to: number) => {
    const step = start < end ? 1 : -1;
    const limit = vertical ? fw : fh;
    const found: { at: number; strength: number }[] = [];
    for (let at = Math.round(start); at !== Math.round(end); at += step) {
      if (at <= 0 || at >= limit) {
        found.push({ at: at <= 0 ? 0 : limit, strength: 10 });
        break;
      }
      const strength = ridge(vertical, at, from, to);
      if (strength > 0) found.push({ at, strength });
    }
    const best = Math.max(0, ...found.map((f) => f.strength));
    return found.find((f) => f.strength >= best * 0.6)?.at ?? null;
  };

  // Top first: above the head there is usually just wall, so the border is
  // clean. Then the sides along a tall strip from that border down past the
  // chin, then the bottom along the whole width found.
  const top = search(false, fy1, fy1 - faceH * 5, fx1 - faceW, fx2 + faceW);
  const rowSpan: [number, number] = [top !== null ? top + 4 : fy1 - faceH, fy2 + faceH * 0.5];
  const left = search(true, fx1 - faceW * 0.5, fx1 - faceW * 10, ...rowSpan);
  const right = search(true, fx2 + faceW * 0.5, fx2 + faceW * 10, ...rowSpan);
  const colSpan: [number, number] = [
    left !== null ? left + 4 : fx1 - faceW,
    right !== null ? right - 4 : fx2 + faceW,
  ];
  const bottom = search(false, fy2, fy2 + faceH * 6, ...colSpan);
  // Stay a couple of pixels inside the border so it doesn't show.
  return {
    left: left === null ? null : (left + 2) / fw,
    right: right === null ? null : (right - 2) / fw,
    top: top === null ? null : (top + 2) / fh,
    bottom: bottom === null ? null : (bottom - 2) / fh,
  };
}

export type WebcamRect = NonNullable<ReturnType<typeof findWebcamRect>>;

// Motion is the more reliable sign of the border; sharp lines fill in the
// sides where the game sat still.
export function mergeRects(byMotion: WebcamRect | null, byEdges: WebcamRect | null): WebcamRect | null {
  if (!byMotion) return byEdges;
  if (!byEdges) return byMotion;
  return {
    left: byMotion.left ?? byEdges.left,
    right: byMotion.right ?? byEdges.right,
    top: byMotion.top ?? byEdges.top,
    bottom: byMotion.bottom ?? byEdges.bottom,
  };
}

// Frames from across the last minutes of the stream, to see which parts of
// the picture change (the game) and which don't (the webcam's room).
export type Motion = { frames: Uint8Array[]; width: number; height: number };

export async function motionMap(ffmpeg: string, allFiles: string[], width = 1280, samples = 16): Promise<Motion | null> {
  // The recorder prunes old segments, possibly while a clip waits its turn.
  const files = allFiles.filter((f) => existsSync(f));
  if (files.length < 4) return null;
  const count = Math.min(samples, files.length);
  const picked = Array.from({ length: count }, (_, i) => files[Math.floor((i * (files.length - 1)) / Math.max(1, count - 1))]);
  const frames: Uint8Array[] = [];
  let height = 0;
  for (const file of new Set(picked)) {
    const { stdout, code } = await run(
      ffmpeg,
      ["-hide_banner", "-loglevel", "error", "-i", file, "-frames:v", "1", "-vf", `scale=${width}:-2`, "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1"],
      { allowFailure: true, timeoutMs: 60_000 },
    );
    if (code !== 0 || stdout.length === 0 || stdout.length % width !== 0) continue;
    height = stdout.length / width;
    frames.push(new Uint8Array(stdout));
  }
  return frames.length >= 4 ? { frames, width, height } : null;
}

// The webcam overlay's borders from motion: going out from the face, the
// first line where a still picture (the room) meets a changing one (the
// game). Chairs, curtains and shelves are still on both sides, game edges are
// changing on both sides, so neither is mistaken for the border. Returns null
// sides where no such line was found, and null if the game hardly moved.
export function findWebcamRectByMotion(motion: Motion, faces: Box[]) {
  if (faces.length === 0) return null;
  const { width: fw, height: fh } = motion;
  const main = faces[0];
  const fx1 = Math.min(...faces.map((f) => f.x)) * fw;
  const fy1 = Math.min(...faces.map((f) => f.y)) * fh;
  const fx2 = Math.max(...faces.map((f) => f.x + f.w)) * fw;
  const fy2 = Math.max(...faces.map((f) => f.y + f.h)) * fh;
  const faceW = main.w * fw;
  const faceH = main.h * fh;

  // Drop frames where the webcam isn't there (scene changes, "be right
  // back"): the area around the face differs from what most frames show.
  const px0 = Math.max(0, Math.round(fx1 - faceW));
  const px1 = Math.min(fw, Math.round(fx2 + faceW));
  const py0 = Math.max(0, Math.round(fy1 - faceH));
  const py1 = Math.min(fh, Math.round(fy2 + faceH * 0.5));
  const patch = (f: Uint8Array) => {
    const out: number[] = [];
    for (let y = py0; y < py1; y += 2) for (let x = px0; x < px1; x += 2) out.push(f[y * fw + x]);
    return out;
  };
  const patches = motion.frames.map(patch);
  const reference = patches[0].map((_, i) => {
    const values = patches.map((p) => p[i]).sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  });
  const frames = motion.frames.filter((_, k) => {
    const diff = patches[k].reduce((s, v, i) => s + Math.abs(v - reference[i]), 0) / reference.length;
    return diff < 30;
  });
  if (frames.length < 4) return null;
  const std = new Float32Array(fw * fh);
  for (let i = 0; i < std.length; i++) {
    let sum = 0;
    let sq = 0;
    for (const f of frames) {
      sum += f[i];
      sq += f[i] * f[i];
    }
    const mean = sum / frames.length;
    std[i] = Math.sqrt(Math.max(0, sq / frames.length - mean * mean));
  }

  // Mean motion in a band of lines [a, b) along the span.
  const band = (vertical: boolean, a: number, b: number, from: number, to: number) => {
    const limit = vertical ? fw : fh;
    const s0 = Math.max(0, Math.round(from));
    const s1 = Math.min(vertical ? fh : fw, Math.round(to));
    let sum = 0;
    let n = 0;
    for (let at = Math.max(0, a); at < Math.min(limit, b); at++) {
      for (let i = s0; i < s1; i++) {
        sum += vertical ? std[i * fw + at] : std[at * fw + i];
        n++;
      }
    }
    return n ? sum / n : NaN;
  };

  const search = (vertical: boolean, start: number, end: number, from: number, to: number) => {
    const step = start < end ? 1 : -1;
    const limit = vertical ? fw : fh;
    for (let at = Math.round(start); at !== Math.round(end); at += step) {
      if (at <= 1 || at >= limit - 1) return at <= 1 ? 0 : limit;
      // `at` is the first line outside the webcam when going in `step` direction.
      const inside = step > 0 ? band(vertical, at - 6, at - 1, from, to) : band(vertical, at + 2, at + 7, from, to);
      const outside = step > 0 ? band(vertical, at + 1, at + 6, from, to) : band(vertical, at - 5, at, from, to);
      if (outside > 12 && outside - inside > 12 && inside < outside * 0.6) return step > 0 ? at : at + 1;
    }
    return null;
  };

  const top = search(false, fy1 - faceH * 0.3, fy1 - faceH * 6, fx1 - faceW, fx2 + faceW);
  const rows: [number, number] = [top !== null ? top + 6 : fy1 - faceH * 0.5, fy2 + faceH * 0.3];
  const left = search(true, fx1 - faceW * 0.5, fx1 - faceW * 12, ...rows);
  const right = search(true, fx2 + faceW * 0.5, fx2 + faceW * 12, ...rows);
  const cols: [number, number] = [
    left !== null ? left + 6 : fx1 - faceW,
    right !== null ? right - 6 : fx2 + faceW,
  ];
  const bottom = search(false, fy2 + faceH * 0.3, fy2 + faceH * 8, ...cols);
  if (top === null && left === null && right === null && bottom === null) return null;
  return {
    left: left === null ? null : (left + 2) / fw,
    right: right === null ? null : (right - 2) / fw,
    top: top === null ? null : (top + 2) / fh,
    bottom: bottom === null ? null : (bottom - 2) / fh,
  };
}
