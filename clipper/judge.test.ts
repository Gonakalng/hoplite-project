import assert from "node:assert/strict";
import { test } from "node:test";
import type { Caption } from "@remotion/captions";
import { aiEdit, combine, judgeMoment, pickBest } from "./judge.ts";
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
