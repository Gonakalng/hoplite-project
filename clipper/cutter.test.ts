import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { defaults } from "./config.ts";
import { cutClip } from "./cutter.ts";
import { motionMap } from "./face.ts";
import { probe, removeQuietly, sweepLeftovers } from "./finish.ts";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
const opts = { skip: !hasFfmpeg, timeout: 180_000 };

const root = mkdtempSync(path.join(tmpdir(), "cutter-"));
const buffer = path.join(root, "buffer");
const images = path.join(root, "images");
const W0 = 1_000_000_000;
let segments: { file: string; session: number; wallStart: number; wallEnd: number }[] = [];

const ff = (args: string[], cwd = buffer) => {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { cwd, timeout: 60_000, killSignal: "SIGKILL" });
  assert.equal(r.status, 0, r.stderr.toString());
};

before(() => {
  if (!hasFfmpeg) return;
  mkdirSync(buffer, { recursive: true });
  mkdirSync(images, { recursive: true });
  // 16 s with a keyframe every 2 s, cut into 2 s segments like the recorder does.
  ff([
    "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=30", "-f", "lavfi", "-i", "sine=frequency=1000",
    "-t", "16", "-c:v", "libx264", "-g", "60", "-keyint_min", "60", "-sc_threshold", "0", "-preset", "ultrafast",
    "-c:a", "aac", "-f", "mpegts", "src.ts",
  ]);
  ff(["-i", "src.ts", "-c", "copy", "-f", "segment", "-segment_time", "2", "s_%03d.ts"]);
  segments = readdirSync(buffer)
    .filter((f) => /^s_\d+\.ts$/.test(f))
    .sort()
    .map((f, i) => ({ file: path.join(buffer, f), session: 1, wallStart: W0 + i * 2000, wallEnd: W0 + (i + 1) * 2000 }));
  ff(["-f", "lavfi", "-i", "testsrc=size=200x100:rate=1", "-frames:v", "1", path.join(images, "good.png")], root);
  const png = readFileSync(path.join(images, "good.png"));
  // A signature followed by junk is what `-loop 1` never finishes on.
  writeFileSync(path.join(images, "junk.png"), Buffer.concat([png.subarray(0, 8), Buffer.from("not a picture ".repeat(100))]));
  ff(["-f", "lavfi", "-i", "testsrc2=size=200x100:rate=10", "-t", "2", "-c:v", "libx264", path.join(images, "whole.mp4")], root);
  writeFileSync(path.join(images, "cut.mp4"), readFileSync(path.join(images, "whole.mp4")).subarray(0, 600));
});

after(() => rmSync(root, { recursive: true, force: true }));

function cut(name: string, patch: (c: typeof defaults) => void, from = W0 + 700) {
  const config = structuredClone(defaults);
  config.workDir = root;
  config.clip.layout = "blur";
  config.clip.title = false;
  config.clip.smartCut = false;
  config.subtitles.enabled = false;
  config.select.enabled = false;
  patch(config);
  const logs: string[] = [];
  const out = path.join(root, "clips", `${name}.mp4`);
  mkdirSync(path.dirname(out), { recursive: true });
  const result = cutClip({
    ffmpeg: "ffmpeg", segments: segments.slice(0, 6), history: segments, from, to: from + 6000, at: from + 3000,
    out, config, log: (m) => logs.push(m),
  });
  return { result, logs, out };
}

test("the clip's video and audio start together and last as long", opts, async () => {
  for (const offset of [0, 700, 1300]) {
    const { result, out } = cut(`sync${offset}`, () => {}, W0 + offset);
    await result;
    const streams = spawnSync(
      "ffprobe",
      ["-v", "error", "-show_entries", "stream=codec_type,duration", "-of", "csv=p=0", out],
      { timeout: 30_000, killSignal: "SIGKILL" },
    ).stdout.toString();
    const [video, audio] = ["video", "audio"].map((kind) => Number(new RegExp(`${kind},([\\d.]+)`).exec(streams)![1]));
    assert.ok(Math.abs(video - 6) < 0.05, `video ${video} s at offset ${offset}`);
    assert.ok(Math.abs(video - audio) < 0.05, `video ${video} s, audio ${audio} s at offset ${offset}`);
  }
});

// Picture brightness grows with media time (20 + 15 per second), so the first
// frame of a clip tells the second it was cut from.
const lumaAt = (file: string) => {
  const r = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-i", file, "-frames:v", "1", "-vf", "crop=2:2:540:960", "-pix_fmt", "yuv420p", "-f", "rawvideo", "-"],
    { timeout: 30_000, killSignal: "SIGKILL" },
  );
  assert.equal(r.status, 0, r.stderr.toString());
  return (r.stdout[0] - 20) / 15;
};

test("the clip starts at the media second the captions are timed against, whatever a segment's wall clock says", opts, async () => {
  const ramp = path.join(root, "ramp");
  mkdirSync(ramp, { recursive: true });
  ff(
    [
      "-f", "lavfi", "-i", "color=c=black:s=320x180:r=30,format=yuv420p,geq=lum='20+15*T':cb=128:cr=128",
      "-f", "lavfi", "-i", "sine=frequency=1000",
      "-t", "16", "-c:v", "libx264", "-g", "60", "-keyint_min", "60", "-sc_threshold", "0", "-preset", "ultrafast",
      "-c:a", "aac", "-f", "mpegts", "ramp.ts",
    ],
    ramp,
  );
  ff(["-i", "ramp.ts", "-c", "copy", "-f", "segment", "-segment_time", "2", "r_%03d.ts"], ramp);
  // The recorder stamps a segment with the poll time minus its length: up to 0.5 s off.
  const jitter: Record<number, number> = { 4: -700 };
  const ramped = readdirSync(ramp)
    .filter((f) => /^r_\d+\.ts$/.test(f))
    .sort()
    .map((f, i) => ({ file: path.join(ramp, f), session: 1, wallStart: W0 + i * 2000 + (jitter[i] ?? 0), wallEnd: W0 + (i + 1) * 2000 }));

  const config = structuredClone(defaults);
  config.workDir = root;
  config.clip.layout = "blur";
  config.clip.title = false;
  config.clip.smartCut = false;
  config.clip.maxSeconds = 6;
  config.subtitles.enabled = false;
  config.select.enabled = false;
  const out = path.join(root, "clips", "ramp.mp4");
  mkdirSync(path.dirname(out), { recursive: true });
  // A 14 s window with the moment at its end: the last 6 s are cut, from media second 8.
  const done = await cutClip({
    ffmpeg: "ffmpeg", segments: ramped, history: ramped, from: W0, to: W0 + 14_000, at: W0 + 13_000,
    out, config, log: () => {},
  });
  assert.ok(!done.rejected);
  const start = lumaAt(out);
  assert.ok(Math.abs(start - 8) < 0.2, `the clip starts at media second ${start.toFixed(2)}, expected 8`);
});

test("a damaged picture instead of the webcam falls back to the blurred layout", opts, async () => {
  const { result, logs } = cut("junk-image", (c) => {
    c.clip.layout = "image";
    c.clip.image = "junk.png";
  });
  const done = await result;
  assert.ok(!done.rejected);
  assert.equal(done.layout.kind, "blur");
  assert.ok(logs.some((l) => l.includes("повреждена")), logs.join("\n"));
});

test("a damaged banner is skipped and the clip is still made", opts, async () => {
  const { result, logs, out } = cut("junk-banner", (c) => {
    c.clip.banner = "cut.mp4";
  });
  const done = await result;
  assert.ok(!done.rejected);
  assert.ok(logs.some((l) => l.includes("баннер повреждён")), logs.join("\n"));
  assert.ok(Math.abs(done.duration - 6) < 0.2, `duration ${done.duration}`);
  assert.ok(existsSync(out));
});

test("a good banner goes in front of the clip", opts, async () => {
  const { result, logs, out } = cut("banner", (c) => {
    c.clip.banner = "good.png";
    c.clip.bannerSeconds = 2;
  });
  const done = await result;
  assert.ok(!done.rejected);
  assert.ok(logs.some((l) => l.includes("баннер в начале")), logs.join("\n"));
  const info = await probe("ffmpeg", out);
  assert.ok(info.video && info.audio);
  assert.ok(Math.abs(done.duration - 8) < 0.3, `duration ${done.duration}`);
});

test("when finishing fails the encoded clip is kept", opts, async () => {
  const clips = path.join(root, "clips");
  mkdirSync(clips, { recursive: true });
  // The finishing step can't write its main part where a folder sits.
  mkdirSync(path.join(clips, ".kept.main.mp4"));
  const { result, logs, out } = cut("kept", (c) => {
    c.clip.banner = "good.png";
  });
  const done = await result;
  assert.ok(!done.rejected);
  assert.ok(logs.some((l) => l.includes("оставляю клип как есть")), logs.join("\n"));
  const real = (await probe("ffmpeg", out)).seconds;
  assert.ok(Math.abs(real - 6) < 0.2, `kept clip lasts ${real} s`);
  assert.ok(Math.abs(done.duration - real) < 0.01, `reported ${done.duration} s, real ${real} s`);
  assert.deepEqual(readdirSync(buffer).filter((f) => !/^s_\d+\.ts$|^src\.ts$/.test(f)), []);
  assert.deepEqual(readdirSync(clips).filter((f) => f.startsWith(".kept.") && f !== ".kept.main.mp4"), []);
});

test("start-up sweeps the parts an interrupted finish left in the clips folder, and nothing else", () => {
  const clips = mkdtempSync(path.join(root, "sweep-"));
  const leftovers = [".a_2026.banner.mp4", ".a_2026.main.mp4", ".a_2026.parts.txt", ".b.c.main.mp4"];
  const keep = [
    "a_2026.mp4",
    "clips.json",
    "a_2026.banner.mp4",
    ".hidden",
    ".a_2026.mp4",
    ".a_2026.body.mp4",
    ".a_2026.parts.txt.bak",
    "notes.parts.txt",
    "..main.txt",
  ];
  for (const name of [...leftovers, ...keep]) writeFileSync(path.join(clips, name), "x");
  // A folder with a leftover's name is not a leftover.
  mkdirSync(path.join(clips, ".dir.main.mp4"));
  sweepLeftovers(clips);
  assert.deepEqual(readdirSync(clips).sort(), [...keep, ".dir.main.mp4"].sort());
  sweepLeftovers(clips);
  sweepLeftovers(path.join(clips, "missing"));
});

test("clean-up never throws, so a finished clip can't fail on a file an antivirus holds", () => {
  const dir = mkdtempSync(path.join(root, "busy-"));
  writeFileSync(path.join(dir, "inside"), "x");
  // A folder can't be removed as a file: the same kind of error as a locked file.
  assert.throws(() => rmSync(dir, { force: true }));
  removeQuietly(dir);
  removeQuietly(path.join(dir, "inside"));
  removeQuietly(path.join(dir, "never-existed"));
  assert.ok(!existsSync(path.join(dir, "inside")));
});

test("the face model's native module is not loaded until a face is looked for", () => {
  const code =
    "import './clipper/face.ts';import {createRequire} from 'node:module';" +
    "console.log(Object.keys(createRequire(import.meta.url).cache).some((k) => k.includes('onnxruntime-node')))";
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", code], { cwd: path.join(import.meta.dirname, ".."), timeout: 60_000, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), "false");
});

test("motion sampling skips segments that were pruned", opts, async () => {
  const missing = Array.from({ length: 20 }, (_, i) => path.join(buffer, `gone_${i}.ts`));
  const kept = segments.slice(0, 4).map((s) => s.file);
  const motion = await motionMap("ffmpeg", [...missing, ...kept], 320);
  assert.ok(motion && motion.frames.length === 4, `frames: ${motion?.frames.length}`);
  assert.equal(await motionMap("ffmpeg", [...missing, ...kept.slice(0, 3)], 320), null);
});
