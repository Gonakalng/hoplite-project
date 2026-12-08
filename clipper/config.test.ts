import assert from "node:assert/strict";
import fs, { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { mock, test } from "node:test";
import { ClipStore, type ClipRecord } from "./clips.ts";
import {
  channelConfig,
  channelName,
  defaults,
  loadConfig,
  normalizeChannelSettings,
  normalizeConfig,
  root,
  sameChannel,
  saveConfig,
  uniqueChannelName,
  writeFileAtomic,
} from "./config.ts";
import { layoutFilter, titleY } from "./layout.ts";

test("a streamer's own settings keep only allowed keys, clamped", () => {
  const settings = normalizeChannelSettings({
    clip: { layout: "image", image: "cover.png", webcamZoom: 9 },
    subtitles: { model: "large-v3", fontSize: 90 },
    publish: { youtube: { enabled: true } },
  });
  assert.deepEqual(settings, {
    clip: { layout: "image", image: "cover.png", webcamZoom: 3 },
    subtitles: { fontSize: 90 },
  });
});

test("image names can't point outside the images folder", () => {
  for (const image of ["../secret.png", "a/b.png", "..", ".env"]) {
    assert.equal(normalizeChannelSettings({ clip: { image } }).clip?.image, "");
  }
});

test("a channel's settings go over the common ones and survive saving", () => {
  const config = normalizeConfig({
    channels: [{ url: "https://twitch.tv/skywave", settings: { clip: { layout: "image", image: "sky.png" } } }],
    clip: { webcamZoom: 2 },
  });
  const effective = channelConfig(config, config.channels[0]);
  assert.equal(effective.clip.layout, "image");
  assert.equal(effective.clip.image, "sky.png");
  assert.equal(effective.clip.webcamZoom, 2);
  assert.equal(config.clip.layout, "auto");
  assert.deepEqual(normalizeConfig(config).channels[0].settings, { clip: { layout: "image", image: "sky.png" } });
});

test("image layout: picture on top from the second input, title on the seam", () => {
  const filter = layoutFilter({ kind: "image", camH: 760 }, null);
  assert.match(filter, /^\[1:v\]/);
  assert.match(filter, /\[0:v\]crop=/);
  assert.match(filter, /vstack=shortest=1\[v\]$/);
  assert.equal(titleY({ kind: "image", camH: 760 }), 760);
});

test("an old config moves to longer recording around moments, keeping what the user changed", () => {
  const config = normalizeConfig({
    clip: { preRollSeconds: 25, postRollSeconds: 30, minSeconds: 10 },
    channels: [{ url: "https://twitch.tv/dmitry_lixxx", settings: { clip: { minSeconds: 10, maxSeconds: 40 } } }],
  });
  assert.equal(config.version, 3);
  assert.equal(config.clip.preRollSeconds, 45);
  assert.equal(config.clip.postRollSeconds, 30);
  assert.equal(config.clip.minSeconds, 15);
  assert.deepEqual(config.channels[0].settings?.clip, { minSeconds: 15, maxSeconds: 40 });
  // Once saved as version 2, values are left alone.
  assert.equal(normalizeConfig({ version: 2, clip: { preRollSeconds: 25 } }).clip.preRollSeconds, 25);
});

test("an old chat floor of 15 or 25 messages drops to 6 so small streams can trigger", () => {
  const config = normalizeConfig({
    version: 2,
    detector: { chat: { minMessages: 25 } },
    channels: [
      { url: "https://twitch.tv/small", settings: { detector: { chat: { minMessages: 15 } } } },
      { url: "https://twitch.tv/custom", settings: { detector: { chat: { minMessages: 40 } } } },
    ],
  });
  assert.equal(config.detector.chat.minMessages, 6);
  assert.equal(config.channels[0].settings?.detector?.chat?.minMessages, 6);
  assert.equal(config.channels[1].settings?.detector?.chat?.minMessages, 40);
});

const OLD_VALUES = {
  clip: { postRollSeconds: 10, preRollSeconds: 25, minSeconds: 10 },
  detector: { chat: { minMessages: 15 } },
};

test("saving a streamer's settings doesn't run the old-config migration on them", () => {
  assert.deepEqual(normalizeChannelSettings(OLD_VALUES), OLD_VALUES);
});

test("a current-version config keeps a streamer's values that match old defaults", () => {
  const config = normalizeConfig({ version: 3, channels: [{ url: "https://twitch.tv/a", settings: OLD_VALUES }] });
  assert.deepEqual(config.channels[0].settings, OLD_VALUES);
  assert.deepEqual(normalizeConfig(config).channels[0].settings, OLD_VALUES);
});

test("a config without a version still migrates a streamer's old values", () => {
  const config = normalizeConfig({ channels: [{ url: "https://twitch.tv/a", settings: OLD_VALUES }] });
  assert.deepEqual(config.channels[0].settings, {
    clip: { postRollSeconds: 20, preRollSeconds: 45, minSeconds: 15 },
    detector: { chat: { minMessages: 6 } },
  });
});

test("channel names come from the page, not its suffix", () => {
  const name = (url: string) => channelName({ url });
  assert.equal(name("https://www.youtube.com/@alpha/live"), "alpha");
  assert.equal(name("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(name("https://www.twitch.tv/foo/videos"), "foo");
  assert.equal(name("https://www.youtube.com/live/abc123"), "abc123");
  assert.equal(name("https://www.youtube.com/channel/UCabc/live"), "UCabc");
  assert.equal(name("https://www.twitch.tv/live"), "live");
  assert.equal(name("https://kick.com/"), "kick.com");
  assert.equal(channelName({ url: "https://twitch.tv/x", name: "own" }), "own");
});

test("a taken name gets the site, then a number", () => {
  const twitch = { url: "https://www.twitch.tv/foo" };
  const kick = { url: "https://kick.com/foo" };
  assert.equal(uniqueChannelName(["bar"], twitch), "foo");
  assert.equal(uniqueChannelName(["foo"], kick), "foo_kick");
  assert.equal(uniqueChannelName(new Set(["foo", "foo_kick"]), kick), "foo_kick2");
  assert.equal(uniqueChannelName(["foo", "foo_kick", "foo_kick2"], kick), "foo_kick3");
});

test("a channel name keeps only letters, digits and a few separators", () => {
  const name = (value: unknown) =>
    normalizeConfig({ channels: [{ url: "https://twitch.tv/a", name: value }] }).channels[0].name;
  assert.equal(name("it's, [a];b:c/d\\e"), "it_s_ _a__b_c_d_e");
  assert.equal(name("  Стример-1.x  "), "Стример-1.x");
  assert.equal(name("   "), undefined);
  assert.equal(name(".."), undefined);
  assert.equal(name(42), undefined);
});

test("channels can't share a name or a link", () => {
  const config = normalizeConfig({
    channels: [
      { url: "https://www.twitch.tv/foo" },
      { url: "https://www.twitch.tv/foo", paused: true },
      { url: "https://kick.com/foo" },
      { url: "https://www.youtube.com/@foo" },
      { url: "https://example.com/z", name: "foo" },
    ],
  });
  assert.deepEqual(
    config.channels.map((ch) => [ch.url, channelName(ch)]),
    [
      ["https://www.twitch.tv/foo", "foo"],
      ["https://kick.com/foo", "foo_kick"],
      ["https://www.youtube.com/@foo", "foo_youtube"],
      ["https://example.com/z", "foo_example"],
    ],
  );
  assert.deepEqual(normalizeConfig(config).channels, config.channels);
});

test("the same Twitch channel typed in other ways is one channel", () => {
  const config = normalizeConfig({
    channels: [
      { url: "https://twitch.tv/Foo" },
      { url: "https://twitch.tv/foo" },
      { url: "https://m.twitch.tv/foo" },
      { url: "https://www.twitch.tv/FOO/videos" },
      { url: "https://twitch.tv/foo/" },
    ],
  });
  assert.deepEqual(config.channels, [{ url: "https://twitch.tv/Foo" }]);
});

test("channels on other sites, other videos or other pages stay separate; letter case and www. do not matter", () => {
  const config = normalizeConfig({
    channels: [
      { url: "https://twitch.tv/foo" },
      { url: "https://kick.com/foo" },
      { url: "https://www.kick.com/Foo" },
      { url: "https://www.youtube.com/@alpha/live" },
      { url: "https://youtube.com/@Alpha" },
      { url: "https://www.youtube.com/watch?v=aaaaaaaaaaa" },
      { url: "https://www.youtube.com/watch?v=bbbbbbbbbbb" },
      { url: "https://example.com/a" },
      { url: "https://example.com/b" },
    ],
  });
  assert.deepEqual(
    config.channels.map((ch) => ch.url),
    [
      "https://twitch.tv/foo",
      "https://kick.com/foo",
      "https://www.youtube.com/@alpha/live",
      "https://www.youtube.com/watch?v=aaaaaaaaaaa",
      "https://www.youtube.com/watch?v=bbbbbbbbbbb",
      "https://example.com/a",
      "https://example.com/b",
    ],
  );
});

test("sameChannel compares the Twitch login or the site and page, not the exact link", () => {
  assert.equal(sameChannel("https://twitch.tv/Foo", "https://m.twitch.tv/foo"), true);
  assert.equal(sameChannel("https://twitch.tv/foo", "https://twitch.tv/bar"), false);
  assert.equal(sameChannel("https://twitch.tv/foo", "https://kick.com/foo"), false);
  assert.equal(sameChannel("https://kick.com/Foo", "https://www.kick.com/foo/"), true);
  assert.equal(sameChannel("https://youtube.com/@a/live", "https://m.youtube.com/@A"), true);
  assert.equal(sameChannel("https://youtube.com/watch?v=aaaaaaaaaaa", "https://youtube.com/watch?v=bbbbbbbbbbb"), false);
  assert.equal(sameChannel("not a link", "not a link"), true);
  assert.equal(sameChannel("not a link", "https://twitch.tv/foo"), false);
});

test("names that differ only in letter case count as taken, like on a Windows disk", () => {
  assert.equal(uniqueChannelName(["foo"], { url: "https://kick.com/Foo" }), "Foo_kick");
  assert.equal(uniqueChannelName(["Foo", "foo_KICK"], { url: "https://kick.com/FOO" }), "FOO_kick2");
  const config = normalizeConfig({
    channels: [{ url: "https://twitch.tv/a", name: "Foo" }, { url: "https://kick.com/foo" }],
  });
  assert.deepEqual(config.channels.map(channelName), ["Foo", "foo_kick"]);
});

test("a section set to null or a config that isn't an object falls back to the defaults", () => {
  const sections = ["clip", "subtitles", "detector", "publish", "select", "ai"];
  const broken = normalizeConfig(Object.fromEntries(sections.map((s) => [s, null])));
  assert.deepEqual(broken, defaults);
  assert.deepEqual(normalizeConfig({ detector: { chat: null, audio: 5 } }).detector, defaults.detector);
  assert.deepEqual(normalizeConfig({ clip: { focus: null } }).clip.focus, defaults.clip.focus);
  for (const input of [null, [], "text", 7, undefined]) assert.deepEqual(normalizeConfig(input), defaults);
});

test("a config file saved with a byte-order mark loads", () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "clipper-config-")), "clipper.config.json");
  writeFileSync(file, "\uFEFF" + JSON.stringify({ panelPort: 5555 }));
  assert.equal(loadConfig(file).panelPort, 5555);
});

test("a typo in the config file is explained in plain words with the file's path", () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), "clipper-config-")), "clipper.config.json");
  writeFileSync(file, '{\n  "workDir": "D:\\clips"\n}');
  assert.throws(
    () => loadConfig(file),
    (error: Error) => {
      assert.ok(!(error instanceof SyntaxError));
      assert.ok(error.message.startsWith("Не получилось прочитать файл настроек"));
      assert.ok(error.message.includes(file));
      assert.match(error.message, /Bad escaped character/);
      assert.ok(error.message.includes("D:\\\\clips"));
      return true;
    },
  );
  writeFileSync(file, '{ "channels": [ }');
  assert.throws(() => loadConfig(file), (error: Error) => error.message.includes(file) && !error.message.includes("Частая причина"));
});

test("saving replaces the file whole and leaves no temporary file next to it", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "clipper-config-"));
  const file = path.join(dir, "clipper.config.json");
  saveConfig(normalizeConfig({ panelPort: 5555 }), file);
  saveConfig(normalizeConfig({ panelPort: 6666 }), file);
  assert.deepEqual(readdirSync(dir), ["clipper.config.json"]);
  assert.equal(loadConfig(file).panelPort, 6666);
  assert.ok(readFileSync(file, "utf8").endsWith("}\n"));
});

test("the clip list is saved the same way and survives reopening", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "clipper-config-"));
  writeFileSync(path.join(dir, "a.mp4"), "x");
  const clip = { id: "a", file: "a.mp4", channel: "foo", url: "https://twitch.tv/foo", at: "", reason: "", title: null, durationSeconds: 20, layout: "blur" } satisfies ClipRecord;
  const store = new ClipStore(dir);
  store.add(clip);
  store.update("a", { score: 8 });
  assert.deepEqual(readdirSync(dir).sort(), ["a.mp4", "clips.json"]);
  assert.equal(new ClipStore(dir).get("a")?.score, 8);
});

test("if Windows refuses to replace the file, the save is written in place instead of lost", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "clipper-config-"));
  const file = path.join(dir, "clips.json");
  writeFileSync(file, "old");
  const rename = mock.method(fs, "renameSync", () => {
    throw Object.assign(new Error("operation not permitted"), { code: "EPERM" });
  });
  syncBuiltinESMExports();
  try {
    writeFileAtomic(file, "new");
    assert.equal(rename.mock.callCount(), 1);
    assert.equal(readFileSync(file, "utf8"), "new");
    assert.deepEqual(readdirSync(dir), ["clips.json"]);
    rename.mock.mockImplementation(() => {
      throw Object.assign(new Error("no such device"), { code: "ENODEV" });
    });
    assert.throws(() => writeFileAtomic(file, "other"), { code: "ENODEV" });
    assert.equal(readFileSync(file, "utf8"), "new");
    assert.deepEqual(readdirSync(dir), ["clips.json"]);
  } finally {
    rename.mock.restore();
    syncBuiltinESMExports();
  }
});

test("an empty number box means 'not set', not zero", () => {
  const config = normalizeConfig({ select: { publishScore: "", minScore: null }, clip: { preRollSeconds: "  ", postRollSeconds: false } });
  assert.equal(config.select.publishScore, defaults.select.publishScore);
  assert.equal(config.select.minScore, defaults.select.minScore);
  assert.equal(config.clip.preRollSeconds, defaults.clip.preRollSeconds);
  assert.equal(config.clip.postRollSeconds, defaults.clip.postRollSeconds);
  // A real zero and numbers typed as text still count.
  assert.equal(normalizeConfig({ select: { publishScore: 0 } }).select.publishScore, 0);
  assert.equal(normalizeConfig({ select: { publishScore: "8.5" } }).select.publishScore, 8.5);
});

test("an AI address without a scheme gets http://, a broken one falls back", () => {
  const url = (value: unknown) => normalizeConfig({ ai: { url: value } }).ai.url;
  assert.equal(url("localhost:1234/v1"), "http://localhost:1234/v1");
  assert.equal(url(" 192.168.0.5:1234/v1/ "), "http://192.168.0.5:1234/v1");
  assert.equal(url("https://llm.local/v1"), "https://llm.local/v1");
  assert.equal(url("ftp://host/v1"), defaults.ai.url);
  assert.equal(url("not a url"), defaults.ai.url);
  assert.equal(url(""), defaults.ai.url);
});

test("a streamer's own min and max clip length never end up reversed", () => {
  const config = normalizeConfig({
    clip: { minSeconds: 30 },
    channels: [
      { url: "https://twitch.tv/short", settings: { clip: { maxSeconds: 12 } } },
      { url: "https://twitch.tv/long", settings: { clip: { minSeconds: 50 } } },
    ],
  });
  const short = channelConfig(config, config.channels[0]).clip;
  assert.deepEqual([short.minSeconds, short.maxSeconds], [12, 12]);
  const long = channelConfig(config, config.channels[1]).clip;
  assert.deepEqual([long.minSeconds, long.maxSeconds], [50, 60]);
  assert.equal(config.clip.minSeconds, 30);
});

test("the recording buffer covers the longest clip any channel can make, plus a minute", () => {
  const buffer = (input: object) => normalizeConfig(input).bufferMinutes;
  assert.equal(buffer({}), 10);
  assert.equal(buffer({ bufferMinutes: 2 }), 3);
  assert.equal(buffer({ bufferMinutes: 2, clip: { preRollSeconds: 120, postRollSeconds: 60 } }), 4);
  assert.equal(buffer({ bufferMinutes: 2, clip: { maxSeconds: 180 } }), 4);
  assert.equal(buffer({ bufferMinutes: 2, clip: { preRollSeconds: 10, postRollSeconds: 0, maxSeconds: 10 } }), 2);
  assert.equal(
    buffer({
      bufferMinutes: 2,
      channels: [{ url: "https://kick.com/a", settings: { clip: { preRollSeconds: 120, postRollSeconds: 40 } } }],
    }),
    4,
  );
  assert.equal(buffer({ bufferMinutes: 60, clip: { maxSeconds: 180 } }), 60);
});

test("with viewer clips on for a Twitch channel the recording reaches back past Twitch's ten-minute list refresh", () => {
  const buffer = (input: object) => normalizeConfig(input).bufferMinutes;
  assert.equal(buffer({ channels: [{ url: "https://twitch.tv/a" }] }), 13);
  assert.equal(buffer({ bufferMinutes: 20, channels: [{ url: "https://twitch.tv/a" }] }), 20);
  assert.equal(buffer({ channels: [{ url: "https://kick.com/a" }] }), 10);
  assert.equal(buffer({ channels: [{ url: "https://twitch.tv/a" }], detector: { viewerClips: { enabled: false } } }), 10);
  assert.equal(
    buffer({
      channels: [{ url: "https://twitch.tv/a" }, { url: "https://twitch.tv/b", settings: { detector: { viewerClips: { enabled: true } } } }],
      detector: { viewerClips: { enabled: false } },
    }),
    13,
  );
});

test("disk limits have defaults and stay within what makes sense", () => {
  assert.deepEqual(normalizeConfig({}).storage, { archiveGb: 50, sourceDays: 7 });
  assert.deepEqual(normalizeConfig({ storage: { archiveGb: 0, sourceDays: -3 } }).storage, { archiveGb: 1, sourceDays: 0 });
  assert.deepEqual(normalizeConfig({ storage: null }).storage, { archiveGb: 50, sourceDays: 7 });
});

test("viewer clips are looked up unless turned off, for everyone or for one streamer", () => {
  assert.equal(normalizeConfig({}).detector.viewerClips.enabled, true);
  assert.equal(normalizeConfig({ detector: { viewerClips: null } }).detector.viewerClips.enabled, true);
  const config = normalizeConfig({
    channels: [{ url: "https://twitch.tv/a", settings: { detector: { viewerClips: { enabled: false } } } }, { url: "https://twitch.tv/b" }],
  });
  assert.equal(channelConfig(config, config.channels[0]).detector.viewerClips.enabled, false);
  assert.equal(channelConfig(config, config.channels[1]).detector.viewerClips.enabled, true);
});

test("the example config, once normalised, matches the code defaults", () => {
  const example = JSON.parse(readFileSync(path.join(root, "clipper.config.example.json"), "utf8"));
  const strip = (config: ReturnType<typeof normalizeConfig>) =>
    JSON.parse(JSON.stringify(config, (key, value) => (key === "channels" || key === "keywords" ? undefined : value)));
  assert.equal(example.version, defaults.version);
  // Without its channel: a Twitch one makes the recording longer than the default.
  assert.deepEqual(strip(normalizeConfig({ ...example, channels: [] })), strip(defaults));
});
