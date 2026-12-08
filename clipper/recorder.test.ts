import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { Config } from "./config.ts";
import {
  firstUrl,
  killTrackedChildren,
  layoutSegments,
  limiter,
  meanVolume,
  readNewLines,
  reconnectDelay,
  Recorder,
  type Segment,
  trackChild,
} from "./recorder.ts";

// Old segments (10 minutes and more behind `now`) plus one fresh one.
function setup(tools = { ffmpeg: "ffmpeg", ytDlp: "yt-dlp" }, log: (msg: string) => void = () => {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "recorder-"));
  const now = Date.now();
  const recorder = new Recorder(
    "https://example.com/live",
    dir,
    tools,
    { bufferMinutes: 2, quality: "best", segmentSeconds: 2 } as Config,
    log,
    () => {},
  );
  const segments: Segment[] = [];
  for (let i = 0; i < 6; i++) {
    const file = path.join(dir, `s1_${i}.ts`);
    writeFileSync(file, "x");
    const wallEnd = now - (10 - i) * 60_000;
    segments.push({ file, session: 1, wallStart: wallEnd - 2000, wallEnd });
  }
  const fresh = path.join(dir, "s1_fresh.ts");
  writeFileSync(fresh, "x");
  segments.push({ file: fresh, session: 1, wallStart: now - 2000, wallEnd: now });
  recorder.segments = [...segments];
  const prune = () => (recorder as unknown as { prune(): void }).prune();
  return { dir, now, recorder, prune, segments };
}

test("prune drops what is older than the buffer", () => {
  const { dir, recorder, prune } = setup();
  prune();
  assert.equal(recorder.segments.length, 1);
  rmSync(dir, { recursive: true, force: true });
});

test("a hold keeps every segment that ends after its start, until released", () => {
  const { dir, recorder, prune, segments } = setup();
  const release = recorder.hold(segments[2].wallEnd - 1000);
  prune();
  // Segments 0 and 1 end before the held time and go; the rest stay.
  assert.deepEqual(
    recorder.segments.map((s) => s.file),
    segments.slice(2).map((s) => s.file),
  );
  release();
  prune();
  assert.equal(recorder.segments.length, 1);
  rmSync(dir, { recursive: true, force: true });
});

test("the earliest of several holds wins", () => {
  const { dir, recorder, prune, segments } = setup();
  const late = recorder.hold(segments[4].wallEnd - 1000);
  const early = recorder.hold(segments[1].wallEnd - 1000);
  prune();
  assert.equal(recorder.segments.length, segments.length - 1);
  early();
  prune();
  assert.equal(recorder.segments.length, segments.length - 4);
  late();
  rmSync(dir, { recursive: true, force: true });
});

test("a session can grow only while it is the live one", () => {
  const { dir, recorder } = setup();
  recorder.session = 2;
  assert.equal(recorder.growing(2), false, "not live yet");
  recorder.live = true;
  assert.equal(recorder.growing(2), true);
  assert.equal(recorder.growing(1), false, "an older session never grows");
  recorder.live = false;
  assert.equal(recorder.growing(2), false);
  rmSync(dir, { recursive: true, force: true });
});
