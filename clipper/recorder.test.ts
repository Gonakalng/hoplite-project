import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { Config } from "./config.ts";
import {
  firstUrl,
  layoutSegments,
  limiter,
  meanVolume,
  readNewLines,
  reconnectDelay,
  Recorder,
  type Segment,
} from "./recorder.ts";

// Old segments (10 minutes and more behind `now`) plus one fresh one.
function setup(tools = { ffmpeg: "ffmpeg", ytDlp: "yt-dlp" }) {
  const dir = mkdtempSync(path.join(tmpdir(), "recorder-"));
  const now = Date.now();
  const recorder = new Recorder(
    "https://example.com/live",
    dir,
    tools,
    { bufferMinutes: 2, quality: "best", segmentSeconds: 2 } as Config,
    () => {},
    () => {},
  );
  const segments: Segment[] = [];
  for (let i = 0; i < 6; i++) {
    const file = path.join(dir, `s1_${i}.ts`);
    writeFileSync(file, "x");
    const wallEnd = now - (10 - i) * 60_000;
    segments.push({ file, session: 1, wallStart: wallEnd - 2000, wallEnd });
  }
  const fresh = path.join(dir, "s1_fresh.ts");
  writeFileSync(fresh, "x");
  segments.push({ file: fresh, session: 1, wallStart: now - 2000, wallEnd: now });
  recorder.segments = [...segments];
  const prune = () => (recorder as unknown as { prune(): void }).prune();
  return { dir, now, recorder, prune, segments };
}

test("prune drops what is older than the buffer", () => {
  const { dir, recorder, prune } = setup();
  prune();
  assert.equal(recorder.segments.length, 1);
  rmSync(dir, { recursive: true, force: true });
});

test("a hold keeps every segment that ends after its start, until released", () => {
  const { dir, recorder, prune, segments } = setup();
  const release = recorder.hold(segments[2].wallEnd - 1000);
  prune();
  // Segments 0 and 1 end before the held time and go; the rest stay.
  assert.deepEqual(
    recorder.segments.map((s) => s.file),
    segments.slice(2).map((s) => s.file),
  );
  release();
  prune();
  assert.equal(recorder.segments.length, 1);
  rmSync(dir, { recursive: true, force: true });
});

test("the earliest of several holds wins", () => {
  const { dir, recorder, prune, segments } = setup();
  const late = recorder.hold(segments[4].wallEnd - 1000);
  const early = recorder.hold(segments[1].wallEnd - 1000);
  prune();
  assert.equal(recorder.segments.length, segments.length - 1);
  early();
  prune();
  assert.equal(recorder.segments.length, segments.length - 4);
  late();
  rmSync(dir, { recursive: true, force: true });
});

test("a session can grow only while it is the live one", () => {
  const { dir, recorder } = setup();
  recorder.session = 2;
  assert.equal(recorder.growing(2), false, "not live yet");
  recorder.live = true;
  assert.equal(recorder.growing(2), true);
  assert.equal(recorder.growing(1), false, "an older session never grows");
  recorder.live = false;
  assert.equal(recorder.growing(2), false);
  rmSync(dir, { recursive: true, force: true });
});

test("releasing a hold deletes what it was keeping, without waiting for the next poll", () => {
  const { dir, recorder, prune, segments } = setup();
  const release = recorder.hold(segments[2].wallEnd - 1000);
  prune();
  assert.equal(recorder.segments.length, 5);
  release();
  assert.equal(recorder.segments.length, 1);
  assert.equal(existsSync(segments[2].file), false);
  rmSync(dir, { recursive: true, force: true });
});

test("a file that cannot be deleted does not break prune and is retried later", () => {
  const { dir, recorder, prune, segments } = setup();
  // rmSync refuses a directory without `recursive`, which stands in for a
  // file locked by antivirus.
  rmSync(segments[0].file);
  mkdirSync(segments[0].file);
  assert.doesNotThrow(prune);
  assert.equal(recorder.segments.length, 1);
  rmSync(segments[0].file, { recursive: true });
  writeFileSync(segments[0].file, "x");
  prune();
  assert.equal(existsSync(segments[0].file), false);
  rmSync(dir, { recursive: true, force: true });
});

test("a channel waiting offline prunes by the buffer age and honours holds", async () => {
  // Node rejects yt-dlp's arguments and exits with an error, like a lookup that found no stream.
  const { dir, recorder, segments } = setup({ ffmpeg: "ffmpeg", ytDlp: process.execPath });
  recorder.hold(segments[2].wallEnd - 1000);
  const controller = new AbortController();
  const done = recorder.run(controller.signal);
  try {
    await until(() => recorder.segments.length < segments.length);
  } finally {
    controller.abort();
    await done;
  }
  assert.equal(recorder.offline, true);
  assert.deepEqual(
    recorder.segments.map((s) => s.file),
    segments.slice(2).map((s) => s.file),
  );
  assert.equal(existsSync(segments[1].file), false);
  assert.equal(existsSync(segments[2].file), true);
  rmSync(dir, { recursive: true, force: true });
});

test("stream URL: first line, no Windows line ending", () => {
  assert.equal(firstUrl("https://a/video\r\nhttps://b/audio\r\n"), "https://a/video");
  assert.equal(firstUrl("https://a/video\n"), "https://a/video");
  assert.equal(firstUrl("https://a/video"), "https://a/video");
  assert.equal(firstUrl(" \r\n"), null);
  assert.equal(firstUrl(""), null);
});

test("quick failures back off up to a minute, a long session resets it", () => {
  let wait = 0;
  const waits: number[] = [];
  for (let i = 0; i < 6; i++) {
    wait = reconnectDelay(wait, 1000);
    waits.push(wait);
  }
  assert.deepEqual(waits, [5000, 10_000, 20_000, 40_000, 60_000, 60_000]);
  assert.equal(reconnectDelay(60_000, 10 * 60_000), 5000);
});

test("the segment list is read from where it was left, one complete line at a time", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "recorder-"));
  const list = path.join(dir, "s1.csv");
  assert.deepEqual(readNewLines(list, 0), { lines: [], offset: 0 }, "no file yet");
  writeFileSync(list, "a.ts,0.0,2.0\r\nb.ts,2.0,4.0\nc.ts,4.0");
  const first = readNewLines(list, 0);
  assert.deepEqual(first.lines, ["a.ts,0.0,2.0", "b.ts,2.0,4.0"]);
  assert.equal(first.offset, "a.ts,0.0,2.0\r\nb.ts,2.0,4.0\n".length);
  assert.deepEqual(readNewLines(list, first.offset), { lines: [], offset: first.offset }, "last line is unfinished");
  appendFileSync(list, ",6.0\n");
  const second = readNewLines(list, first.offset);
  assert.deepEqual(second.lines, ["c.ts,4.0,6.0"]);
  assert.deepEqual(readNewLines(list, second.offset), { lines: [], offset: second.offset });
  rmSync(dir, { recursive: true, force: true });
});

test("segments found together are laid out back to back, the newest ending now", () => {
  const rows = ["a.ts,0.0,2.0", "b.ts,2.0,4.0", "broken.ts,4.0", "c.ts,4.0,6.5"];
  const found = layoutSegments(rows, "/buf", 3, 100_000);
  assert.deepEqual(
    found.map((s) => [path.basename(s.file), s.session, s.wallStart, s.wallEnd]),
    [
      ["a.ts", 3, 93_500, 95_500],
      ["b.ts", 3, 95_500, 97_500],
      ["c.ts", 3, 97_500, 100_000],
    ],
  );
  assert.deepEqual(layoutSegments([], "/buf", 1, 5), []);
});

test("a limiter runs a few at once, queues a few and skips the rest", async () => {
  const limited = limiter(2, 3);
  let running = 0;
  let peak = 0;
  const gates: (() => void)[] = [];
  const task = () =>
    new Promise<number>((resolve) => {
      running++;
      peak = Math.max(peak, running);
      gates.push(() => {
        running--;
        resolve(1);
      });
    });
  const results = Array.from({ length: 8 }, () => limited(task, NaN));
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(running, 2);
  // Of 8: 2 running, 3 waiting, and the last 3 were skipped at once.
  assert.equal((await Promise.all(results.slice(5))).every(Number.isNaN), true);
  while (gates.length) {
    gates.shift()!();
    await new Promise((r) => setTimeout(r, 1));
  }
  const settled = await Promise.all(results);
  assert.equal(settled.filter((v) => v === 1).length, 5);
  assert.equal(peak, 2);
  assert.equal(await limited(async () => 7, NaN), 7, "free again afterwards");
});

test("a failed task gives its slot back", async () => {
  const limited = limiter(1, 1);
  await assert.rejects(limited(() => Promise.reject(new Error("boom")), 0));
  assert.equal(await limited(async () => 5, 0), 5);
});

test("meanVolume is NaN when ffmpeg prints no volume", async () => {
  assert.ok(Number.isNaN(await meanVolume(process.execPath, "missing.ts")));
});

test("ffmpeg children are killed when the program exits", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "recorder-"));
  const beat = path.join(dir, "beat");
  const child = path.join(dir, "beat.cjs");
  writeFileSync(
    child,
    `const fs = require("node:fs"); setInterval(() => fs.appendFileSync(${JSON.stringify(beat)}, "."), 50);`,
  );
  const url = new URL("./recorder.ts", import.meta.url).href;
  const script = `
    import { spawn } from "node:child_process";
    import { trackChild } from ${JSON.stringify(url)};
    trackChild(spawn(process.execPath, [${JSON.stringify(child)}], { stdio: "ignore" }));
    setTimeout(() => process.exit(0), 600);
  `;
  execFileSync(process.execPath, ["--input-type=module", "-e", script]);
  await new Promise((r) => setTimeout(r, 300));
  const size = statSync(beat).size;
  assert.ok(size > 0, "the child was running");
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(statSync(beat).size, size, "and stopped with the program");
  rmSync(dir, { recursive: true, force: true });
});

// Fake yt-dlp and ffmpeg: ffmpeg lists a new segment every 100 ms and, after
// "q", one more before it exits. They need a shebang, so Windows skips them.
const unix = { skip: process.platform === "win32" };

function fakeRecorder(log: (msg: string) => void = () => {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "recorder-"));
  const script = (name: string, body: string) => {
    const file = path.join(dir, name);
    writeFileSync(file, `#!${process.execPath}\n${body}`);
    chmodSync(file, 0o755);
    return file;
  };
  const tools = {
    ytDlp: script("fake-yt-dlp", `process.stdout.write("http://fake/video\\r\\nhttp://fake/audio\\r\\n");`),
    ffmpeg: script(
      "fake-ffmpeg",
      `
      const fs = require("node:fs");
      const path = require("node:path");
      const args = process.argv.slice(2);
      const list = args[args.indexOf("-segment_list") + 1];
      const pattern = args[args.length - 1];
      let n = 0;
      function emit() {
        const file = pattern.replace("%06d", String(n).padStart(6, "0"));
        fs.writeFileSync(file, "x");
        fs.appendFileSync(list, path.basename(file) + "," + n * 2 + ".0," + (n * 2 + 2) + ".0\\n");
        fs.writeFileSync(path.join(path.dirname(list), "ready"), "");
        n++;
      }
      emit();
      const timer = setInterval(emit, 100);
      process.stdin.on("data", () => { clearInterval(timer); emit(); process.exit(0); });
      `,
    ),
  };
  const recorder = new Recorder(
    "https://example.com/live",
    dir,
    tools,
    { bufferMinutes: 2, quality: "best", segmentSeconds: 2 } as Config,
    log,
    () => {},
  );
  return { dir, recorder };
}

test("the segment ffmpeg closes on its way out is not lost", unix, async () => {
  const { dir, recorder } = fakeRecorder();
  const controller = new AbortController();
  const done = recorder.run(controller.signal);
  try {
    await until(() => existsSync(path.join(dir, "ready")));
    await new Promise((r) => setTimeout(r, 700));
  } finally {
    controller.abort();
    await done;
  }
  const listed = readFileSync(path.join(dir, "s1.csv"), "utf8").trim().split("\n");
  assert.equal(recorder.segments.length, listed.length, "every listed segment, once");
  assert.equal(path.basename(recorder.segments.at(-1)!.file), listed.at(-1)!.split(",")[0]);
  assert.equal(recorder.live, false);
  rmSync(dir, { recursive: true, force: true });
});

test("a pause of this program does not make a healthy ffmpeg look stalled", unix, async () => {
  const logs: string[] = [];
  const { dir, recorder } = fakeRecorder((msg) => logs.push(msg));
  (recorder as unknown as { stallMs: number }).stallMs = 1500;
  const controller = new AbortController();
  const done = recorder.run(controller.signal);
  try {
    await until(() => existsSync(path.join(dir, "ready")));
    // Nothing is read from the list during this pause, like a long synchronous job.
    const resume = Date.now() + 2000;
    while (Date.now() < resume) {
      // busy wait
    }
    await new Promise((r) => setTimeout(r, 1000));
    assert.deepEqual(
      logs.filter((l) => l.includes("завис")),
      [],
    );
    assert.equal(recorder.session, 1);
  } finally {
    controller.abort();
    await done;
    rmSync(dir, { recursive: true, force: true });
  }
});

// Twitch can open every new viewing with ads that end in a jump ffmpeg stops
// at; only the address already in use gets past them.
test("after a break the stream is read from the same address, and a new one is asked for only when that gives nothing", unix, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "recorder-"));
  const script = (name: string, body: string) => {
    const file = path.join(dir, name);
    writeFileSync(file, `#!${process.execPath}\n${body}`);
    chmodSync(file, 0o755);
    return file;
  };
  const lookups = path.join(dir, "lookups");
  const runs = path.join(dir, "runs");
  const tools = {
    // Every lookup gives another address.
    ytDlp: script(
      "fake-yt-dlp",
      `
      const fs = require("node:fs");
      fs.appendFileSync(${JSON.stringify(lookups)}, "x");
      process.stdout.write("http://fake/" + fs.readFileSync(${JSON.stringify(lookups)}, "utf8").length + "\\n");
      `,
    ),
    // The first run records two segments and drops, the second gets nothing
    // from the address, later ones record until stopped.
    ffmpeg: script(
      "fake-ffmpeg",
      `
      const fs = require("node:fs");
      const path = require("node:path");
      const args = process.argv.slice(2);
      const list = args[args.indexOf("-segment_list") + 1];
      const pattern = args[args.length - 1];
      fs.appendFileSync(${JSON.stringify(runs)}, args[args.indexOf("-i") + 1] + "\\n");
      const run = fs.readFileSync(${JSON.stringify(runs)}, "utf8").trim().split("\\n").length;
      let n = 0;
      function emit() {
        const file = pattern.replace("%06d", String(n).padStart(6, "0"));
        fs.writeFileSync(file, "x");
        fs.appendFileSync(list, path.basename(file) + "," + n * 2 + ".0," + (n * 2 + 2) + ".0\\n");
        n++;
      }
      if (run === 1) { emit(); emit(); process.exit(0); }
      if (run === 2) process.exit(1);
      emit();
      const timer = setInterval(emit, 100);
      process.stdin.on("data", () => { clearInterval(timer); process.exit(0); });
      `,
    ),
  };
  const recorder = new Recorder("https://example.com/live", dir, tools, { bufferMinutes: 2, quality: "best", segmentSeconds: 2 } as Config, () => {}, () => {});
  (recorder as unknown as { waitScale: number }).waitScale = 0.01;
  const controller = new AbortController();
  const done = recorder.run(controller.signal);
  try {
    await until(() => recorder.session === 3 && recorder.live, 15_000);
  } finally {
    controller.abort();
    await done;
  }
  assert.deepEqual(readFileSync(runs, "utf8").trim().split("\n"), ["http://fake/1", "http://fake/1", "http://fake/2"]);
  assert.equal(readFileSync(lookups, "utf8").length, 2);
  rmSync(dir, { recursive: true, force: true });
});

async function until(check: () => boolean, ms = 5000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error("timed out waiting");
    await new Promise((r) => setTimeout(r, 10));
  }
}
