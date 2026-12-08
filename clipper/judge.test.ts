import assert from "node:assert/strict";
import { test } from "node:test";
import type { Caption } from "@remotion/captions";
import { aiEdit, combine, judgeMoment, pickBest, withViewers } from "./judge.ts";
import { localStatus, pickModel } from "./llm.ts";
import type { ChatLine, EditPlan } from "./story.ts";

const plan = (score: number): EditPlan => ({
  startMs: 10_000,
  endMs: 40_000,
  peakMs: 25_000,
  keep: [[10_000, 40_000]],
  mood: null,
  score,
  reasons: [],
});

const say = (words: string[], fromMs: number): Caption[] =>
  words.map((text, i) => ({ text: ` ${text}`, startMs: fromMs + i * 400, endMs: fromMs + i * 400 + 350, timestampMs: null, confidence: 1 }));

// Calm chat all window long, then a burst right after the peak.
const chat = (burst: number, text = "ахахах"): ChatLine[] => [
  ...Array.from({ length: 12 }, (_, i) => ({ atMs: i * 5000, text: "привет" })),
  ...Array.from({ length: burst }, (_, i) => ({ atMs: 25_000 + i * 300, text })),
];

test("a reaction the streamer talks through scores high", () => {
  const j = judgeMoment({
    plan: plan(3.5),
    windowMs: 60_000,
    captions: say(["подожди", "что", "блин", "ахахах", "нет", "серьёзно", "он", "прыгнул"], 18_000),
    sounds: [],
    chat: chat(30),
  });
  assert.ok(j.score >= 7, `score ${j.score} (${j.why.join(", ")})`);
  assert.ok(j.why.includes("стример смеётся"));
});

test("loud game with a silent streamer and quiet chat scores low", () => {
  const j = judgeMoment({ plan: plan(1.6), windowMs: 60_000, captions: [], sounds: [], chat: chat(0) });
  assert.ok(j.score < 4, `score ${j.score}`);
  assert.ok(j.why.includes("стример молчит"));
});

test("unrecognised speech neither helps nor hurts", () => {
  const silent = judgeMoment({ plan: plan(2), windowMs: 60_000, captions: [], sounds: [], chat: chat(0) });
  const unknown = judgeMoment({ plan: plan(2), windowMs: 60_000, captions: null, sounds: [], chat: chat(0) });
  assert.ok(unknown.score > silent.score);
});

test("the model weighs more than the rules", () => {
  assert.equal(combine({ score: 5, why: [] }, { score: 9, why: "смешно" }).score, 7.4);
  assert.equal(combine({ score: 5, why: ["x"] }, null).score, 5);
});

test("viewers who clipped the moment themselves raise its score, several of them more", () => {
  const judged = { score: 3.2, why: ["яркий пик"] };
  assert.equal(withViewers(judged, 0), judged);
  assert.deepEqual(withViewers(judged, 1), { score: 5.2, why: ["зритель сделал клип", "яркий пик"] });
  assert.deepEqual(withViewers(judged, 4), { score: 6.2, why: ["клипов зрителей: 4", "яркий пик"] });
  assert.equal(withViewers({ score: 9, why: [] }, 3).score, 10);
});

test("more viewer clips arriving later add only the difference", () => {
  const first = withViewers({ score: 3, why: ["яркий пик"] }, 1);
  assert.deepEqual(withViewers(first, 3, 1), { score: 6, why: ["клипов зрителей: 3", "яркий пик"] });
  assert.equal(withViewers(first, 1, 1), first);
});

test("a round keeps the best few above the bar", () => {
  const c = [
    { id: "a", score: 3 },
    { id: "b", score: 8 },
    { id: "c", score: 6 },
    { id: "d", score: 7.5 },
  ];
  const { keep, drop } = pickBest(c, 2, 4);
  assert.deepEqual(keep.map((x) => x.id), ["b", "d"]);
  assert.deepEqual(drop.map((x) => x.id).sort(), ["a", "c"]);
  assert.deepEqual(pickBest(c, 5, 6.5).keep.map((x) => x.id), ["b", "d"]);
});

// A stand-in for LM Studio's OpenAI-style server.
async function fakeModel(reply: string, models = ["qwen2.5-7b-instruct", "text-embedding-nomic"]) {
  const { createServer } = await import("node:http");
  const seen: { model?: string; auth?: string; prompt?: string } = {};
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url?.endsWith("/models")) {
      res.end(JSON.stringify({ data: models.map((id) => ({ id })) }));
      return;
    }
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const parsed = JSON.parse(body);
      seen.model = parsed.model;
      seen.prompt = parsed.messages.at(-1).content;
      seen.auth = req.headers.authorization;
      res.end(JSON.stringify({ choices: [{ message: { content: reply } }] }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  return { url: `http://127.0.0.1:${port}/v1`, seen, close: () => server.close() };
}

const window = {
  windowMs: 70_000,
  peakMs: 40_000,
  captions: [...say(["смотрите", "сейчас", "я", "прыгну", "через", "забор"], 20_000), ...say(["ахахах", "я", "упал", "в", "яму"], 38_000)],
  chat: chat(20),
  minSeconds: 15,
  maxSeconds: 60,
  wantTitle: true,
};

test("the local model picks the story's start and end, scores and names it", async () => {
  const fake = await fakeModel('<think>хм</think>Вот: {"start": 19, "end": 47, "score": 8.5, "title": "Прыгнул через забор и упал в яму", "why": "неожиданное падение"}');
  try {
    // A name typed loosely still finds the model LM Studio has.
    const edit = await aiEdit({ ...window, ai: { enabled: true, engine: "lmstudio", url: fake.url, model: "Qwen2.5 7B" }, log: () => {} });
    assert.ok(edit);
    assert.equal(fake.seen.model, "qwen2.5-7b-instruct");
    assert.equal(fake.seen.auth, undefined);
    assert.match(fake.seen.prompt!, /\[20-22\] смотрите сейчас я прыгну через забор/);
    // Snapped to the phrase that starts at 20 s, 28 s long.
    assert.equal(edit.startMs, 19_800);
    assert.ok(edit.endMs - edit.startMs >= 26_000 && edit.endMs - edit.startMs <= 29_000, `${edit.startMs}-${edit.endMs}`);
    assert.equal(edit.score, 8.5);
    assert.equal(edit.title, "ПРЫГНУЛ ЧЕРЕЗ ЗАБОР И УПАЛ В ЯМУ");
  } finally {
    fake.close();
  }
});

test("a clip the model makes too short is stretched to the shortest length", async () => {
  const fake = await fakeModel('{"start": 38, "end": 41, "score": 6, "title": "Упал", "why": "x"}', ["model-a"]);
  try {
    const edit = await aiEdit({ ...window, ai: { enabled: true, engine: "lmstudio", url: fake.url, model: "other" }, log: () => {} });
    assert.ok(edit);
    assert.equal(fake.seen.model, "model-a");
    assert.ok(edit.endMs - edit.startMs >= 15_000);
  } finally {
    fake.close();
  }
});

test("a model that is off or down leaves the rules alone, and the panel says why", async () => {
  assert.equal(await aiEdit({ ...window, ai: { enabled: false, engine: "lmstudio", url: "http://127.0.0.1:9/v1", model: "x" }, log: () => {} }), null);
  const lines: string[] = [];
  assert.equal(await aiEdit({ ...window, ai: { enabled: true, engine: "lmstudio", url: "http://127.0.0.1:9/v1", model: "x" }, log: (m) => lines.push(m) }), null);
  assert.match(lines[0], /LM Studio не отвечает/);
  const status = await localStatus({ enabled: true, engine: "lmstudio", url: "http://127.0.0.1:9/v1", model: "x" });
  assert.equal(status.ok, false);
  assert.equal(pickModel("x", []), null);
});

async function editFrom(reply: string, extra: Partial<typeof window> = {}) {
  const fake = await fakeModel(reply, ["model-a"]);
  const lines: string[] = [];
  try {
    const edit = await aiEdit({ ...window, ...extra, ai: { enabled: true, engine: "lmstudio", url: fake.url, model: "model-a" }, log: (m) => lines.push(m) });
    return { edit, lines };
  } finally {
    fake.close();
  }
}

test("a reply that is not perfectly clean is still read: fences, braces in the text, comma decimals, N/10, swapped bounds", async () => {
  const fenced = await editFrom('```json\n{"start": 19, "end": 47, "score": 8, "title": "Упал в яму", "why": "{смешно}"}\n```\nНадеюсь, {это} поможет!');
  assert.equal(fenced.edit?.score, 8);
  assert.equal(fenced.edit?.startMs, 19_800);
  assert.equal(fenced.edit?.title, "УПАЛ В ЯМУ");
  assert.equal(fenced.edit?.why, "{смешно}");
  assert.equal((await editFrom('Смотрите {вот}: {"start": 19, "end": 47, "score": "8,5"}')).edit?.score, 8.5);
  assert.equal((await editFrom('{"start": 19, "end": 47, "score": 7,5, "why": "x"}')).edit?.score, 7.5);
  assert.equal((await editFrom('{"start": 19, "end": 47, "score": "8/10"}')).edit?.score, 8);
  assert.equal((await editFrom('{"start": 19, "end": 47, "score": 9}')).edit?.score, 9);
  const swapped = await editFrom('{"start": 47, "end": 19, "score": 6}');
  assert.equal(swapped.edit?.startMs, 19_800);
  assert.equal(swapped.edit?.endMs, 47_000);
});

test("a missing or unusable bound drops the whole edit instead of becoming 0", async () => {
  for (const reply of [
    '{"start": null, "end": 40, "score": 7}',
    '{"end": 40, "score": 7}',
    '{"start": "скоро", "end": 40, "score": 7}',
    '{"start": 19, "end": 47, "score": null}',
    '{"start": 19, "end": 47}',
    '{"start": 30, "end": 30, "score": 7}',
    '{"start": 100, "end": 130, "score": 7}',
  ]) {
    const { edit, lines } = await editFrom(reply);
    assert.equal(edit, null, reply);
    assert.match(lines[0], /нейросеть не смонтировала момент/);
  }
});

test("the model's clip is never shorter than the minimum while the recording is long enough", async () => {
  const whole = { windowMs: 65_000, captions: [] as Caption[], peakMs: 50_000 };
  // Asked for the last four seconds: the missing time goes in front.
  const end = await editFrom('{"start": 61, "end": 65, "score": 6}', whole);
  assert.deepEqual([end.edit?.startMs, end.edit?.endMs], [50_000, 65_000]);
  // Near the start of the recording the missing time goes after.
  const begin = await editFrom('{"start": 0, "end": 3, "score": 6}', whole);
  assert.deepEqual([begin.edit?.startMs, begin.edit?.endMs], [0, 15_000]);
  const middle = await editFrom('{"start": 30, "end": 35, "score": 6}', whole);
  assert.deepEqual([middle.edit?.startMs, middle.edit?.endMs], [25_000, 40_000]);
  // Past the end of the recording is not a clip at all; an end past it is cut off.
  const over = await editFrom('{"start": 60, "end": 90, "score": 6}', whole);
  assert.deepEqual([over.edit?.startMs, over.edit?.endMs], [50_000, 65_000]);
  // Too long: cut to the maximum.
  const long = await editFrom('{"start": 0, "end": 65, "score": 6}', { ...whole, maxSeconds: 30 });
  assert.equal((long.edit?.endMs ?? 0) - (long.edit?.startMs ?? 0), 30_000);
});

test("seconds written as milliseconds are read as milliseconds", async () => {
  const { edit } = await editFrom('{"start": 10000, "end": 40000, "score": 7}');
  assert.equal(edit?.startMs, 10_000);
  assert.ok(edit && edit.endMs >= 40_000 && edit.endMs <= 40_500, String(edit?.endMs));
});

test("slips of small models are read: a trailing comma, «8 из 10», a time as minutes:seconds", async () => {
  assert.equal((await editFrom('{"start": 19, "end": 47, "score": 8,}')).edit?.score, 8);
  assert.equal((await editFrom('```json\n{"start": 19, "end": 47, "score": 7,5, "why": "x",\n}\n```')).edit?.score, 7.5);
  const kept = await editFrom('{"start": 19, "end": 47, "score": 8, "why": "ну, }", "tags": ["a", "b",],}');
  assert.equal(kept.edit?.why, "ну, }");
  assert.equal((await editFrom('{"start": 19, "end": 47, "score": "8 из 10"}')).edit?.score, 8);
  assert.equal((await editFrom('{"start": 19, "end": 47, "score": "4 из 5"}')).edit?.score, 8);
  assert.equal((await editFrom('{"start": 19, "end": 47, "score": "8,5 Из 10"}')).edit?.score, 8.5);
  const plain = await editFrom('{"start": 19, "end": 47, "score": 8}');
  const clock = await editFrom('{"start": "0:19", "end": "0:47", "score": 8}');
  assert.deepEqual([clock.edit?.startMs, clock.edit?.endMs], [plain.edit?.startMs, plain.edit?.endMs]);
  const later = await editFrom('{"start": "0:40", "end": "1:05", "score": 8}', { windowMs: 90_000 });
  assert.ok(later.edit && later.edit.startMs >= 39_000 && later.edit.endMs >= 65_000, `${later.edit?.startMs}-${later.edit?.endMs}`);
});

test("garbage is still not an answer", async () => {
  for (const reply of [
    '{"start": 19, "end": 47, "score": 8,,}',
    '{"start": 19, "end": 47, "score": 8,',
    '{"start": 19, "end": 47, "score": "8 из десяти"}',
    '{"start": 19, "end": 47, "score": "0:8"}',
    '{"start": 19, "end": 47, "score": "восемь"}',
    '{"start": "0:75", "end": 47, "score": 8}',
    '{"start": "19:5", "end": 47, "score": 8}',
    '{"start": "8 из 10", "end": 47, "score": 8}',
    '{"start": "8/10", "end": 47, "score": 8}',
    '{"start": 19, "end": "до конца", "score": 8}',
    "[19, 47, 8,]",
    "не знаю",
  ]) {
    const { edit, lines } = await editFrom(reply);
    assert.equal(edit, null, reply);
    assert.match(lines[0], /нейросеть не смонтировала момент/);
  }
});

test("snapping back to the start of a long phrase never costs the end of the story", async () => {
  // One run-on sentence from 10 to 30 s, then nothing the model cares about.
  const runOn: Caption[] = Array.from({ length: 67 }, (_, i) => ({
    text: ` слово${i}`,
    startMs: 10_000 + i * 300,
    endMs: 10_000 + i * 300 + 250,
    timestampMs: null,
    confidence: 1,
  }));
  const long = { windowMs: 100_000, captions: runOn, peakMs: 70_000, minSeconds: 25, maxSeconds: 60 };
  // 55 s asked for: the start must not move back to 9.8 s, or the last 10 s go.
  const asked = await editFrom('{"start": 25, "end": 80, "score": 8}', long);
  assert.deepEqual([asked.edit?.startMs, asked.edit?.endMs], [25_000, 80_000]);
  // Where snapping back still fits the maximum, it happens.
  const fits = await editFrom('{"start": 25, "end": 60, "score": 8}', long);
  assert.equal(fits.edit?.startMs, 9_800);
  assert.equal(fits.edit?.endMs, 60_000);
  // Asked for more than the maximum itself: still cut to it.
  const over = await editFrom('{"start": 25, "end": 100, "score": 8}', long);
  assert.ok(over.edit && over.edit.endMs - over.edit.startMs <= 60_000 && over.edit.startMs >= 0 && over.edit.endMs <= 100_000);
});
