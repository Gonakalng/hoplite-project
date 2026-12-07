import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { FidgetSim, renderFidget } from "./fidget.ts";

test("the ball stays inside the rings and breaks them over time", () => {
  const sim = new FidgetSim(540, 460, 7);
  let maxOut = 0;
  for (let t = 0.5; t <= 60; t += 0.5) {
    sim.advanceTo(t);
    const inner = sim.rings.find((r) => r.alive);
    if (inner) maxOut = Math.max(maxOut, Math.hypot(sim.ball.x - sim.cx, sim.ball.y - sim.cy) - inner.r - sim.thickness * 2);
  }
  // Never escapes through a wall, only through a gap (which then breaks the ring).
  assert.ok(maxOut <= 0, `ball outside its ring by ${maxOut}`);
  assert.ok(sim.broken >= 6, `only ${sim.broken} rings broken in a minute`);
  assert.ok(sim.broken <= 60, `${sim.broken} rings broken: too easy`);
});

test("same clip, same animation", () => {
  const a = new FidgetSim(540, 460, 123);
  const b = new FidgetSim(540, 460, 123);
  a.advanceTo(20);
  b.advanceTo(20);
  assert.deepEqual([a.ball.x, a.ball.y, a.broken], [b.ball.x, b.ball.y, b.broken]);
});

const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;

test("a failing renderer rejects cleanly and leaves no file", { skip: !hasFfmpeg }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "fidget-"));
  try {
    const base = { ffmpeg: "ffmpeg", cwd: dir, width: 540, height: 460, seconds: 3, style: "neon" as const, seed: 1 };
    await assert.rejects(renderFidget({ ...base, out: "/nonexistent/dir/x.mp4" }), /ffmpeg/);
    // A missing binary is an "error" event, not an exit code.
    await assert.rejects(renderFidget({ ...base, ffmpeg: "/nonexistent/ffmpeg", out: "x.mp4" }));
    await renderFidget({ ...base, seconds: 0.5, out: "ok.mp4" });
    assert.deepEqual(readdirSync(dir), ["ok.mp4"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
