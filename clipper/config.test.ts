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
