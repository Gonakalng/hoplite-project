import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, test } from "node:test";
import { chatCompletion, MAX_WAITING } from "./llm.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const isWellFormed = (text: string) => (text as string & { isWellFormed(): boolean }).isWellFormed();

// A stand-in for an OpenAI-compatible server: answers with the user message
// and holds the answer for as many ms as the message starts with ("300 text").
const bodies: string[] = [];
let active = 0;
let peak = 0;
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  if (req.url?.endsWith("/models")) {
    res.end(JSON.stringify({ data: [{ id: "m" }] }));
    return;
  }
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", async () => {
    bodies.push(body);
    active++;
    peak = Math.max(peak, active);
    const content: string = JSON.parse(body).messages.at(-1).content;
    await sleep(Number(/^\d+/.exec(content)?.[0] ?? 0));
    active--;
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const ai = { enabled: true, engine: "lmstudio" as const, url: `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`, model: "m" };
after(() => server.close());

const ask = (content: string, timeoutMs = 5000, log?: (m: string) => void) =>
  chatCompletion(ai, [{ role: "user", content }], { temperature: 0, timeoutMs, log })!;

test("a message cut in the middle of an emoji is still sent as valid JSON", async () => {
  const cut = "привет 😀".slice(0, "привет 😀".length - 1);
  assert.equal(isWellFormed(cut), false);
  const answer = await chatCompletion(
    ai,
    [
      { role: "system", content: `${cut} 🔥` },
      { role: "user", content: cut },
    ],
    { temperature: 0, timeoutMs: 5000 },
  );
  const sent = bodies.at(-1)!;
  assert.doesNotMatch(sent, /\\ud[89ab][0-9a-f]{2}/i);
  const parsed = JSON.parse(sent);
  assert.equal(parsed.messages[0].content, "привет \uFFFD 🔥");
  assert.ok(parsed.messages.every((m: { content: string }) => isWellFormed(m.content)));
  assert.equal(answer, "привет \uFFFD");
  // A whole emoji stays whole.
  assert.equal(await ask("ахах 😂🔥"), "ахах 😂🔥");
});

test("a request that waits in line longer than its own timeout gives up, and the line moves on", async () => {
  active = peak = 0;
  const lines: string[] = [];
  const first = ask("400 медленный");
  const second = ask("быстрый", 150, (m) => lines.push(m));
  const third = ask("третий", 5000);
  const started = Date.now();
  await assert.rejects(second, /локальная нейросеть занята: запрос не дождался очереди/);
  assert.ok(Date.now() - started < 350, `${Date.now() - started} ms`);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^Нейросеть занята: запрос ждал очереди \d+ с и пропущен/);
  assert.equal(await first, "400 медленный");
  assert.equal(await third, "третий");
  // The one that gave up never ran, and nothing ever ran side by side.
  assert.ok(!bodies.some((b) => b.includes("быстрый")));
  assert.equal(peak, 1);
});

test("a request that did get its turn is not cut short by the time it waited", async () => {
  // 250 ms in line plus 250 ms running is longer than its 400 ms timeout.
  const first = ask("250 первый");
  const second = ask("250 второй", 400);
  assert.equal(await second, "250 второй");
  assert.equal(await first, "250 первый");
});

test("when too many are already waiting, a new request is turned away at once", async () => {
  const lines: string[] = [];
  const running = ask("400 занят");
  const queued = Array.from({ length: MAX_WAITING }, (_, i) => ask(`ждёт ${i}`));
  const started = Date.now();
  await assert.rejects(ask("лишний", 5000, (m) => lines.push(m)), /в очереди уже 5 запросов/);
  assert.ok(Date.now() - started < 100, `${Date.now() - started} ms`);
  assert.match(lines[0], /^Нейросеть занята: уже ждут 5 запросов/);
  assert.equal(await running, "400 занят");
  assert.deepEqual(await Promise.all(queued), queued.map((_, i) => `ждёт ${i}`));
  // Room again once the line has cleared.
  assert.equal(await ask("снова"), "снова");
});

test("no model at all is still null, not an error", () => {
  const key = process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    assert.equal(chatCompletion(undefined, [{ role: "user", content: "x" }], { temperature: 0, timeoutMs: 1000 }), null);
  } finally {
    if (key !== undefined) process.env.OPENAI_API_KEY = key;
  }
});
