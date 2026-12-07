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

test("one viewer spamming is not a chat surge", () => {
  const d = make();
  feed(d, 0, 120, 1);
  const fired: number[] = [];
  for (let s = 120; s < 140; s++) {
    for (let i = 0; i < 8; i++) d.addChatMessage("ааааа", s * 1000 + i, "spammer");
    d.addChatMessage("hi", s * 1000 + 500);
    if (d.tickChat(s * 1000 + 999)) fired.push(s);
  }
  assert.deepEqual(fired, []);
});

test("a repeated copypasta barely counts", () => {
  const d = make();
  feed(d, 0, 120, 1);
  const pasta = "это очень длинная копипаста которую все вставляют в чат снова и снова";
  const fired: number[] = [];
  for (let s = 120; s < 140; s++) {
    for (let i = 0; i < 8; i++) d.addChatMessage(pasta, s * 1000 + i, `u${s}-${i}`);
    if (d.tickChat(s * 1000 + 999)) fired.push(s);
  }
  assert.deepEqual(fired, []);
});

test("a chat spike fires once, then cooldown holds", () => {
  const d = make();
  feed(d, 0, 120, 1);
  const fired = feed(d, 120, 140, 8);
  assert.equal(fired.length, 1);
  // Noticed once the surge has lasted sustainSeconds (4 s).
  assert.ok(fired[0] < 128, `fired late: ${fired[0]}`);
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
  assert.equal(feed(hype, 120, 140, 1, "KEKW").length, 1);
});

test("a loud stretch fires after the baseline fills", () => {
  const d = make();
  for (let i = 0; i < 60; i++) assert.equal(d.addLoudness(-30 + (i % 3), i * 2000), null);
  assert.equal(d.addLoudness(-28, 61 * 2000), null);
  assert.equal(d.addLoudness(-15, 62 * 2000), null);
  const trigger = d.addLoudness(-15, 63 * 2000);
  assert.ok(trigger);
  // The moment starts where the shouting began, not where it was noticed.
  assert.equal(trigger.at, 62 * 2000 - 1000);
});

test("a single loud blip or a short chat burst isn't a moment", () => {
  const d = make();
  for (let i = 0; i < 60; i++) d.addLoudness(-30, i * 2000);
  assert.equal(d.addLoudness(-10, 61 * 2000), null);
  assert.equal(d.addLoudness(-30, 62 * 2000), null);
  assert.equal(d.addLoudness(-10, 63 * 2000), null);

  const chat = make();
  feed(chat, 0, 120, 1);
  // Over the bar for only a couple of seconds.
  assert.deepEqual(feed(chat, 120, 123, 12), []);
  assert.ok(chat.lastHotAt > 0, "the surge is still noticed for extending clips");
});

test("silence and NaN don't break the audio baseline", () => {
  const d = make();
  for (let i = 0; i < 60; i++) d.addLoudness(i % 10 === 0 ? -91 : -30, i * 2000);
  assert.equal(d.addLoudness(NaN, 61 * 2000), null);
  assert.equal(d.addLoudness(-18, 62 * 2000), null);
  assert.ok(d.addLoudness(-18, 63 * 2000));
});

const HOUR = 3_600_000;

test("after a long gap the old stream's loudness is not the baseline", () => {
  const d = make();
  for (let i = 0; i < 80; i++) d.addLoudness(-30, i * 2000);
  const base = 2 * HOUR;
  d.startSession(2 * HOUR);
  for (let i = 0; i < 10; i++) assert.equal(d.addLoudness(-15, base + i * 2000), null);
  // The new stream's own baseline is learned from scratch.
  assert.equal(Number.isNaN(d.stats.loudnessUsual), false);
  assert.equal(d.stats.loudnessUsual, -15);
});

test("a short gap keeps the loudness baseline", () => {
  const d = make();
  for (let i = 0; i < 80; i++) d.addLoudness(-30, i * 2000);
  d.startSession(20_000);
  const base = 160_000 + 20_000;
  assert.equal(d.addLoudness(-15, base), null);
  assert.ok(d.addLoudness(-15, base + 2000));
});

test("a surge that was hot when ticks stopped does not carry its old time", () => {
  const d = make();
  feed(d, 0, 120, 1);
  // Hot for 3 s (under sustainSeconds), then the stream drops.
  assert.deepEqual(feed(d, 120, 123, 40), []);
  assert.ok(d.lastHotAt > 0);
  d.startSession(20_000);
  const fired: number[] = [];
  for (let s = 1000; s < 1010; s++) {
    for (let i = 0; i < 40; i++) d.addChatMessage("hi", s * 1000 + i);
    const trigger = d.tickChat(s * 1000 + 999);
    if (trigger) {
      fired.push(s);
      assert.ok(trigger.at >= 1000 * 1000, `old time kept: ${trigger.at}`);
    }
  }
  assert.equal(fired.length, 1);
});

test("a long gap makes chat warm up again and the cooldown stays", () => {
  const d = make();
  feed(d, 0, 120, 1);
  assert.equal(feed(d, 120, 140, 8).length, 1);
  d.startSession(HOUR);
  assert.equal(d.lastHotAt, -Infinity);
  // Warm-up: no trigger on a surge right after the new stream started.
  assert.deepEqual(feed(d, 5000, 5030, 10), []);
});

test("trimChat drops old messages without ticking", () => {
  const d = make();
  d.addChatMessage("hi", 1000, "a");
  d.trimChat(1000 + 3600_000);
  d.tickChat(1000 + 3600_000);
  assert.equal(d.stats.chat, 0);
  const recent = (d as unknown as { chatRecent: unknown[] }).chatRecent;
  assert.equal(recent.length, 0);
});

test("a moment viewers clipped is new only away from the moments already taken", () => {
  const d = make();
  feed(d, 0, 120, 1);
  const [at] = feed(d, 120, 140, 8);
  // The same surge, reported by viewers a minute later: before or after it.
  assert.equal(d.external((at - 40) * 1000, "зритель"), null);
  assert.equal(d.external((at + 60) * 1000, "зритель"), null);
  // Further than the 90 s cooldown from it, nobody has taken it yet.
  const trigger = d.external((at - 100) * 1000, "зритель");
  assert.deepEqual(trigger, { at: (at - 100) * 1000, reason: "зритель", past: true });
  // Now it is taken too.
  assert.equal(d.external((at - 110) * 1000, "зритель"), null);
  assert.equal(d.external(d.manual(500_000).at + 30_000, "зритель"), null);
});

test("a late report of an old moment doesn't shorten the cooldown of the latest one", () => {
  const d = make();
  feed(d, 0, 120, 1);
  const [at] = feed(d, 120, 140, 8);
  assert.ok(d.external((at - 100) * 1000, "зритель"));
  feed(d, 140, 180, 1);
  assert.deepEqual(feed(d, 180, 190, 8), [], "still within 90 s of the chat moment");
});

test("a chat surge right after a moment viewers clipped is the same moment", () => {
  const d = make();
  feed(d, 0, 120, 1);
  assert.ok(d.external(118_000, "зритель"));
  assert.deepEqual(feed(d, 120, 140, 8), []);
});
