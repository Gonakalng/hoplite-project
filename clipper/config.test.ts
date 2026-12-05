import assert from "node:assert/strict";
import { test } from "node:test";
import { channelConfig, normalizeChannelSettings, normalizeConfig } from "./config.ts";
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
