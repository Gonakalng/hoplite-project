import assert from "node:assert/strict";
import { test } from "node:test";
import { defaults } from "./config.ts";
import { HighlightDetector } from "./detector.ts";

const make = () =>
  new HighlightDetector(
    { ...defaults.detector, chat: { ...defaults.detector.chat, keywords: ["KEKW"] } },
    2,
  );

// Feeds `perSecond` chat messages each second from `from` to `to` (seconds)
// and returns the seconds at which the detector fired.
function feed(d: HighlightDetector, from: number, to: number, perSecond: number, text = "hi") {
  const fired: number[] = [];
  for (let s = from; s < to; s++) {
    for (let i = 0; i < perSecond; i++) d.addChatMessage(text, s * 1000 + i);
    if (d.tickChat(s * 1000 + 999)) fired.push(s);
  }
  return fired;
}

test("steady chat never fires", () => {
  assert.deepEqual(feed(make(), 0, 600, 2), []);
});

test("a chat spike fires once, then cooldown holds", () => {
  const d = make();
  feed(d, 0, 120, 1);
  const fired = feed(d, 120, 140, 8);
  assert.equal(fired.length, 1);
  assert.ok(fired[0] < 125, `fired late: ${fired[0]}`);
  // Second spike within the 90 s cooldown is ignored, after it fires again.
  feed(d, 140, 180, 1);
  assert.deepEqual(feed(d, 180, 190, 8), []);
  feed(d, 190, 300, 1);
  assert.equal(feed(d, 300, 310, 8).length, 1);
});

test("no clips during warmup", () => {
  assert.deepEqual(feed(make(), 0, 50, 10), []);
});

test("keywords count double", () => {
  const plain = make();
  const hype = make();
  feed(plain, 0, 120, 0);
  feed(hype, 0, 120, 0);
  assert.deepEqual(feed(plain, 120, 125, 1), []);
  assert.equal(feed(hype, 120, 130, 1, "KEKW").length, 1);
});

test("a loud segment fires after the baseline fills", () => {
  const d = make();
  for (let i = 0; i < 60; i++) assert.equal(d.addLoudness(-30 + (i % 3), i * 2000), null);
  assert.equal(d.addLoudness(-28, 61 * 2000), null);
  assert.ok(d.addLoudness(-15, 62 * 2000));
});

test("silence and NaN don't break the audio baseline", () => {
  const d = make();
  for (let i = 0; i < 60; i++) d.addLoudness(i % 10 === 0 ? -91 : -30, i * 2000);
  assert.equal(d.addLoudness(NaN, 61 * 2000), null);
  assert.ok(d.addLoudness(-18, 62 * 2000));
});
