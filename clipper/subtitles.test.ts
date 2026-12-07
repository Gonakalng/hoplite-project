import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { Caption } from "@remotion/captions";
import { captionPages, captionsToAss, cleanSpeech, fontsDir, modelFiles, momentTitle, reinstallKeepingModels, splitTitle } from "./subtitles.ts";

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
  assert.equal(momentTitle(captions, 24000), "НУ ВОТ НАПРИМЕР АЛЬТУШКА СТОИТ...");
});

test("no title without speech near the moment", () => {
  assert.equal(momentTitle(speech(0, "Привет всем, как дела?"), 25000), null);
  assert.equal(momentTitle([], 25000), null);
});

test("caption pages follow phrases, not time buckets", () => {
  const captions = [
    ...speech(0, "Значок такой крутого випера, я хочу сделать за, кто знает."),
    ...speech(5000, "Ну ладно."),
  ];
  const pages = captionPages(captions).map((p) => p.text);
  assert.deepEqual(pages, ["Значок такой крутого випера,", "я хочу сделать за,", "кто знает.", "Ну ладно."]);
  for (const p of pages) assert.ok(p.length <= 30);
});

test("a page stays until the next one, but not over a long pause", () => {
  const pages = captionPages([...speech(0, "Раз два."), ...speech(1000, "Три."), ...speech(9000, "Четыре.")]);
  assert.equal(pages[0].endMs, 1000);
  assert.ok(pages[1].endMs < 2500);
});

test("ASS has the title for the whole clip and boxed captions", () => {
  const ass = captionsToAss(speech(1000, "Привет всем, как дела?"), {
    font: "Russo One",
    fontSize: 56,
    height: 1920,
    durationMs: 35000,
    title: "НАЗВАНИЕ {МОМЕНТА}",
    titleStyle: "yellow",
    titleY: 800,
  });
  // Springs in, then sits at its place for the whole clip.
  assert.match(ass, /Dialogue: 1,0:00:00\.00,0:00:35\.00,Title,,0,0,0,,\{\\an5\\pos\(540,800\)\\fscx70[^}]*\}НАЗВАНИЕ МОМЕНТА/);
  assert.match(ass, /Style: Caption,Russo One,56,.*,1,6,3,2,80,80,/);
  // The page pops in in capitals with its first word in the title colour (yellow here), then the highlight moves on.
  assert.match(ass, /Caption,,0,0,0,,\{\\fscx88[^}]*\}\{\\c&H0000E5FF&[^}]*\}ПРИВЕТ\{\\r\} ВСЕМ,/);
  assert.match(ass, /Caption,,0,0,0,,ПРИВЕТ \{\\c&H0000E5FF&[^}]*\}ВСЕМ,\{\\r\}/);
  const plain = captionsToAss(speech(1000, "Привет всем"), { font: "Russo One", fontSize: 56, height: 1920, durationMs: 5000, title: null, highlight: false, titleY: 800 });
  assert.match(plain, /Caption,,0,0,0,,\{\\fscx88[^}]*\}Привет всем\n/);
  const still = captionsToAss([], { font: "Russo One", fontSize: 56, height: 1920, durationMs: 35000, title: "СТОИТ", titleAnimation: false, titleStyle: "yellow", titleY: 800 });
  assert.match(still, /Title,,0,0,0,,\{\\an5\\pos\(540,800\)\}СТОИТ/);
});

test("the duo title is two lines under the seam: green, then white", () => {
  const ass = captionsToAss([], {
    font: "Russo One",
    fontSize: 78,
    height: 1920,
    durationMs: 20000,
    title: "ОСЛЕПИЛ 19 ПРОТИВНИКОВ ЗА РАУНД",
    titleStyle: "duo",
    titleBelow: true,
    titleY: 700,
  });
  assert.match(ass, /Style: TitleDuo,Rubik Black,94,.*,0,1,0,0,/);
  assert.match(ass, /TitleDuo,,0,0,0,,\{\\an8\\pos\(540,726\)\\fs94\\c&H0014FF39&[^}]*\}ОСЛЕПИЛ 19 ПРОТИВНИКОВ\n/);
  assert.match(ass, /TitleDuo,,0,0,0,,\{\\an8\\pos\(540,818\)\\fs94\\c&H00FFFFFF&[^}]*\}ЗА РАУНД\n/);
  assert.deepEqual(splitTitle("ХУЙНЯ, НЕ ОТСЫЛКА, БЛЯТЬ"), ["ХУЙНЯ, НЕ ОТСЫЛКА,", "БЛЯТЬ"]);
  assert.deepEqual(splitTitle("КЛАТЧ ГОДА"), ["КЛАТЧ ГОДА", ""]);
});

test("by default the title is two labels under the seam: black on green, then white on black", () => {
  const ass = captionsToAss([], {
    font: "Russo One",
    fontSize: 78,
    height: 1920,
    durationMs: 20000,
    title: "ОСЛЕПИЛ 19 ПРОТИВНИКОВ ЗА РАУНД",
    titleBelow: true,
    titleY: 700,
    watermark: "buster",
  });
  // Boxed (BorderStyle 3): the green box is the outline colour of the first line.
  assert.match(ass, /Style: TitlePlateA,Rubik Black,82,&H00101010,&H00101010,&H0014FF39,.*,3,20,0,8,/);
  assert.match(ass, /TitlePlateA,,0,0,0,,\{\\an8\\pos\(540,\d+\)\\fs\d+\\frz2[^}]*\}ОСЛЕПИЛ 19 ПРОТИВНИКОВ\n/);
  assert.match(ass, /TitlePlateB,,0,0,0,,\{\\an8\\pos\(540,\d+\)\\fs\d+\\frz2[^}]*\}ЗА РАУНД\n/);
  // Both labels hang below the seam, the second one under the first.
  const ys = [...ass.matchAll(/TitlePlate[AB],,0,0,0,,\{\\an8\\pos\(540,(\d+)\)/g)].map((m) => Number(m[1]));
  assert.ok(ys[0] > 700 && ys[1] > ys[0] + 60, `positions ${ys}`);
  assert.match(ass, /Mark,,0,0,0,,\{[^}]*\}@buster\n/);
  assert.doesNotMatch(captionsToAss([], { font: "Russo One", fontSize: 78, height: 1920, durationMs: 1000, title: null, titleY: 700 }), /Mark,,/);
});
