import assert from "node:assert/strict";
import { test } from "node:test";
import type { Caption } from "@remotion/captions";
import { DEFAULT_FOCUS } from "./config.ts";
import { chatMood, type ChatLine, isSwear, mapTime, maskSwears, pcmFrames, planEdit, storyTitle } from "./story.ts";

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

// Quiet audio with loud stretches, as loudness frames of 100 ms.
function audio(windowMs: number, loud: [number, number, number][]) {
  const db = new Array<number>(Math.ceil(windowMs / 100)).fill(-40);
  for (const [from, to, level] of loud) for (let k = from / 100; k < to / 100; k++) db[k] = level;
  return { stepMs: 100, db };
}

test("the clip is short and tight around the peak, not the whole buffer", () => {
  const captions = [
    ...speech(2000, "Так, ну ладно, идём дальше."),
    ...speech(22000, "Сейчас я его поймаю."),
    ...speech(30000, "Нет нет нет, капец!"),
    ...speech(45000, "Ладно."),
  ];
  const plan = planEdit({
    windowMs: 60_000,
    atMs: 31_000,
    captions,
    chat: chatBurst(60_000, 30_000, "ахахаха"),
    loudness: [],
    maxSeconds: 60,
    smart: true,
  });
  assert.ok(plan.peakMs >= 29_000 && plan.peakMs <= 33_000, `peak ${plan.peakMs}`);
  assert.ok(plan.startMs >= 18_000 && plan.startMs <= 26_000, `start ${plan.startMs}`);
  assert.ok(plan.endMs - plan.startMs <= 25_000, `length ${plan.endMs - plan.startMs}`);
  assert.equal(plan.mood, "laugh");
  assert.ok(plan.reasons.includes("смех"), plan.reasons.join());
});

test("the length setting is respected", () => {
  const captions = [...speech(20_000, "Да ну нафиг!")];
  const plan = planEdit({ windowMs: 60_000, atMs: 21_000, captions, chat: chatBurst(60_000, 20_000, "вау"), loudness: [], minSeconds: 25, maxSeconds: 60, smart: true });
  assert.ok(plan.endMs - plan.startMs >= 25_000, `length ${plan.endMs - plan.startMs}`);
  const short = planEdit({ windowMs: 60_000, atMs: 21_000, captions, chat: chatBurst(60_000, 20_000, "вау"), loudness: [], minSeconds: 5, maxSeconds: 12, smart: true });
  assert.ok(short.endMs - short.startMs <= 12_000, `length ${short.endMs - short.startMs}`);
});

test("silent pauses are cut, but never right around the peak", () => {
  const captions = [...speech(10_000, "Смотрите что сейчас будет."), ...speech(20_000, "Да ну нафиг!")];
  const plan = planEdit({
    windowMs: 40_000,
    atMs: 21_000,
    captions,
    chat: chatBurst(40_000, 20_000, "вау"),
    loudness: [],
    minSeconds: 15,
    maxSeconds: 60,
    smart: true,
  });
  assert.ok(plan.keep.length >= 2, JSON.stringify(plan.keep));
  for (const [, b] of plan.keep.slice(0, -1)) assert.ok(b <= plan.peakMs - 2300, JSON.stringify(plan));
  assert.equal(mapTime([[0, 1000], [3000, 5000]], 4000), 2000);
});

test("without smart cut the whole window stays", () => {
  const plan = planEdit({ windowMs: 35_000, atMs: 25_000, captions: [], chat: [], loudness: [], maxSeconds: 120, smart: false });
  assert.deepEqual([plan.startMs, plan.endMs, plan.keep], [0, 35_000, [[0, 35_000]]]);
});

test("what to look for decides the peak: a shot or a laugh, as weighted", () => {
  // A gunshot at 10 s, laughter in chat around 30 s.
  const sound = audio(50_000, [[10_000, 10_200, -5]]);
  const chat = chatBurst(50_000, 30_000, "ахахах", 25);
  const base = { windowMs: 50_000, atMs: 20_000, captions: [], chat, loudness: [], audio: sound, maxSeconds: 60, smart: true };
  const shots = planEdit({ ...base, focus: { ...DEFAULT_FOCUS, hits: 10, laugh: 0, chat: 0 } });
  assert.ok(Math.abs(shots.peakMs - 10_500) <= 1000, `shots peak ${shots.peakMs}`);
  assert.ok(shots.reasons.includes("выстрелы и удары"), shots.reasons.join());
  const laughs = planEdit({ ...base, focus: { ...DEFAULT_FOCUS, hits: 0, laugh: 10 } });
  assert.ok(laughs.peakMs >= 28_000 && laughs.peakMs <= 33_000, `laugh peak ${laughs.peakMs}`);
});

test("a long shout counts as shouting, laughter marks from speech recognition as laughter", () => {
  const sound = audio(30_000, [[15_000, 17_000, -12]]);
  const shout = planEdit({ windowMs: 30_000, atMs: 10_000, captions: [], chat: [], loudness: [], audio: sound, maxSeconds: 60, smart: true });
  assert.ok(shout.peakMs >= 14_000 && shout.peakMs <= 18_000, `peak ${shout.peakMs}`);
  assert.ok(shout.reasons.includes("крики"), shout.reasons.join());
  const laugh = planEdit({
    windowMs: 30_000,
    atMs: 10_000,
    captions: [],
    chat: [],
    loudness: [],
    sounds: [{ startMs: 22_000, endMs: 24_000, text: "(смеётся)" }],
    maxSeconds: 60,
    smart: true,
  });
  assert.ok(laugh.peakMs >= 21_000 && laugh.peakMs <= 25_000, `peak ${laugh.peakMs}`);
});

test("loudness frames come from raw audio", () => {
  const pcm = new Int16Array(1600).fill(0);
  pcm.fill(16384, 800);
  const { db } = pcmFrames(pcm, 16000, 50);
  assert.equal(db.length, 2);
  assert.ok(db[0] < -90 && Math.abs(db[1] + 6) < 0.5, db.join());
});

test("the title is the emotional line chat reacted to, not just the nearest one", () => {
  const captions = [...speech(20_000, "Нет нет нет, это невозможно!"), ...speech(27_000, "Ну так, короче, вот.")];
  const { title } = storyTitle({ windowMs: 40_000, captions, chat: chatBurst(40_000, 20_000, "ахахах"), loudness: [], peakMs: 28_000, mood: "laugh" });
  assert.equal(title, "НЕТ НЕТ НЕТ, ЭТО НЕВОЗМОЖНО!");
});

test("chat memes never become the title; without speech it comes from chat's reaction", () => {
  const chat = chatBurst(40_000, 20_000, "УВОЛЕН");
  assert.equal(chatMood(chatBurst(40_000, 20_000, "КЛАТЧЧЧЧ"), 20_000, 40_000), "hype");
  const { title } = storyTitle({ windowMs: 40_000, captions: [], chat, loudness: [], peakMs: 21_000, mood: null });
  assert.equal(title, "ЧТО ТУТ ПРОИЗОШЛО?!");
  assert.equal(storyTitle({ windowMs: 40_000, captions: [], chat, loudness: [], peakMs: 21_000, mood: "laugh" }).title, "ЧАТ ЛЁГ ОТ СМЕХА");
});

// The bratishkinoff clip: a remark, then chat spams "УВОЛЕН". The title is
// the short punchy part of what he said, whole, without "...".
test("the title says what happened: a whole phrase of four or more words, not a bare exclamation", () => {
  const captions = [
    ...speech(5_000, "Смотрите, тут отсылка к старой серии."),
    ...speech(16_000, "Я так скажу, хуйня, не отсылка, блять."),
    ...speech(23_000, "Я так понял, мы открываем погоду туман в этой игре, правильно?"),
  ];
  const chat = chatBurst(60_000, 17_000, "УВОЛЕН", 40);
  const plan = planEdit({ windowMs: 60_000, atMs: 20_000, captions, chat, loudness: [], maxSeconds: 60, smart: true });
  const { title } = storyTitle({ windowMs: 60_000, captions, chat, loudness: [], peakMs: plan.peakMs, mood: plan.mood });
  assert.ok(title && !title.includes("...") && title.length <= 44, title ?? "null");
  assert.ok(title!.split(" ").length >= 4, title!);
  assert.match(title!, /ОТСЫЛКА|ПОГОДУ ТУМАН/);
  // Exclamations alone don't win over a line that says what's going on.
  const story = storyTitle({
    windowMs: 40_000,
    captions: [...speech(14_000, "Блять, капец!"), ...speech(17_000, "Он прыгнул прямо с крыши на машину!")],
    chat: chatBurst(40_000, 18_000, "ахахах"),
    loudness: [],
    peakMs: 20_000,
    mood: "laugh",
  });
  assert.equal(story.title, "ОН ПРЫГНУЛ ПРЯМО С КРЫШИ НА МАШИНУ!");
});

test("swears are found inside words and masked", () => {
  for (const w of ["блять", "Нахуй!", "пиздец", "заебал", "сука,"]) assert.ok(isSwear(w), w);
  for (const w of ["небо", "страхуй", "скука", "ребята", "употребление"]) assert.ok(!isSwear(w), w);
  assert.equal(maskSwears("Я так скажу, хуйня, не отсылка, блять."), "Я так скажу, х****, не отсылка, б****.");
});
