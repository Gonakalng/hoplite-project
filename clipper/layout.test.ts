import assert from "node:assert/strict";
import { test } from "node:test";
import { CAM_H, chooseLayout, OUT_W } from "./layout.ts";

const face = (x: number, y: number, w = 0.03, h = 0.06) => ({ x, y, w, h, score: 1 });
const aspect = 16 / 9;

test("no face: blurred full frame", () => {
  assert.equal(chooseLayout([], aspect).kind, "blur");
});

test("small webcam face: split, crop inside the frame and TikTok-shaped", () => {
  for (const f of [face(0.9, 0.4), face(0.0, 0.0), face(0.97, 0.93), face(0.5, 0.5)]) {
    const layout = chooseLayout([f], aspect);
    assert.equal(layout.kind, "split");
    if (layout.kind !== "split") continue;
    const { cam } = layout;
    assert.ok(cam.x >= 0 && cam.y >= 0 && cam.x + cam.w <= 1.0001 && cam.y + cam.h <= 1.0001, JSON.stringify(cam));
    assert.ok(Math.abs((cam.w * aspect) / cam.h - OUT_W / CAM_H) < 0.01);
    assert.ok(cam.x <= f.x && cam.x + cam.w >= f.x + f.w, "face is inside the crop");
  }
});

test("webcam borders limit the crop", () => {
  const layout = chooseLayout([face(0.9, 0.4)], aspect, { left: 0.85, right: 0.99, top: 0.33, bottom: 0.55 });
  assert.equal(layout.kind, "split");
  if (layout.kind !== "split") return;
  assert.ok(layout.cam.x >= 0.85 && layout.cam.x + layout.cam.w <= 0.9901);
  assert.ok(layout.cam.y >= 0.33 && layout.cam.y + layout.cam.h <= 0.5501);
});

test("camera on the whole screen: 9:16 crop around the face", () => {
  const layout = chooseLayout([face(0.6, 0.2, 0.15, 0.3)], aspect);
  assert.equal(layout.kind, "face");
});
