// The "satisfying" animation under a webcam-only stream: a ball bouncing
// inside rotating rings, each with a gap. When the ball slips out through a
// gap the ring shatters and the ball is free to hit the next one; once the
// last ring is gone a fresh set appears. Drawn in plain JS and piped to ffmpeg.
import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";

export const FIDGET_STYLES = ["random", "neon", "rainbow", "pastel", "fire", "ocean", "candy"] as const;
export type FidgetStyle = (typeof FIDGET_STYLES)[number];
type Palette = { bg: [string, string]; rings: string[]; ball: string; glow: number };

const PALETTES: Record<Exclude<FidgetStyle, "random">, Palette> = {
  neon: { bg: ["#0d0920", "#05040c"], rings: ["#ff2bd6", "#19f0ff", "#b6ff3b", "#ffe14d", "#8b5cf6", "#ff7a2b"], ball: "#ffffff", glow: 0.35 },
  rainbow: { bg: ["#101018", "#050508"], rings: ["#ff3b3b", "#ff9f1c", "#ffe14d", "#3ddc84", "#2fa8ff", "#8b5cf6", "#ff5fa2"], ball: "#ffffff", glow: 0.3 },
  pastel: { bg: ["#fff4fb", "#e8f0ff"], rings: ["#ff9ecf", "#9ed8ff", "#b9f5c4", "#ffe29a", "#c7b5ff", "#ffc29e"], ball: "#5b4b8a", glow: 0.12 },
  fire: { bg: ["#1f0703", "#070100"], rings: ["#ffe14d", "#ffb02e", "#ff7a1a", "#ff4d1a", "#e8202a", "#ff9a5c"], ball: "#fff4d6", glow: 0.4 },
  ocean: { bg: ["#04182a", "#01060d"], rings: ["#2de2c6", "#2fa8ff", "#6ee7ff", "#3b82f6", "#a5f3fc", "#14b8a6"], ball: "#ffffff", glow: 0.3 },
  candy: { bg: ["#2a0b3d", "#12041c"], rings: ["#ff6bcb", "#ffe14d", "#6bf2ff", "#b6f24a", "#ff9a6b", "#c08bff"], ball: "#ffffff", glow: 0.3 },
};

// Same clip, same animation; different clips, different ones.
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickPalette(style: FidgetStyle, random: () => number): Palette {
  const names = Object.keys(PALETTES) as (keyof typeof PALETTES)[];
  return PALETTES[style === "random" ? names[Math.floor(random() * names.length)] : style];
}

type Ring = { r: number; angle: number; spin: number; gap: number; color: number; alive: boolean };
type Shard = { x: number; y: number; vx: number; vy: number; life: number; size: number; color: number };

// The physics, separate from drawing so it can be tested and stepped to any time.
export class FidgetSim {
  readonly w: number;
  readonly h: number;
  readonly cx: number;
  readonly cy: number;
  rings: Ring[] = [];
  shards: Shard[] = [];
  ball = { x: 0, y: 0, vx: 0, vy: 0, r: 20, color: 0 };
  trail: { x: number; y: number }[] = [];
  time = 0;
  broken = 0;
  private sinceEscape = 0;
  private respawnAt = -1;
  private random: () => number;
  readonly thickness: number;
  private readonly maxR: number;

  constructor(w: number, h: number, seed: number) {
    this.w = w;
    this.h = h;
    // A little below the middle: the top of the panel is left for the title.
    this.cx = w / 2;
    this.cy = h * 0.63;
    this.maxR = Math.min(w / 2 - 40, this.cy - h * 0.28, h - this.cy - 20);
    this.thickness = Math.max(8, Math.round(this.maxR / 26));
    this.ball.r = Math.max(10, Math.round(this.maxR / 15));
    this.random = rng(seed);
    this.newSet();
  }

  private newSet() {
    const count = 6;
    const minR = this.ball.r * 3.2;
    this.rings = Array.from({ length: count }, (_, i) => ({
      r: minR + ((this.maxR - minR) * i) / (count - 1),
      angle: this.random() * Math.PI * 2,
      spin: (i % 2 ? -1 : 1) * (0.7 + this.random() * 0.9),
      // Wide enough to get through after a few bounces, never too easy.
      gap: 0.52 + this.random() * 0.2,
      color: i,
      alive: true,
    }));
    const a = this.random() * Math.PI * 2;
    const speed = 380 + this.random() * 160;
    Object.assign(this.ball, { x: this.cx, y: this.cy - this.ball.r, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, color: 0 });
    this.trail = [];
    this.sinceEscape = 0;
  }

  private inner() {
    return this.rings.find((r) => r.alive) ?? null;
  }

  step(dt: number) {
    this.time += dt;
    for (const ring of this.rings) ring.angle += ring.spin * dt;
    for (const s of this.shards) {
      s.vy += 900 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
    }
    this.shards = this.shards.filter((s) => s.life > 0);
    if (this.respawnAt >= 0) {
      if (this.time >= this.respawnAt) {
        this.respawnAt = -1;
        this.newSet();
      }
      return;
    }

    const b = this.ball;
    b.vy += 1100 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    this.sinceEscape += dt;
    const ring = this.inner();
    if (!ring) return;
    const dx = b.x - this.cx;
    const dy = b.y - this.cy;
    const d = Math.hypot(dx, dy);
    const wall = ring.r - this.thickness / 2 - b.r;
    if (d > wall) {
      // Stuck too long in one ring: its gap opens wider.
      const gap = ring.gap + Math.min(1.2, Math.max(0, this.sinceEscape - 10) * 0.08);
      const rel = (((Math.atan2(dy, dx) - ring.angle) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      const margin = (b.r * 0.8) / ring.r;
      if (Math.abs(rel) < gap / 2 - margin) {
        if (d > ring.r + this.thickness) this.shatter(ring);
        return;
      }
      if (d > ring.r + this.thickness / 2) {
        // Slipped past the edge of the gap: counts as through.
        this.shatter(ring);
        return;
      }
      const nx = dx / d;
      const ny = dy / d;
      const dot = b.vx * nx + b.vy * ny;
      if (dot > 0) {
        b.vx -= 2 * dot * nx;
        b.vy -= 2 * dot * ny;
        // A nudge along the wall from the spin, and a little extra energy, so
        // the ball never settles into a boring loop.
        const tx = -ny;
        const ty = nx;
        const kick = ring.spin * ring.r * 0.06;
        b.vx += tx * kick;
        b.vy += ty * kick;
        const speed = Math.hypot(b.vx, b.vy);
        const target = Math.min(1500, Math.max(520, speed * 1.015));
        b.vx *= target / speed;
        b.vy *= target / speed;
        b.color = ring.color;
      }
      b.x = this.cx + nx * wall;
      b.y = this.cy + ny * wall;
    }
  }

  private shatter(ring: Ring) {
    ring.alive = false;
    this.broken++;
    this.sinceEscape = 0;
    for (let i = 0; i < 70; i++) {
      const a = ring.angle + ring.gap / 2 + this.random() * (Math.PI * 2 - ring.gap);
      const out = 120 + this.random() * 360;
      this.shards.push({
        x: this.cx + Math.cos(a) * ring.r,
        y: this.cy + Math.sin(a) * ring.r,
        vx: Math.cos(a) * out + (this.random() - 0.5) * 120,
        vy: Math.sin(a) * out - 160 * this.random(),
        life: 0.7 + this.random() * 0.6,
        size: this.thickness * (0.5 + this.random() * 0.7),
        color: ring.color,
      });
    }
    if (!this.inner()) this.respawnAt = this.time + 0.6;
  }

  // Steps in small fixed steps up to `time` (seconds); never goes back.
  advanceTo(time: number) {
    const dt = 1 / 240;
    while (this.time + dt <= time) {
      this.step(dt);
      if (this.respawnAt < 0) {
        this.trail.push({ x: this.ball.x, y: this.ball.y });
        if (this.trail.length > 36) this.trail.shift();
      }
    }
  }
}

// ---------------------------------------------------------------- drawing --

const rgb = (hex: string): [number, number, number] => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

class Canvas {
  readonly w: number;
  readonly h: number;
  readonly px: Uint8Array;
  private bg: Uint8Array;

  constructor(w: number, h: number, palette: Palette) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 4);
    this.bg = new Uint8Array(w * h * 4);
    const [top, bottom] = [rgb(palette.bg[0]), rgb(palette.bg[1])];
    for (let y = 0; y < h; y++) {
      const t = y / (h - 1);
      for (let x = 0; x < w; x++) {
        // Vertical gradient, a soft light in the middle.
        const vx = (x - w / 2) / (w / 2);
        const vy = (y - h * 0.63) / (h / 2);
        const light = Math.max(0, 1 - Math.hypot(vx, vy)) * 0.1;
        const i = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) {
          const v = top[c] + (bottom[c] - top[c]) * t;
          this.bg[i + c] = Math.min(255, v + (255 - v) * light);
        }
        this.bg[i + 3] = 255;
      }
    }
  }

  clear() {
    this.px.set(this.bg);
  }

  private blend(i: number, c: [number, number, number], a: number) {
    const p = this.px;
    p[i] += (c[0] - p[i]) * a;
    p[i + 1] += (c[1] - p[i + 1]) * a;
    p[i + 2] += (c[2] - p[i + 2]) * a;
  }

  // A ring from r-t/2 to r+t/2 with a gap of `gap` radians centred on `angle`.
  ring(cx: number, cy: number, r: number, t: number, angle: number, gap: number, c: [number, number, number], alpha: number) {
    const ri = r - t / 2;
    const ro = r + t / 2;
    const y0 = Math.max(0, Math.floor(cy - ro - 1));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + ro + 1));
    const half = gap / 2;
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy;
      const xo = Math.sqrt(Math.max(0, (ro + 1) * (ro + 1) - dy * dy));
      const xi = Math.abs(dy) < ri - 1 ? Math.sqrt((ri - 1) * (ri - 1) - dy * dy) : 0;
      for (const [a, b] of [[-xo, -xi], [xi, xo]]) {
        const xa = Math.max(0, Math.floor(cx + a));
        const xb = Math.min(this.w - 1, Math.ceil(cx + b));
        for (let x = xa; x <= xb; x++) {
          const dx = x + 0.5 - cx;
          const d = Math.sqrt(dx * dx + dy * dy);
          let cover = Math.min(1, d - ri + 0.5, ro - d + 0.5);
          if (cover <= 0) continue;
          if (gap > 0) {
            const rel = Math.abs(((((Math.atan2(dy, dx) - angle) % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
            const edge = (rel - half) * d;
            if (edge <= -0.5) continue;
            cover = Math.min(cover, edge + 0.5);
          }
          this.blend((y * this.w + x) * 4, c, cover * alpha);
        }
      }
    }
  }

  disc(cx: number, cy: number, r: number, c: [number, number, number], alpha: number, soft = 1) {
    const x0 = Math.max(0, Math.floor(cx - r - soft));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + r + soft));
    const y0 = Math.max(0, Math.floor(cy - r - soft));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + r + soft));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        const cover = Math.min(1, (r - d) / soft + 0.5);
        if (cover > 0) this.blend((y * this.w + x) * 4, c, cover * alpha);
      }
    }
  }
}

export function drawFrame(canvas: Canvas, sim: FidgetSim, palette: Palette) {
  const colors = palette.rings.map(rgb);
  const ballColor = rgb(palette.ball);
  const t = sim.thickness;
  canvas.clear();
  // Rings appear with a quick grow when a new set starts.
  for (const ring of sim.rings) {
    if (!ring.alive) continue;
    const c = colors[ring.color % colors.length];
    if (palette.glow > 0) canvas.ring(sim.cx, sim.cy, ring.r, t * 3.2, ring.angle, ring.gap, c, palette.glow * 0.35);
    canvas.ring(sim.cx, sim.cy, ring.r, t, ring.angle, ring.gap, c, 1);
  }
  for (const s of sim.shards) {
    const c = colors[s.color % colors.length];
    canvas.disc(s.x, s.y, s.size / 2, c, Math.min(1, s.life * 1.6));
  }
  if (sim.rings.some((r) => r.alive)) {
    const b = sim.ball;
    const tint = colors[b.color % colors.length];
    sim.trail.forEach((p, i) => {
      const k = (i + 1) / sim.trail.length;
      if (i % 3 === 0) canvas.disc(p.x, p.y, b.r * (0.35 + 0.55 * k), tint, 0.22 * k);
    });
    if (palette.glow > 0) canvas.disc(b.x, b.y, b.r * 2, tint, palette.glow * 0.45, b.r * 1.2);
    canvas.disc(b.x, b.y, b.r, ballColor, 1);
  }
}

// Renders `seconds` of animation to an mp4 with no sound. `timeAt` maps each
// output second to the animation's own time, so cuts made later in the clip
// (dropped pauses) land on a continuous animation instead of a jump.
export async function renderFidget(opts: {
  ffmpeg: string;
  cwd: string;
  out: string;
  width: number;
  height: number;
  seconds: number;
  style: FidgetStyle;
  seed: number;
  timeAt?: (second: number) => number;
}) {
  const fps = 30;
  // Drawn at half size and scaled up: four times less work, still crisp.
  const w = Math.round(opts.width / 4) * 2;
  const h = Math.round(opts.height / 4) * 2;
  const random = rng(opts.seed);
  const palette = pickPalette(opts.style, random);
  const sim = new FidgetSim(w, h, opts.seed);
  const canvas = new Canvas(w, h, palette);
  const ff = spawn(
    opts.ffmpeg,
    [
      "-hide_banner", "-loglevel", "error", "-y",
      "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-r", String(fps), "-i", "-",
      "-vf", `scale=${opts.width}:${opts.height}:flags=lanczos,format=yuv420p`,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", String(fps),
      opts.out,
    ],
    { cwd: opts.cwd, windowsHide: true, stdio: ["pipe", "ignore", "pipe"] },
  );
  let stderr = "";
  ff.stderr.on("data", (d) => (stderr = (stderr + d).slice(-2000)));
  // A dead ffmpeg closes the pipe: the write error is expected, the exit code
  // below carries the cause.
  ff.stdin.on("error", () => {});
  let exited = false;
  let failure: Error | null = null;
  // Never rejects, so nobody can miss it while the frames are still drawn.
  const done = new Promise<void>((resolve) => {
    ff.on("error", (error) => {
      exited = true;
      failure ??= error;
      resolve();
    });
    ff.on("close", (code) => {
      exited = true;
      if (code !== 0) failure ??= new Error(`ffmpeg (анимация) завершился с кодом ${code}: ${stderr.trim()}`);
      resolve();
    });
  });
  const timer = setTimeout(() => {
    failure ??= new Error("ffmpeg (анимация) не ответил за 10 мин и был остановлен");
    ff.kill("SIGKILL");
  }, 10 * 60_000);
  const file = path.resolve(opts.cwd, opts.out);
  try {
    const frames = Math.ceil(opts.seconds * fps);
    for (let f = 0; f < frames && !exited; f++) {
      const at = opts.timeAt ? opts.timeAt(f / fps) : f / fps;
      sim.advanceTo(Math.max(sim.time, at));
      drawFrame(canvas, sim, palette);
      if (!ff.stdin.write(Buffer.from(canvas.px)) && !exited) {
        await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), done]);
      }
    }
    ff.stdin.end();
    await done;
    if (failure) throw failure;
  } catch (error) {
    ff.kill("SIGKILL");
    await done;
    rmSync(file, { force: true });
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
