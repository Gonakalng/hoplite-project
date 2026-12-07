import assert from "node:assert/strict";
import { test } from "node:test";
import { tiktokChunks } from "./tiktok.ts";

const MB = 1024 * 1024;

for (const mb of [3, 5, 7, 9.9, 10, 15, 25, 130]) {
  test(`chunks of a ${mb} MB video follow TikTok's rules`, () => {
    const size = Math.round(mb * MB);
    const { chunk, count } = tiktokChunks(size);
    assert.ok(chunk <= size, "chunk_size is larger than the video");
    assert.equal(count, Math.floor(size / chunk));
    assert.ok(count >= 1);
    if (size >= 5 * MB) assert.ok(chunk >= 5 * MB && chunk <= 64 * MB);
    else assert.equal(chunk, size);
    // Every chunk but the last is `chunk` long; the last takes the rest.
    const last = size - chunk * (count - 1);
    assert.ok(last >= chunk && last < 2 * chunk, `last chunk ${last}`);
    assert.ok(last <= 128 * MB);
  });
}
