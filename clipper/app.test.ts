import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { ClipperApp, sessionAt } from "./app.ts";
import { normalizeConfig } from "./config.ts";
import type { Segment } from "./recorder.ts";
import { envWith } from "./youtube.ts";

const seg = (session: number, wallStart: number, wallEnd: number): Segment => ({ file: `s${session}_${wallStart}.ts`, session, wallStart, wallEnd });

test("a moment belongs to the session of the segment that contains it", () => {
  const segments = [seg(1, 0, 2000), seg(1, 2000, 4000), seg(2, 100_000, 102_000), seg(2, 102_000, 104_000)];
  assert.equal(sessionAt(segments, 3000), 1);
  assert.equal(sessionAt(segments, 103_000), 2);
});

test("a moment not inside any segment takes the latest one that starts before it", () => {
  const segments = [seg(1, 0, 2000), seg(1, 2000, 4000), seg(2, 100_000, 102_000)];
  // In the gap, or just past the end of the last segment: the stream dropped.
  assert.equal(sessionAt(segments, 50_000), 1);
  assert.equal(sessionAt(segments, 4001), 1);
  assert.equal(sessionAt(segments, 102_500), 2);
});

test("a moment older than everything recorded falls back to the oldest segment", () => {
  assert.equal(sessionAt([seg(3, 10_000, 12_000)], 5000), 3);
  assert.equal(sessionAt([], 5000), null);
});

test(".env values with $ patterns and line breaks stay as they are", () => {
  assert.equal(envWith("A=1\nTOKEN=old\nB=2\n", "TOKEN", "x$&y$$z$1"), "A=1\nTOKEN=x$&y$$z$1\nB=2\n");
  assert.equal(envWith("A=1", "TOKEN", "t$&"), "A=1\nTOKEN=t$&\n");
  assert.equal(envWith("", "TOKEN", "t"), "TOKEN=t\n");
  assert.equal(envWith("A=1\nTOKEN=old\r\nB=2\r\n", "TOKEN", "new"), "A=1\nTOKEN=new\r\nB=2\r\n");
  assert.equal(envWith("A=1\nTOKEN=old\nB=2\n", "TOKEN", null), "A=1\nB=2\n");
});

test("speech is needed whenever any clip would be transcribed", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "app-"));
  const config = normalizeConfig({ workDir: dir });
  config.subtitles.enabled = false;
  config.clip.title = false;
  config.clip.smartCut = false;
  config.select.enabled = false;
  config.channels = [{ url: "https://kick.com/foo" }, { url: "https://kick.com/bar" }];
  const app = new ClipperApp(config);
  assert.equal(app.needsSpeech(), false);

  config.channels[1].settings = { clip: { smartCut: true } };
  assert.equal(app.needsSpeech(), true, "one channel's own smart cut");
  delete config.channels[1].settings;
  assert.equal(app.needsSpeech(), false);

  config.select.enabled = true;
  assert.equal(app.needsSpeech(), true, "selection transcribes too");
  config.select.enabled = false;
  config.clip.title = true;
  assert.equal(app.needsSpeech(), true);
  config.clip.title = false;
  config.channels[0].settings = { subtitles: { enabled: true } };
  assert.equal(app.needsSpeech(), true);
  rmSync(dir, { recursive: true, force: true });
});
