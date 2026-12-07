import assert from "node:assert/strict";
import { test } from "node:test";
import { parseViewerClips, ViewerClips } from "./viewers.ts";

const MIN = 60_000;
const NOW = 100 * MIN;
const clip = (id: string, at: number, title = "") => ({ id, title, at });

test("the clip list is read line by line, skipping what isn't a clip", () => {
  const output = [
    '{"id": "11", "title": "  ору   с этого\\n момента ", "timestamp": 1796625913}',
    "WARNING: something yt-dlp printed",
    '{"id": "12", "title": null, "timestamp": 1796625950}',
    '{"id": "13", "title": "no time"}',
    '{"id": 14, "title": "id is not text", "timestamp": 1796625913}',
    "null",
    "",
  ].join("\n");
  assert.deepEqual(parseViewerClips(output), [
    { id: "11", title: "ору с этого момента", at: 1796625913000 },
    { id: "12", title: "", at: 1796625950000 },
  ]);
});

test("a viewer's long title is cut short", () => {
  const [parsed] = parseViewerClips(JSON.stringify({ id: "1", title: "я".repeat(300), timestamp: 1 }));
  assert.equal(parsed.title.length, 60);
});

test("each viewer clip is reported once, as a moment a little before the button was pressed", () => {
  const viewers = new ViewerClips();
  const list = [clip("a", NOW - 2 * MIN, "первый")];
  assert.deepEqual(viewers.add(list, NOW), [{ at: NOW - 2 * MIN - 12_000, title: "первый" }]);
  // The whole list comes again every time; only the new clip is news.
  list.push(clip("b", NOW - MIN, "второй"));
  assert.deepEqual(viewers.add(list, NOW), [{ at: NOW - MIN - 12_000, title: "второй" }]);
  assert.deepEqual(viewers.add(list, NOW), []);
});

test("viewers pressing the button seconds apart clipped one moment", () => {
  const viewers = new ViewerClips();
  const moments = viewers.add(
    [clip("c", NOW - 3 * MIN + 25_000, "третий"), clip("a", NOW - 3 * MIN, "первый"), clip("b", NOW - 3 * MIN + 8000), clip("d", NOW - MIN, "другой")],
    NOW,
  );
  assert.deepEqual(
    moments.map((m) => m.title),
    ["первый", "другой"],
  );
  // All of them still count as votes for a clip of that stretch.
  assert.equal(viewers.count(NOW - 4 * MIN, NOW - 2 * MIN), 3);
  assert.equal(viewers.count(NOW - 2 * MIN, NOW), 1);
});

test("clips older than the recording can reach are ignored, however often they are listed", () => {
  const viewers = new ViewerClips();
  const old = clip("old", NOW - 70 * MIN);
  assert.deepEqual(viewers.add([old], NOW), []);
  const recent = clip("recent", NOW - 60 * MIN);
  assert.equal(viewers.add([old, recent], NOW).length, 1);
  // Ten minutes on it has aged out, and listing it again doesn't bring it back.
  assert.deepEqual(viewers.add([old, recent], NOW + 10 * MIN), []);
  assert.equal(viewers.count(0, NOW), 0);
});
