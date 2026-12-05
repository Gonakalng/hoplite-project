import assert from "node:assert/strict";
import { test } from "node:test";
import type { Caption } from "@remotion/captions";
import { aiJudge, combine, judgeMoment, pickBest } from "./judge.ts";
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
async function fakeModel(reply: string) {
  const { createServer } = await import("node:http");
  const seen: { model?: string; auth?: string } = {};
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      seen.model = JSON.parse(body).model;
      seen.auth = req.headers.authorization;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: reply } }] }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  return { url: `http://127.0.0.1:${port}/v1`, seen, close: () => server.close() };
}

test("the local model's score is read from its answer", async () => {
  const fake = await fakeModel('<think>хм</think>Ответ: {"score": 8, "why": "стример упал со стула"}');
  try {
    const result = await aiJudge({
      ai: { enabled: true, url: fake.url, model: "qwen2.5-7b-instruct" },
      plan: plan(2),
      captions: say(["ну", "всё", "я", "упал"], 20_000),
      chat: chat(10),
      auto: { score: 5, why: [] },
      log: () => {},
    });
    assert.deepEqual(result, { score: 8, why: "стример упал со стула" });
    assert.equal(fake.seen.model, "qwen2.5-7b-instruct");
    assert.equal(fake.seen.auth, undefined);
  } finally {
    fake.close();
  }
});

test("a model that is off or down leaves the rules alone", async () => {
  const off = await aiJudge({ ai: { enabled: false, url: "http://127.0.0.1:9/v1", model: "x" }, plan: plan(2), captions: [], chat: [], auto: { score: 5, why: [] }, log: () => {} });
  assert.equal(off, null);
  const lines: string[] = [];
  const down = await aiJudge({ ai: { enabled: true, url: "http://127.0.0.1:9/v1", model: "x" }, plan: plan(2), captions: [], chat: [], auto: { score: 5, why: [] }, log: (m) => lines.push(m) });
  assert.equal(down, null);
  assert.match(lines[0], /LM Studio запущен/);
});
