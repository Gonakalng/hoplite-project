import assert from "node:assert/strict";
import { test } from "node:test";
import { CAM_MAX_H, CAM_MIN_H, chooseLayout, type Layout, layoutFilter, OUT_W } from "./layout.ts";

const face = (x: number, y: number, w = 0.03, h = 0.06) => ({ x, y, w, h, score: 1 });
const aspect = 16 / 9;

test("no face: blurred full frame", () => {
  assert.equal(chooseLayout([], aspect).kind, "blur");
});

test("small webcam face: split, crop inside the frame and shaped like the panel", () => {
  for (const f of [face(0.9, 0.4), face(0.0, 0.0), face(0.97, 0.93), face(0.5, 0.5)]) {
    const layout = chooseLayout([f], aspect);
    assert.equal(layout.kind, "split");
    if (layout.kind !== "split") continue;
    const { cam, camH } = layout;
    assert.ok(camH >= CAM_MIN_H && camH <= CAM_MAX_H);
    assert.ok(cam.x >= 0 && cam.y >= 0 && cam.x + cam.w <= 1.0001 && cam.y + cam.h <= 1.0001, JSON.stringify(cam));
    assert.ok(Math.abs((cam.w * aspect) / cam.h - OUT_W / camH) < 0.01);
    assert.ok(cam.x <= f.x && cam.x + cam.w >= f.x + f.w, "face is inside the crop");
  }
});

test("without borders the crop shows the room, not just the face", () => {
  const f = face(0.5, 0.5);
  const layout = chooseLayout([f], aspect);
  assert.ok(layout.kind === "split" && layout.cam.w >= f.w * 5, JSON.stringify(layout));
});

test("a wide webcam (strogo) is shown almost whole in a short panel", () => {
  // Measured on stream: overlay 1027..1272 x 250..365 on a 1280x720 frame.
  const rect = { left: 1027 / 1280, right: 1272 / 1280, top: 250 / 720, bottom: 365 / 720 };
  const layout = chooseLayout([face(0.9085, 0.411, 0.0226, 0.0403)], aspect, rect);
  assert.equal(layout.kind, "split");
  if (layout.kind !== "split") return;
  assert.equal(layout.camH, CAM_MIN_H);
  assert.ok(layout.cam.x >= rect.left && layout.cam.x + layout.cam.w <= rect.right + 1e-6);
  assert.ok(Math.abs(layout.cam.h - (rect.bottom - rect.top)) < 1e-6, "full webcam height");
  assert.ok(layout.cam.w / (rect.right - rect.left) > 0.75, "most of the width");
});

test("a 16:9 webcam fills the panel without trimming", () => {
  const rect = { left: 0.75, right: 0.99, top: 0.6, bottom: 0.6 + 0.24 };
  const layout = chooseLayout([face(0.85, 0.65, 0.03, 0.06)], aspect, rect);
  assert.ok(layout.kind === "split");
  if (layout.kind !== "split") return;
  assert.equal(layout.camH, 608 < CAM_MIN_H ? CAM_MIN_H : 608);
});

test("a misread border is replaced by a 16:9 guess", () => {
  const rect = { left: 0.8, right: 0.99, top: 0.39, bottom: 0.42 };
  const layout = chooseLayout([face(0.9, 0.395, 0.02, 0.02)], aspect, rect);
  assert.ok(layout.kind === "split");
  if (layout.kind !== "split") return;
  assert.ok(layout.cam.h > 0.1, JSON.stringify(layout.cam));
});

test("zoom keeps the faces centered and inside the crop", () => {
  const rect = { left: 0.75, right: 0.99, top: 0.3, bottom: 0.55 };
  const f = face(0.82, 0.38, 0.03, 0.05);
  const whole = chooseLayout([f], aspect, rect, 1);
  const zoomed = chooseLayout([f], aspect, rect, 1.5);
  assert.ok(whole.kind === "split" && zoomed.kind === "split");
  if (whole.kind !== "split" || zoomed.kind !== "split") return;
  assert.ok(zoomed.cam.w < whole.cam.w * 0.7);
  assert.ok(zoomed.cam.x <= f.x && zoomed.cam.x + zoomed.cam.w >= f.x + f.w);
  assert.ok(zoomed.cam.y <= f.y && zoomed.cam.y + zoomed.cam.h >= f.y + f.h);
  const center = zoomed.cam.x + zoomed.cam.w / 2;
  assert.ok(Math.abs(center - (f.x + f.w / 2)) < 0.005, "face is centered");
  assert.ok(zoomed.cam.x >= whole.cam.x && zoomed.cam.x + zoomed.cam.w <= whole.cam.x + whole.cam.w + 1e-9);
});

test("camera on the whole screen: 9:16 crop around the face", () => {
  const layout = chooseLayout([face(0.6, 0.2, 0.15, 0.3)], aspect);
  assert.equal(layout.kind, "face");
});

test("layoutFilter reads the stream from the given label and from [0:v] by default", () => {
  const rect = { x: 0.1, y: 0.1, w: 0.3, h: 0.3 };
  const layouts: Layout[] = [
    { kind: "blur" },
    { kind: "face", crop: rect },
    { kind: "split", cam: rect, camH: 600, game: rect },
    { kind: "fidget", cam: rect, camH: 600 },
    { kind: "image", camH: 600 },
  ];
  for (const layout of layouts) {
    assert.match(layoutFilter(layout, null), /\[0:v\]/);
    const relabeled = layoutFilter(layout, null, "[tv]");
    assert.match(relabeled, /\[tv\]/);
    assert.doesNotMatch(relabeled, /\[0:v\]/);
  }
});
