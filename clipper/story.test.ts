import assert from "node:assert/strict";
import { test } from "node:test";
import type { Caption } from "@remotion/captions";
import { DEFAULT_FOCUS } from "./config.ts";
import { aiTitle, chatMood, type ChatLine, isSwear, LAUGH_SOUND, LAUGH_WORD, mapTime, maskSwears, MOODS, pcmFrames, planEdit, storyTitle } from "./story.ts";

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
    minSeconds: 10,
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

test("more swear forms are masked, innocent look-alikes are not", () => {
  const swears = ["ебал", "ебало", "ебашить", "ебёт", "хер", "херня", "охерел", "хули", "говно", "нахер", "похер", "заебись", "уебал", "хуйня", "пизда", "бля", "Блядь!"];
  for (const w of swears) assert.ok(isSwear(w), w);
  const innocent = [
    "ребаланс", "хулиган", "Херсон", "херувим", "рубля", "корабля", "употреблять", "оскорблять", "застрахуй", "психует",
    "мандарин", "команда", "себя", "тебя", "небо", "хлеб", "сугубо", "бляха", "бляха-муха", "бляшка", "ребята", "хербарий",
  ];
  for (const w of innocent) assert.ok(!isSwear(w), w);
  assert.equal(maskSwears("Ну бляха-муха, херня какая-то"), "Ну бляха-муха, х**** какая-то");
});

test("ordinary words ending in -хую/-хуи are left alone, the swear itself in all its forms is masked", () => {
  for (const w of ["плохую", "тихую", "сухую", "глухую", "лихую", "страхую", "психую"]) assert.ok(!isSwear(w), w);
  assert.equal(maskSwears("Включил плохую музыку, а потом тихую и лихую"), "Включил плохую музыку, а потом тихую и лихую");
  const swears = ["хую", "хуи", "хуя", "хуе", "хуй", "хуём", "хуев", "хуище", "хуями", "нахую", "похую", "нахуй", "похуй", "нихуя", "дохуя", "охуеть", "захуярил", "Хую!", "хуё-моё"];
  for (const w of swears) assert.ok(isSwear(w), w);
  assert.equal(maskSwears("Иди к хую, плохую"), "Иди к х**, плохую");
});

const anyMood = (text: string) => Object.values(MOODS).some((re) => re.test(text));

test("chat reaction words match whole words, or the start of a word where a stem is meant", () => {
  const reactions = [
    "топ", "ТОП!!!", "это топ", "ору", "оруу", "ахахах", "ахахаха", "хахах", "пхаха", "ха-ха-ха", "rip", "RIP", "изи", "ИЗИИ", "ez", "gg", "GG WP", "гг", "кринжатина", "красавчик", "легенда",
    "сильно", "F", "press F", "чтоо", "жесть", "wtf", "омг", "??", "pog", "POGGERS", "вау", "wow", "позорище", "провал", "офигеть", "lol", "kekw", "кек", "OMEGALUL", "LULW", "🔥", "😂", "💀",
  ];
  for (const text of reactions) assert.ok(anyMood(text), text);
  const ordinary = [
    "стоп", "топор", "оружие", "которую", "Бахамы", "script", "скрипт", "trip", "физика", "изик", "frozen", "погода", "кекс", "привет", "что ты делаешь", "почто", "ничто",
    "кто пофиксил", "ремонт", "охота", "красный", "сильвер", "ahead", "wowza",
  ];
  for (const text of ordinary) assert.ok(!anyMood(text), text);
  assert.ok(MOODS.laugh.test("ахахах") && MOODS.hype.test("топ") && MOODS.fail.test("RIP") && MOODS.shock.test("чтоо"));
  // "сильн" is a stem, so "сильно ли" counts as hype.
  assert.ok(MOODS.hype.test("сильно ли"));
});

test("laughter in speech and in sound marks is found only as such", () => {
  for (const w of ["ахахах", "хахах", "пхаха", "хыхыхы", "хи-хи", "хехе", "пфф", "ха-ха"]) assert.ok(LAUGH_WORD.test(w), w);
  for (const w of ["хахаль", "пфизер", "хихикать", "ахов", "ага", "привет"]) assert.ok(!LAUGH_WORD.test(w), w);
  for (const s of ["(смеётся)", "(громкий смех)", "[Смеются]", "*хохот*", "*хихи*", "[laughter]"]) assert.ok(LAUGH_SOUND.test(s), s);
  for (const s of ["(усмехается)", "[музыка]", "(кричит)"]) assert.ok(!LAUGH_SOUND.test(s), s);
});

test("with smart cut off the clip still respects the maximum length, around the moment", () => {
  // The default window: 45 s before the trigger and 20 s after.
  const chat = chatBurst(65_000, 45_000, "ахахах");
  const plan = planEdit({ windowMs: 65_000, atMs: 45_000, captions: [], chat, loudness: [], maxSeconds: 60, smart: false });
  assert.ok(plan.endMs - plan.startMs <= 60_000, `${plan.startMs}-${plan.endMs}`);
  assert.deepEqual(plan.keep, [[plan.startMs, plan.endMs]]);
  assert.ok(plan.peakMs - plan.startMs >= 10_000 && plan.endMs - plan.peakMs >= 5_000, `${plan.startMs}-${plan.peakMs}-${plan.endMs}`);
  const late = planEdit({ windowMs: 65_000, atMs: 61_000, captions: [], chat: chatBurst(65_000, 59_000, "ахахах"), loudness: [], maxSeconds: 30, smart: false });
  assert.equal(late.endMs - late.startMs, 30_000);
  assert.ok(late.startMs <= late.peakMs && late.peakMs <= late.endMs && late.endMs <= 65_000, JSON.stringify(late));
});

// Small deterministic generator: the same cases on every run.
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("whatever the maximum length, the peak and its reaction fit in the clip", () => {
  for (const max of [10, 15, 30, 60]) {
    const rnd = random(max);
    const between = (a: number, b: number) => a + rnd() * (b - a);
    for (let k = 0; k < 400; k++) {
      const windowMs = Math.round(between(35, 80)) * 1000;
      const captions: Caption[] = [];
      for (let t = between(0, 5000); t < windowMs - 1000; t += between(300, 7000)) captions.push(...speech(Math.round(t), "ну вот это да нет".split(" ").slice(0, 1 + Math.floor(rnd() * 5)).join(" ")));
      const burst = between(5000, windowMs - 3000);
      const chat = rnd() < 0.7 ? chatBurst(windowMs, burst, rnd() < 0.5 ? "ахахах" : "вау", 10 + Math.floor(rnd() * 30)) : [];
      const loudness = Array.from({ length: Math.floor(windowMs / 2000) }, (_, i) => ({ atMs: i * 2000, db: -30 + rnd() * 25 }));
      const atMs = Math.round(between(3000, windowMs - 1000));
      const minSeconds = Math.min(15, max);
      const plan = planEdit({ windowMs, atMs, captions, chat, loudness, minSeconds, maxSeconds: max, smart: true });
      const note = `max ${max} case ${k}: ${JSON.stringify([plan.startMs, plan.peakMs, plan.endMs])}`;
      assert.ok(plan.startMs >= 0 && plan.startMs <= plan.peakMs, note);
      if (windowMs >= plan.peakMs + 2000) assert.ok(plan.peakMs + 2000 <= plan.endMs, note);
      assert.ok(plan.endMs <= windowMs && plan.endMs - plan.startMs <= max * 1000, note);
      let end = plan.startMs;
      let kept = 0;
      for (const [a, b] of plan.keep) {
        assert.ok(a >= end && b > a && b <= plan.endMs, `${note} keep ${JSON.stringify(plan.keep)}`);
        end = b;
        kept += b - a;
      }
      if (plan.endMs - plan.startMs >= minSeconds * 1000) assert.ok(kept >= minSeconds * 1000, `${note} kept ${kept}`);
      for (const w of captions) {
        if (w.startMs >= plan.startMs && w.endMs <= plan.endMs) assert.ok(plan.keep.some(([a, b]) => w.startMs < b && w.endMs > a), `${note} lost a word at ${w.startMs}`);
      }
    }
  }
});

test("cutting pauses never leaves less than the shortest length, longest pauses first", () => {
  // Words five seconds apart: every gap is dead air.
  const captions = [2000, 7000, 12000, 17000, 22000, 27000, 32000, 36000].flatMap((t) => speech(t, "ну"));
  const plan = planEdit({ windowMs: 40_000, atMs: 20_000, captions, chat: [], loudness: [], minSeconds: 15, maxSeconds: 60, smart: true, bounds: [0, 37_200] });
  const kept = plan.keep.reduce((sum, [a, b]) => sum + b - a, 0);
  assert.ok(plan.keep.length >= 2, JSON.stringify(plan.keep));
  assert.ok(kept >= 15_000, `kept ${kept} of ${plan.endMs - plan.startMs}: ${JSON.stringify(plan.keep)}`);
  for (const w of captions) assert.ok(plan.keep.some(([a, b]) => w.startMs < b && w.endMs > a), `word at ${w.startMs}`);
});

test("a short word after a pause is not lost with its short piece", () => {
  const captions: Caption[] = [...speech(10_000, "раз два"), { text: " ну", startMs: 29_900, endMs: 30_000, timestampMs: null, confidence: 1 }];
  const plan = planEdit({ windowMs: 40_000, atMs: 12_000, captions, chat: [], loudness: [], minSeconds: 5, maxSeconds: 60, smart: true, bounds: [10_000, 30_000] });
  assert.deepEqual(plan.keep.at(-1), [29_750, 30_000], JSON.stringify(plan.keep));
});

// A stand-in for the model's OpenAI-style server.
async function fakeModel(reply: string) {
  const { createServer } = await import("node:http");
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url?.endsWith("/models")) {
      res.end(JSON.stringify({ data: [{ id: "qwen" }] }));
      return;
    }
    req.resume();
    req.on("end", () => res.end(JSON.stringify({ choices: [{ message: { content: reply } }] })));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`, close: () => server.close() };
}

test("a model reply that starts with a blank line still gives a title", async () => {
  const fake = await fakeModel("\n\n«Прыгнул в яму»\nпочему так");
  try {
    const title = await aiTitle({ captions: speech(1000, "смотрите что будет"), chat: [], peakMs: 3000, language: "ru", ai: { enabled: true, engine: "lmstudio", url: fake.url, model: "qwen" } });
    assert.equal(title, "ПРЫГНУЛ В ЯМУ");
  } finally {
    fake.close();
  }
});
