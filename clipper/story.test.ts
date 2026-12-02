import assert from "node:assert/strict";
import { test } from "node:test";
import type { Caption } from "@remotion/captions";
import { chatMood, type ChatLine, mapTime, planEdit, storyTitle } from "./story.ts";

function speech(startMs: number, text: string): Caption[] {
  return text.split(" ").map((word, i) => ({
    text: ` ${word}`,
    startMs: startMs + i * 300,
    endMs: startMs + i * 300 + 250,
    timestampMs: null,
    confidence: 1,
  }));
}

// A quiet chat, then a burst of `text` a couple of seconds after `atMs`.
function chatBurst(windowMs: number, atMs: number, text: string, count = 30): ChatLine[] {
  const lines: ChatLine[] = [];
  for (let t = 0; t < windowMs; t += 5000) lines.push({ atMs: t, text: "привет" });
  for (let i = 0; i < count; i++) lines.push({ atMs: atMs + 2000 + i * 150, text });
  return lines;
}

test("the clip starts shortly before the peak, not at the start of the buffer", () => {
  const captions = [
    ...speech(2000, "Так, ну ладно, идём дальше."),
    ...speech(20000, "Сейчас я его поймаю."),
    ...speech(30000, "Нет нет нет, капец!"),
    ...speech(45000, "Ладно."),
  ];
  const plan = planEdit({
    windowMs: 60_000,
    atMs: 31_000,
    captions,
    chat: chatBurst(60_000, 30_000, "ахахаха"),
    loudness: [],
    maxSeconds: 120,
    smart: true,
  });
  assert.ok(plan.peakMs >= 29_000 && plan.peakMs <= 33_000, `peak ${plan.peakMs}`);
  assert.ok(plan.startMs >= 15_000 && plan.startMs <= 21_000, `start ${plan.startMs}`);
  assert.ok(plan.endMs < 60_000, `end ${plan.endMs}`);
  assert.equal(plan.mood, "laugh");
});

test("long silent pauses are cut, but never right around the peak", () => {
  const captions = [...speech(10_000, "Смотрите что сейчас будет."), ...speech(20_000, "Да ну нафиг!")];
  const plan = planEdit({
    windowMs: 40_000,
    atMs: 21_000,
    captions,
    chat: chatBurst(40_000, 20_000, "вау"),
    loudness: [],
    maxSeconds: 120,
    smart: true,
  });
  assert.ok(plan.keep.length >= 2, JSON.stringify(plan.keep));
  for (const [, b] of plan.keep.slice(0, -1)) assert.ok(b <= plan.peakMs - 2700, JSON.stringify(plan));
  assert.equal(mapTime([[0, 1000], [3000, 5000]], 4000), 2000);
});

test("without smart cut the whole window stays", () => {
  const plan = planEdit({ windowMs: 35_000, atMs: 25_000, captions: [], chat: [], loudness: [], maxSeconds: 120, smart: false });
  assert.deepEqual([plan.startMs, plan.endMs, plan.keep], [0, 35_000, [[0, 35_000]]]);
});

test("the title is the emotional line chat reacted to, not just the nearest one", () => {
  const captions = [...speech(20_000, "Нет нет нет, это невозможно!"), ...speech(27_000, "Ну так, короче, вот.")];
  const { title } = storyTitle({
    captions,
    chat: chatBurst(40_000, 20_000, "ахахах"),
    loudness: [],
    peakMs: 28_000,
    mood: "laugh",
    windowMs: 40_000,
  });
  assert.equal(title, "НЕТ НЕТ НЕТ, ЭТО НЕВОЗМОЖНО!");
});

test("chat memes never become the title; without speech there is none", () => {
  const chat = chatBurst(40_000, 20_000, "УВОЛЕН");
  assert.equal(chatMood(chatBurst(40_000, 20_000, "КЛАТЧЧЧЧ"), 20_000, 40_000), "hype");
  const { title } = storyTitle({ captions: [], chat, loudness: [], peakMs: 21_000, mood: null, windowMs: 40_000 });
  assert.equal(title, null);
});

// The bratishkinoff clip: a remark, then chat spams "УВОЛЕН". The clip must
// keep what led up to it and be named after what the streamer said.
test("a reaction to a remark keeps the setup and the remark is the title", () => {
  const captions = [
    ...speech(5_000, "Смотрите, тут отсылка к старой серии."),
    ...speech(16_000, "Я так скажу, хуйня, не отсылка, блять."),
    ...speech(23_000, "Я так понял, мы открываем погоду туман в этой игре, правильно?"),
  ];
  const chat = chatBurst(60_000, 17_000, "УВОЛЕН", 40);
  const plan = planEdit({ windowMs: 60_000, atMs: 20_000, captions, chat, loudness: [], maxSeconds: 120, smart: true });
  assert.ok(plan.endMs - plan.startMs >= 20_000, JSON.stringify(plan));
  assert.ok(plan.startMs <= 5_000, `start ${plan.startMs}`);
  const { title } = storyTitle({ captions, chat, loudness: [], peakMs: plan.peakMs, mood: plan.mood, windowMs: 60_000 });
  assert.equal(title, "Я ТАК СКАЖУ, ХУЙНЯ, НЕ ОТСЫЛКА...");
});
