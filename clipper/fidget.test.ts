import assert from "node:assert/strict";
import { test } from "node:test";
import { FidgetSim } from "./fidget.ts";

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
