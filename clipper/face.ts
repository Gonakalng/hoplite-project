import path from "node:path";
import * as ort from "onnxruntime-node";
import { run } from "./tools.ts";

// Ultra-Light-Fast-Generic-Face-Detector-1MB (MIT), 640x480 input.
const MODEL = path.join(import.meta.dirname, "models", "face-rfb-640.onnx");
const W = 640;
const H = 480;

// Everything is in fractions of the source frame (0..1), so crops work for
// any stream resolution.
export type Box = { x: number; y: number; w: number; h: number; score: number };

let session: Promise<ort.InferenceSession> | null = null;
const getSession = () => (session ??= ort.InferenceSession.create(MODEL, { logSeverityLevel: 3 }));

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
  const s = await getSession();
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
      "-ss", opts.offset.toFixed(2),
      "-t", opts.duration.toFixed(2),
      "-vf", `fps=${(count / opts.duration).toFixed(4)},scale=${FW}:-2`,
      "-frames:v", String(count),
      "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
    ],
    { cwd: opts.cwd },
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

// Finds the webcam overlay's rectangle around the faces: the nearest long
// straight edge on each side that holds across all sampled frames. Sides
// without such an edge stay null.
export function findWebcamRect(frames: Frames, faces: Box[]) {
  const { gray, width: fw, height: fh } = frames;
  if (gray.length === 0 || faces.length === 0) return null;
  const fx1 = Math.min(...faces.map((f) => f.x)) * fw;
  const fy1 = Math.min(...faces.map((f) => f.y)) * fh;
  const fx2 = Math.max(...faces.map((f) => f.x + f.w)) * fw;
  const fy2 = Math.max(...faces.map((f) => f.y + f.h)) * fh;
  const faceW = fx2 - fx1;
  const faceH = fy2 - fy1;
  const px = (g: Uint8Array, x: number, y: number) => g[y * fw + x];
  const THRESHOLD = 20;
  const NEEDED = 0.75;

  // Share of the span (over all frames) where brightness jumps between line
  // `at` and the one before it.
  const strength = (vertical: boolean, at: number, from: number, to: number) => {
    let hits = 0;
    let total = 0;
    for (const g of gray) {
      for (let i = Math.max(0, Math.round(from)); i < Math.min(vertical ? fh : fw, Math.round(to)); i++) {
        const a = vertical ? px(g, at, i) : px(g, i, at);
        const b = vertical ? px(g, at - 1, i) : px(g, i, at - 1);
        if (Math.abs(a - b) > THRESHOLD) hits++;
        total++;
      }
    }
    return total ? hits / total : 0;
  };

  const search = (vertical: boolean, start: number, end: number, from: number, to: number) => {
    const step = start < end ? 1 : -1;
    const limit = vertical ? fw : fh;
    for (let at = Math.round(start); at !== Math.round(end); at += step) {
      if (at <= 0 || at >= limit) return at <= 0 ? 0 : limit;
      if (strength(vertical, at, from, to) >= NEEDED) return at;
    }
    return null;
  };

  // Rows/columns to test along: across the face, where the overlay surely is.
  const rows: [number, number] = [fy1 - faceH * 0.3, fy2 + faceH * 0.3];
  const cols: [number, number] = [fx1 - faceW * 0.2, fx2 + faceW * 0.2];
  const left = search(true, fx1 - faceW * 0.3, fx1 - faceW * 4, ...rows);
  const right = search(true, fx2 + faceW * 0.3, fx2 + faceW * 4, ...rows);
  const top = search(false, fy1 - faceH * 0.4, fy1 - faceH * 3, ...cols);
  const bottom = search(false, fy2 + faceH * 0.4, fy2 + faceH * 4, ...cols);
  // Stay a couple of pixels inside the border so it doesn't show.
  return {
    left: left === null ? null : (left + 2) / fw,
    right: right === null ? null : (right - 2) / fw,
    top: top === null ? null : (top + 2) / fh,
    bottom: bottom === null ? null : (bottom - 2) / fh,
  };
}

export type WebcamRect = NonNullable<ReturnType<typeof findWebcamRect>>;
