import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { type Bench, benchAi, benchEncode, benchSummary, capacity, keepRecordingRate, loadBench, sampleWindow, saveBench, speechSample } from "./bench.ts";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
const ffmpeg = { skip: !hasFfmpeg, timeout: 120_000 };

const bench = (over: Partial<Bench> = {}): Bench => ({
  at: "2026-12-07T16:00:00.000Z",
  cpu: "Intel(R) Core(TM) i3-10100F CPU @ 3.60GHz",
  threads: 8,
  whisper: [
    { model: "base", speed: 6, error: null },
    { model: "small", speed: 2, error: null },
  ],
  ai: { model: "qwen2.5-7b-instruct-q4_k_m.gguf", seconds: 60, error: null },
  encode: [
    { encoder: "libx264", speed: 1.5 },
    { encoder: "h264_amf", speed: 6 },
  ],
  recordingGbPerHour: 2.84,
  disturbed: false,
  ...over,
});

test("the second pass gets through as much stream a day as the slower of speech recognition and the model", () => {
  // The model: a window every 60 s, each moving the stream on by 4 minutes: 96 hours a day.
  assert.deepEqual(capacity(bench()), [
    { model: "base", hours: 96, limitedByAi: true },
    { model: "small", hours: 48, limitedByAi: false },
  ]);
  // Without the model measured only speech recognition counts.
  assert.deepEqual(capacity(bench({ ai: { model: null, seconds: null, error: "выключена" } })), [
    { model: "base", hours: 144, limitedByAi: false },
    { model: "small", hours: 48, limitedByAi: false },
  ]);
  // A model that didn't run has no capacity at all.
  assert.deepEqual(
    capacity(bench({ whisper: [{ model: "base", speed: null, error: "нет программы" }] })),
    [],
  );
});

test("the summary says the numbers in plain words", () => {
  assert.deepEqual(benchSummary(bench()), [
    "Процессор: Intel(R) Core(TM) i3-10100F CPU @ 3.60GHz, потоков: 8.",
    "Распознавание речи, модель base: минута стрима за 10 с. За сутки без остановки — 144 ч стрима.",
    "Распознавание речи, модель small: минута стрима за 30 с. За сутки без остановки — 48 ч стрима.",
    "Нейросеть (qwen2.5-7b-instruct-q4_k_m.gguf): пять минут стрима читает за 60 с. За сутки без остановки — 96 ч стрима.",
    "Кодирование тестового видео: процессор — минута за 40 с; видеокарта AMD — минута за 10 с. Настоящий клип собирается дольше, эти числа нужны, чтобы сравнить процессор с видеокартой.",
    "Место под запись: 2,8 ГБ на час стрима одного канала.",
    "Второй проход с моделью base: до 96 ч стрима в сутки — это 12 каналов по 8 часов в день; упирается в нейросеть.",
    "Второй проход с моделью small: до 48 ч стрима в сутки — это 6 каналов по 8 часов в день.",
  ]);
});

test("the summary says what was not measured and why, and warns when a clip was being cut", () => {
  const lines = benchSummary(
    bench({
      whisper: [
        { model: "base", speed: 0.5, error: null },
        { model: "small", speed: null, error: "нет программы" },
      ],
      ai: { model: null, seconds: null, error: "нейросеть выключена, и её модель ещё не скачана (4,7 ГБ)" },
      encode: [],
      recordingGbPerHour: null,
      disturbed: true,
    }),
  );
  assert.deepEqual(lines.slice(1), [
    "Распознавание речи, модель base: минута стрима за 120 с. За сутки без остановки — 12 ч стрима.",
    "Распознавание речи, модель small: не измерено (нет программы).",
    "Нейросеть: не измерена (нейросеть выключена, и её модель ещё не скачана (4,7 ГБ)).",
    "Место под запись: не измерено, во время замера ни один канал не был в эфире.",
    "Второй проход с моделью base: до 12 ч стрима в сутки — это 1 канал по 8 часов в день; без учёта нейросети.",
    "Во время замера программа резала клип, поэтому числа занижены. Повторите замер, когда клипы не режутся.",
  ]);
  // Slower than one long stream a day, and the plural forms.
  const slow = benchSummary(bench({ whisper: [{ model: "small", speed: 0.2, error: null }], ai: { model: "m", seconds: 30, error: null } }));
  assert.equal(slow.at(-1), "Второй проход с моделью small: до 4,8 ч стрима в сутки — это меньше одного канала, если он в эфире 8 часов в день.");
  const fast = benchSummary(bench({ whisper: [{ model: "base", speed: 1, error: null }], ai: { model: "m", seconds: 30, error: null } }));
  assert.match(fast.at(-1)!, /до 24 ч стрима в сутки — это 3 канала по 8 часов в день\.$/);
});

test("a measurement is kept between starts", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bench-"));
  assert.equal(loadBench(dir), null);
  saveBench(dir, bench());
  assert.deepEqual(loadBench(dir), bench());
  rmSync(dir, { recursive: true, force: true });
});

test("a measurement file that benchSummary can't read is treated as no measurement", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bench-"));
  try {
    const write = (value: unknown) => writeFileSync(path.join(dir, "bench.json"), typeof value === "string" ? value : JSON.stringify(value));
    const without = (key: keyof Bench) => {
      const copy: Partial<Bench> = bench();
      delete copy[key];
      return copy;
    };
    for (const broken of [
      without("whisper"),
      without("encode"),
      without("ai"),
      without("disturbed"),
      without("recordingGbPerHour"),
      bench({ whisper: [{ model: "base", speed: "fast" as unknown as number, error: null }] }),
      { ...bench(), ai: { model: null, error: null } },
      { ...bench(), encode: "libx264" },
      { ...bench(), threads: "8" },
      {},
      [],
      null,
      '{"cpu": "Intel", "thre',
      "",
    ]) {
      write(broken);
      assert.equal(loadBench(dir), null, JSON.stringify(broken));
    }
    // Everything a finished run can hold is accepted, and summarised without throwing.
    const odd = bench({ whisper: [], encode: [], ai: { model: null, seconds: null, error: "выключена" }, recordingGbPerHour: null, disturbed: true });
    write(odd);
    assert.deepEqual(loadBench(dir), odd);
    assert.ok(benchSummary(loadBench(dir)!).length > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a run that measured no disk space keeps the number from an earlier run", () => {
  const none = bench({ recordingGbPerHour: null });
  assert.equal(keepRecordingRate(none, bench({ recordingGbPerHour: 2.84 })).recordingGbPerHour, 2.84);
  assert.equal(keepRecordingRate(none, null).recordingGbPerHour, null);
  assert.equal(keepRecordingRate(none, bench({ recordingGbPerHour: null })).recordingGbPerHour, null);
  // A fresh measurement wins.
  assert.equal(keepRecordingRate(bench({ recordingGbPerHour: 1.5 }), bench({ recordingGbPerHour: 2.84 })).recordingGbPerHour, 1.5);
  // Only that number is carried over.
  assert.deepEqual(keepRecordingRate(none, bench({ recordingGbPerHour: 2.84, threads: 2 })), bench({ recordingGbPerHour: 2.84 }));
});

test("the window given to the model is five minutes of speech with times, and chat", () => {
  const { said, chat } = sampleWindow();
  const lines = said.split("\n");
  assert.match(lines[0], /^\[0-\d+\] \S/);
  assert.match(lines.at(-1)!, /^\[\d+-300\] /);
  assert.ok(said.split(/\s+/).length > 400, "about as many words as five minutes of talking");
  assert.ok(!said.includes("[whispers]"), "voice cues are not speech");
  assert.equal(chat.split("\n").length, 75);
});

async function fakeModel(reply: string, delayMs = 0) {
  const asked: string[] = [];
  const systems: string[] = [];
  const server = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url?.endsWith("/models")) return void res.end(JSON.stringify({ data: [{ id: "qwen2.5-7b-instruct" }] }));
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const messages = JSON.parse(body).messages as { content: string }[];
      const prompt = messages.at(-1)!.content;
      asked.push(prompt);
      systems.push(messages[0].content);
      // Only the window is slow; the warm-up answers at once.
      setTimeout(() => res.end(JSON.stringify({ choices: [{ message: { content: reply } }] })), prompt.includes("Чат:") ? delayMs : 0);
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`;
  return { url, asked, systems, close: () => new Promise((r) => server.close(r)) };
}

test("every timed request starts with a line of its own, so the server's prompt cache can't be reused", async () => {
  const fake = await fakeModel("[]");
  try {
    const ai = { enabled: true, engine: "lmstudio", url: fake.url, model: "x" } as const;
    await benchAi(ai, { force: false, log: () => {} });
    await benchAi(ai, { force: false, log: () => {} });
    // Per run: the warm-up, then the window being timed.
    assert.equal(fake.systems.length, 4);
    const [first, second] = [fake.systems[1], fake.systems[3]];
    assert.match(first, /^Замер \S+\. Ты монтажёр/);
    assert.match(second, /^Замер \S+\. Ты монтажёр/);
    assert.notEqual(first.slice(0, 40), second.slice(0, 40));
  } finally {
    await fake.close();
  }
});

test("the model is timed on the window only, after a warm-up, even when it is off in the settings", async () => {
  const fake = await fakeModel("[]", 400);
  try {
    const result = await benchAi({ enabled: false, engine: "lmstudio", url: fake.url, model: "Qwen2.5 7B" }, { force: false, log: () => {} });
    assert.equal(result.error, null);
    assert.equal(result.model, "qwen2.5-7b-instruct");
    assert.ok(result.seconds !== null && result.seconds >= 0.4 && result.seconds < 5, String(result.seconds));
    assert.equal(fake.asked.length, 2);
    assert.match(fake.asked[1], /^Речь стримера:\n\[0-/);
  } finally {
    await fake.close();
  }
});

test("a model that can't be reached or answers nothing is reported, not thrown", async () => {
  const down = await benchAi({ enabled: true, engine: "lmstudio", url: "http://127.0.0.1:9/v1", model: "x" }, { force: false, log: () => {} });
  assert.equal(down.seconds, null);
  assert.match(down.error ?? "", /LM Studio/);

  const fake = await fakeModel("");
  try {
    const empty = await benchAi({ enabled: true, engine: "lmstudio", url: fake.url, model: "x" }, { force: false, log: () => {} });
    assert.deepEqual([empty.seconds, empty.error], [null, "нейросеть ответила пусто"]);
  } finally {
    await fake.close();
  }
});

test("the speech sample is the show's voice lines as one 16 kHz mono recording", ffmpeg, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bench-"));
  const wav = path.join(dir, "speech.wav");
  const seconds = await speechSample("ffmpeg", wav);
  assert.ok(seconds > 60 && seconds < 120, String(seconds));
  const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=sample_rate,channels", "-of", "csv=p=0", wav], { encoding: "utf8" });
  if (probe.status === 0) assert.equal(probe.stdout.trim(), "16000,1");
  assert.ok(Math.abs(statSync(wav).size / 32_000 - seconds) < 0.1);
  rmSync(dir, { recursive: true, force: true });
});

test("encoding is timed for the encoders that work here, the processor's first", ffmpeg, async () => {
  const results = await benchEncode("ffmpeg", 1);
  assert.equal(results[0]?.encoder, "libx264");
  for (const r of results) assert.ok(r.speed > 0, `${r.encoder}: ${r.speed}`);
});
