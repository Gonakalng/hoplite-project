import assert from "node:assert/strict";
import { test } from "node:test";
import type { Caption } from "@remotion/captions";
import { captionsToAss, momentTitle } from "./subtitles.ts";

// Words spaced 300 ms apart, as Whisper returns them: leading space, punctuation attached.
function speech(startMs: number, text: string): Caption[] {
  return text.split(" ").map((word, i) => ({
    text: ` ${word}`,
    startMs: startMs + i * 300,
    endMs: startMs + i * 300 + 250,
    timestampMs: null,
    confidence: 1,
  }));
}

test("names the moment after the line said right before it", () => {
  const captions = [
    ...speech(1000, "Так, сейчас посмотрим."),
    ...speech(20000, "А я смогу замутить с кем-то?"),
    ...speech(30000, "Ну ладно."),
  ];
  assert.equal(momentTitle(captions, 25000), "А Я СМОГУ ЗАМУТИТЬ С КЕМ-ТО?");
});

test("long lines are cut with an ellipsis", () => {
  const captions = speech(20000, "ну вот например альтушка стоит на светофоре и смотрит на меня");
  assert.equal(momentTitle(captions, 24000), "НУ ВОТ НАПРИМЕР АЛЬТУШКА СТОИТ НА СВЕТОФОРЕ...");
});

test("no title without speech near the moment", () => {
  assert.equal(momentTitle(speech(0, "Привет всем, как дела?"), 25000), null);
  assert.equal(momentTitle([], 25000), null);
});

test("ASS has the title for the whole clip and boxed captions", () => {
  const ass = captionsToAss(speech(1000, "Привет всем, как дела?"), {
    font: "Russo One",
    fontSize: 56,
    height: 1920,
    durationMs: 35000,
    title: "НАЗВАНИЕ {МОМЕНТА}",
    titleY: 800,
  });
  assert.match(ass, /Dialogue: 1,0:00:00\.00,0:00:35\.00,Title,,0,0,0,,\{\\an5\\pos\(540,800\)\}НАЗВАНИЕ МОМЕНТА/);
  assert.match(ass, /Style: Caption,Russo One,56,.*,3,14,0,1,/);
  assert.match(ass, /Caption,,0,0,0,,Привет/);
});
