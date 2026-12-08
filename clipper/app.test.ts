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
