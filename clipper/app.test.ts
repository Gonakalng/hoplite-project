import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { ClipperApp, limiter, recordedAt, sessionAt } from "./app.ts";
import { type ChannelConfig, normalizeConfig } from "./config.ts";
import type { Segment } from "./recorder.ts";
import type { ViewerClips, ViewerMoment } from "./viewers.ts";
import { envWith } from "./youtube.ts";

const seg = (session: number, wallStart: number, wallEnd: number): Segment => ({ file: `s${session}_${wallStart}.ts`, session, wallStart, wallEnd });

test("a moment belongs to the session of the segment that contains it", () => {
  const segments = [seg(1, 0, 2000), seg(1, 2000, 4000), seg(2, 100_000, 102_000), seg(2, 102_000, 104_000)];
  assert.equal(sessionAt(segments, 3000), 1);
  assert.equal(sessionAt(segments, 103_000), 2);
});

test("a moment not inside any segment takes the latest one that starts before it", () => {
  const segments = [seg(1, 0, 2000), seg(1, 2000, 4000), seg(2, 100_000, 102_000)];
  // In the gap, or just past the end of the last segment: the stream dropped.
  assert.equal(sessionAt(segments, 50_000), 1);
  assert.equal(sessionAt(segments, 4001), 1);
  assert.equal(sessionAt(segments, 102_500), 2);
});

test("a moment older than everything recorded falls back to the oldest segment", () => {
  assert.equal(sessionAt([seg(3, 10_000, 12_000)], 5000), 3);
  assert.equal(sessionAt([], 5000), null);
});

test(".env values with $ patterns and line breaks stay as they are", () => {
  assert.equal(envWith("A=1\nTOKEN=old\nB=2\n", "TOKEN", "x$&y$$z$1"), "A=1\nTOKEN=x$&y$$z$1\nB=2\n");
  assert.equal(envWith("A=1", "TOKEN", "t$&"), "A=1\nTOKEN=t$&\n");
  assert.equal(envWith("", "TOKEN", "t"), "TOKEN=t\n");
  assert.equal(envWith("A=1\nTOKEN=old\r\nB=2\r\n", "TOKEN", "new"), "A=1\nTOKEN=new\r\nB=2\r\n");
  assert.equal(envWith("A=1\nTOKEN=old\nB=2\n", "TOKEN", null), "A=1\nB=2\n");
});

test("speech is needed whenever any clip would be transcribed", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "app-"));
  const config = normalizeConfig({ workDir: dir });
  config.subtitles.enabled = false;
  config.clip.title = false;
  config.clip.smartCut = false;
  config.select.enabled = false;
  config.channels = [{ url: "https://kick.com/foo" }, { url: "https://kick.com/bar" }];
  const app = new ClipperApp(config);
  assert.equal(app.needsSpeech(), false);

  config.channels[1].settings = { clip: { smartCut: true } };
  assert.equal(app.needsSpeech(), true, "one channel's own smart cut");
  delete config.channels[1].settings;
  assert.equal(app.needsSpeech(), false);

  config.select.enabled = true;
  assert.equal(app.needsSpeech(), true, "selection transcribes too");
  config.select.enabled = false;
  config.clip.title = true;
  assert.equal(app.needsSpeech(), true);
  config.clip.title = false;
  config.channels[0].settings = { subtitles: { enabled: true } };
  assert.equal(app.needsSpeech(), true);
  rmSync(dir, { recursive: true, force: true });
});

type Runner = {
  recorder: { segments: Segment[]; live: boolean; session: number; holds: Set<{ since: number }> };
  weak: number[];
  viewers: ViewerClips;
  viewerWaiting: { at: number; title: string }[];
  twitch: boolean;
  viewerMoments(moments: ViewerMoment[]): void;
  expireViewerWaiting(now: number): void;
  endRound(last?: boolean): void;
  stop(): Promise<void>;
};
const MIN = 60_000;

// A channel that is live with `minutes` of recording behind it. Not Twitch,
// so nothing connects to a chat; the programs don't exist, so the recorder
// idles and any cut fails at once.
function watching(minutes: number) {
  const dir = mkdtempSync(path.join(tmpdir(), "app-"));
  const config = normalizeConfig({ workDir: dir, channels: [{ url: "https://kick.com/foo" }] });
  const app = new ClipperApp(config);
  app.tools = { ffmpeg: path.join(dir, "no-ffmpeg"), ytDlp: path.join(dir, "no-yt-dlp") };
  const logs: string[] = [];
  // The viewer moments a clip was started for, in that order.
  const taken: string[] = [];
  app.subscribe((e) => {
    if (e.type !== "log") return;
    logs.push(e.line.message);
    const match = /^момент(?:!| в очереди) \(?зритель сделал клип «([^»]*)»/.exec(e.line.message);
    if (match) taken.push(match[1]);
  });
  (app as unknown as { startChannel(channel: ChannelConfig): void }).startChannel(config.channels[0]);
  const runner = app.channels.get("foo") as unknown as Runner;
  const now = Date.now();
  // The cut leaves its working files next to the recording.
  runner.recorder.segments = [{ ...seg(1, now - minutes * MIN, now), file: path.join(dir, "s1_000000.ts") }];
  runner.recorder.session = 1;
  runner.recorder.live = true;
  // What the viewers' clip of a moment at `at` looks like in Twitch's list.
  const pressed = (id: string, at: number, title: string) => ({ id, title, at: at + 8000 });
  const report = (...clips: ReturnType<typeof pressed>[]) => runner.viewerMoments(runner.viewers.add(clips, Date.now()));
  const close = async () => {
    await runner.stop();
    rmSync(dir, { recursive: true, force: true });
  };
  return { app, runner, logs, taken, now, pressed, report, close };
}

test("a moment viewers clipped: a vote for the clip in selection, a second look at a weak one, or a new moment", async () => {
  const { app, runner, taken, now, pressed, report, close } = watching(9);

  const made = now - 5 * MIN;
  app.clips.add({ id: "foo-1", file: "a.mp4", channel: "foo", url: "", at: new Date(made).toISOString(), reason: "чат", title: "А", durationSeconds: 30, layout: "blur", score: 4, why: ["яркий пик"], candidate: true });
  report(pressed("v1", made + 5000, "тот же момент"));
  assert.deepEqual([app.clips.get("foo-1")?.score, app.clips.get("foo-1")?.viewers], [6, 1]);
  report(pressed("v2", made + 15_000, "и ещё один"));
  assert.deepEqual(app.clips.get("foo-1")?.why, ["клипов зрителей: 2", "яркий пик"]);
  assert.equal(app.clips.get("foo-1")?.score, 6.5);
  // Within the pause between clips of it, but outside what the clip shows: no vote.
  report(pressed("v3", made + 80_000, "рядом"));
  assert.equal(app.clips.get("foo-1")?.score, 6.5);
  assert.deepEqual(taken, []);

  report(pressed("old", now - 20 * MIN, "до начала записи"));
  assert.deepEqual(taken, []);

  const weak = now - 3 * MIN;
  runner.weak = [weak];
  report(pressed("v4", weak + 20_000, "слабый"));
  assert.deepEqual(runner.weak, []);
  report(pressed("v5", now - MIN, "новый"));
  report(pressed("v6", now - MIN + 40_000, "новый, другой зритель"));
  assert.deepEqual(taken, ["слабый", "новый"]);

  await close();
});

test("of many moments viewers clipped at once only the two most clipped are cut, and more at Twitch's next list refresh", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { app, runner, logs, taken, now, pressed, report, close } = watching(12);
  const skipped = () => logs.filter((l) => l.startsWith("зрители вырезали ещё моментов"));

  const [one, three, single, two] = [now - 11 * MIN, now - 9 * MIN, now - 7 * MIN, now - 5 * MIN];
  report(
    pressed("a", one, "один зритель"),
    pressed("b1", three, "трое"),
    pressed("b2", three + 5000, "трое, второй"),
    pressed("b3", three + 12_000, "трое, третий"),
    // The same moment as «трое», clipped a minute on: neither cut nor counted as passed over.
    pressed("b4", three + 60_000, "трое, позже"),
    pressed("c", single, "ещё один зритель"),
    pressed("d1", two, "двое"),
    pressed("d2", two + 9000, "двое, второй"),
  );
  assert.deepEqual(taken, ["трое", "двое"]);
  assert.deepEqual(skipped(), ["зрители вырезали ещё моментов: 2. Не режу их: по клипам зрителей не больше 2 за одно обновление списка"]);

  // A clip of a moment the program found by itself still gets the viewers' vote.
  const made = now - 3 * MIN;
  app.clips.add({ id: "foo-1", file: "a.mp4", channel: "foo", url: "", at: new Date(made).toISOString(), reason: "чат", title: "А", durationSeconds: 30, layout: "blur", score: 4, candidate: true });
  report(pressed("e", made, "тот же момент"), pressed("f", now - MIN, "лишний"));
  assert.equal(app.clips.get("foo-1")?.score, 6);
  assert.deepEqual(taken, ["трое", "двое"]);
  assert.equal(skipped().length, 2);

  // Twitch refreshes the list every ten minutes; the program can notice it up
  // to a minute early, and the new batch must not be passed over for that.
  t.mock.timers.setTime(now + 9 * MIN);
  runner.recorder.segments.push({ ...seg(1, now, now + 9 * MIN), file: runner.recorder.segments[0].file });
  report(pressed("g", now + 7 * MIN, "следующая пачка"));
  assert.deepEqual(taken, ["трое", "двое", "следующая пачка"]);

  await close();
});

test("a moment several viewers clipped that comes after the places are taken waits for the next free one", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { runner, logs, taken, now, pressed, report, close } = watching(12);
  const held = (at: number) => [...runner.recorder.holds].some((h) => h.since === at - 45_000);

  report(pressed("a", now - 6 * MIN, "первый"), pressed("b", now - 4 * MIN, "второй"));
  assert.deepEqual(taken, ["первый", "второй"]);

  // The rest of the same list reaches the program a minute later.
  t.mock.timers.setTime(now + MIN);
  const five = now - 9 * MIN;
  report(
    ...[0, 1, 2, 3, 4].map((i) => pressed(`c${i}`, five + i * 3000, "пятеро")),
    pressed("d", now - 2 * MIN, "одиночка"),
  );
  assert.deepEqual(taken, ["первый", "второй"]);
  assert.deepEqual(runner.viewerWaiting.map((m) => m.title), ["пятеро"]);
  assert.ok(held(five), "its part of the recording stays on disk");
  assert.ok(logs.some((l) => l.startsWith("зрители вырезали ещё момент «пятеро» (клипов зрителей: 5)")));
  assert.ok(logs.some((l) => l.startsWith("зрители вырезали ещё моментов: 1. Не режу их")), "one viewer's moment is passed over as before");

  // More clips of the moment that waits are its votes, not one more moment.
  t.mock.timers.setTime(now + 2 * MIN);
  report(pressed("c5", five + 20_000, "пятеро, шестой"));
  assert.deepEqual(runner.viewerWaiting.map((m) => m.title), ["пятеро"]);
  assert.equal(logs.filter((l) => l.startsWith("зрители вырезали ещё момент «")).length, 1);

  // The places are free again: it goes before the new moments one viewer clipped.
  t.mock.timers.setTime(now + 9 * MIN);
  runner.recorder.segments.push({ ...seg(1, now, now + 9 * MIN), file: runner.recorder.segments[0].file });
  report(pressed("e", now + 5 * MIN, "новый"), pressed("f", now + 7 * MIN, "ещё новый"));
  assert.deepEqual(taken, ["первый", "второй", "пятеро", "новый"]);
  assert.deepEqual(runner.viewerWaiting, []);

  await close();
});

test("a waiting viewers' moment that never gets a place is let go, and an error doesn't lose it", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { app, runner, logs, now, pressed, report, close } = watching(12);
  const two = now - 8 * MIN;
  const held = () => [...runner.recorder.holds].some((h) => h.since === two - 45_000);
  report(pressed("a", now - 6 * MIN, "первый"), pressed("b", now - 4 * MIN, "второй"));
  report(pressed("c1", two, "двое"), pressed("c2", two + 4000, "двое, второй"));
  assert.equal(runner.viewerWaiting.length, 1);

  // The clip list can't be saved: the moment keeps waiting, with its recording.
  const made = now - 2 * MIN;
  app.clips.add({ id: "foo-1", file: "a.mp4", channel: "foo", url: "", at: new Date(made).toISOString(), reason: "чат", title: "А", durationSeconds: 30, layout: "blur", score: 4, candidate: true });
  const update = app.clips.update;
  app.clips.update = () => {
    throw new Error("диск полон");
  };
  assert.throws(() => report(pressed("v1", made, "тот же"), pressed("v2", made + 3000, "тот же"), pressed("v3", made + 6000, "тот же")), /диск полон/);
  app.clips.update = update;
  assert.equal(runner.viewerWaiting.length, 1);
  assert.ok(held());

  runner.expireViewerWaiting(now + 9 * MIN);
  assert.equal(runner.viewerWaiting.length, 1, "still in time");
  runner.expireViewerWaiting(now + 11 * MIN);
  assert.deepEqual(runner.viewerWaiting, []);
  assert.ok(!held(), "the recording is let go");
  assert.ok(logs.some((l) => l.startsWith("не дождался места для момента зрителей «двое»")));

  await close();
});

test("a viewers' moment is cut after the stream ended, but not one that fell into a break in the recording", async () => {
  const { runner, taken, now, pressed, report, close } = watching(12);
  // The stream dropped for a minute five minutes ago.
  const { file } = runner.recorder.segments[0];
  runner.recorder.segments = [
    { ...seg(1, now - 12 * MIN, now - 6 * MIN), file },
    { ...seg(2, now - 5 * MIN, now), file },
  ];
  runner.recorder.session = 2;
  assert.equal(recordedAt(runner.recorder.segments, now - 5.5 * MIN), false);
  assert.equal(recordedAt(runner.recorder.segments, now - 6 * MIN + 2000), true, "segment times are off by a second or so");
  assert.equal(recordedAt(runner.recorder.segments, now - 3 * MIN), true);
  assert.equal(recordedAt([], now), false);

  report(pressed("gap", now - 5.5 * MIN, "в разрыве"));
  assert.deepEqual(taken, []);

  // The clips of a stream's last minutes reach the program when it is over.
  runner.recorder.live = false;
  report(pressed("end", now - MIN, "конец стрима"));
  assert.deepEqual(taken, ["конец стрима"]);

  await close();
});

test("on a channel whose viewers' clips are read, a fresh clip waits for the next round and their votes", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { app, runner, now, pressed, report, close } = watching(30);
  const clip = (id: string, at: number, score: number) =>
    app.clips.add({ id, file: `${id}.mp4`, channel: "foo", url: "", at: new Date(at).toISOString(), reason: "чат", title: id, durationSeconds: 30, layout: "blur", score, candidate: true });

  // Not Twitch: nothing more can come, the round judges everything at once.
  clip("foo-weak", now - 5 * MIN, 3);
  runner.endRound();
  assert.equal(app.clips.get("foo-weak"), undefined);

  runner.twitch = true;
  clip("foo-old", now - 15 * MIN, 5);
  clip("foo-young", now - 5 * MIN, 3);
  runner.endRound();
  assert.equal(app.clips.get("foo-old")?.candidate, false);
  assert.equal(app.clips.get("foo-young")?.candidate, true, "viewers' clips of it may still come");

  report(pressed("v", now - 5 * MIN, "тот же момент"));
  assert.equal(app.clips.get("foo-young")?.score, 5);
  t.mock.timers.setTime(now + 10 * MIN);
  runner.endRound();
  assert.equal(app.clips.get("foo-young")?.candidate, false, "kept: the viewer's vote lifted it over the bar");

  // Stopping the channel leaves no next round to wait for.
  clip("foo-last", now + 9 * MIN, 6);
  await close();
  assert.equal(app.clips.get("foo-last")?.candidate, false);
});

test("only so many jobs run at a time, the rest go in turn", async () => {
  const limit = limiter(2);
  let running = 0;
  let most = 0;
  const started: number[] = [];
  const job = (n: number) =>
    limit(async () => {
      started.push(n);
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running--;
      return n;
    });
  assert.deepEqual(await Promise.all([1, 2, 3, 4, 5].map(job)), [1, 2, 3, 4, 5]);
  assert.equal(most, 2);
  assert.deepEqual(started, [1, 2, 3, 4, 5]);
  // A job that fails gives its place back.
  await assert.rejects(limit(async () => Promise.reject(new Error("нет"))));
  assert.deepEqual(await Promise.all([6, 7, 8].map(job)), [6, 7, 8]);
  assert.equal(most, 2);
});
