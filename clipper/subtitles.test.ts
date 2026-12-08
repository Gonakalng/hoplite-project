import assert from "node:assert/strict";
import childProcess, { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import type { Caption } from "@remotion/captions";
import { downloadWhisperModel, transcribe } from "@remotion/install-whisper-cpp";
import {
  captionPages,
  captionsToAss,
  cleanSpeech,
  downloadModel,
  fontsDir,
  modelFiles,
  momentTitle,
  oneAtATime,
  reinstallKeepingModels,
  splitTitle,
  whisperDeadlineMs,
  withDeadline,
} from "./subtitles.ts";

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

// Whisper items as Remotion returns them with one word each.
function items(text: string, startMs = 0, step = 400) {
  return text.split(" ").map((word, i) => ({
    text: ` ${word}`,
    offsets: { from: startMs + i * step, to: startMs + i * step + 350 },
  }));
}
const said = (list: { text: string }[]) => list.map((w) => w.text).join("").trim();

test("speech clean-up works on phrases: invented lines go, real sentences with the same words stay", () => {
  const junk = [
    "Продолжение следует...",
    "Спасибо за просмотр!",
    "Спасибо за внимание",
    "Субтитры сделал DimaTorzok",
    "Субтитры создавал DimaTorzok",
    "Субтитры делал DimaTorzok",
    "Редактор субтитров А.Семкин",
    "Редактор субтитров А.Семкин Корректор А.Егорова",
    "Редактор субтитров А. Семкин Корректор А. Егорова",
    "Корректор А.Егорова",
    "Спасибо за субтитры Алексею Дубровскому!",
    "Подписывайтесь на канал!",
    "Подписывайтесь на наш канал",
  ];
  for (const line of junk) assert.deepEqual(cleanSpeech(items(line)).words, [], line);
  for (const line of ["мой редактор видео опять сломался", "подписывайтесь если понравилось, ребята, сейчас будет жарко", "он корректор нашего субтитра"]) {
    assert.equal(said(cleanSpeech(items(line)).words), line);
  }
  // Around real speech, after a pause or a full stop, the invented line is cut alone.
  const mixed = [...items("Ну всё, поехали."), ...items("Продолжение следует...", 5000), ...items("а вот и я", 9000)];
  assert.equal(said(cleanSpeech(mixed).words), "Ну всё, поехали. а вот и я");
});

test("a sound mark spread over several words is one sound and never a caption", () => {
  const shot = cleanSpeech(items("Ну давай *Звук выстрела* и всё", 1000));
  assert.equal(said(shot.words), "Ну давай и всё");
  assert.deepEqual(shot.sounds, [{ startMs: 1800, endMs: 2550, text: "*Звук выстрела*" }]);
  const laugh = cleanSpeech(items("(громкий смех) да ладно, [музыка] [BLANK_AUDIO]", 0));
  assert.equal(said(laugh.words), "да ладно,");
  assert.deepEqual(laugh.sounds.map((s) => [s.text, s.startMs, s.endMs]), [["(громкий смех)", 0, 750], ["[музыка]", 1600, 1950]]);
  // A mark that never closes stays a single word, the speech after it is kept.
  const open = cleanSpeech(items("(смех и потом он говорит что-то важное"));
  assert.equal(open.sounds.length, 1);
  assert.equal(said(open.words), "и потом он говорит что-то важное");
});

test("repairing speech recognition keeps the downloaded models", async () => {
  assert.deepEqual(modelFiles(["main", "ggml-small.bin", "Makefile", "ggml-tiny.en.bin", "ggml-small.bin.part"]), ["ggml-small.bin", "ggml-tiny.en.bin"]);
  const base = mkdtempSync(path.join(os.tmpdir(), "whisper-"));
  try {
    const dir = path.join(base, "whisper.cpp");
    mkdirSync(path.join(dir, "bench"), { recursive: true });
    writeFileSync(path.join(dir, "ggml-small.bin"), "model");
    writeFileSync(path.join(dir, "main.o"), "junk");
    await reinstallKeepingModels(dir, async () => {
      assert.ok(!existsSync(dir), "the folder is empty for the installer");
      mkdirSync(dir);
      writeFileSync(path.join(dir, "main"), "program");
    });
    assert.deepEqual(readdirSync(dir).sort(), ["ggml-small.bin", "main"]);
    // A failed install still gives the models back.
    await assert.rejects(
      reinstallKeepingModels(dir, async () => {
        throw new Error("нет сети");
      }),
      /нет сети/,
    );
    assert.deepEqual(readdirSync(dir), ["ggml-small.bin"]);
    assert.deepEqual(readdirSync(base), ["whisper.cpp"]);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("a model cut short by a closed window is deleted and downloaded again, once", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "whisper-"));
  const file = path.join(dir, "ggml-tiny.bin");
  const logs: string[] = [];
  try {
    writeFileSync(file, "cut short");
    let calls = 0;
    // The first call is the real Remotion check, so its message is what the fix matches.
    const done = await downloadModel("tiny", {
      folder: dir,
      log: (m) => logs.push(m),
      download: (o) => (calls++ === 0 ? downloadWhisperModel(o) : Promise.resolve({ alreadyExisted: false })),
    });
    assert.deepEqual(done, { alreadyExisted: false });
    assert.equal(calls, 2);
    assert.ok(!existsSync(file), "the short file is gone");
    assert.equal(logs.length, 1);

    // Still failing the same way after the retry: reported, not repeated forever.
    calls = 0;
    const fails = (message: string) => async () => {
      calls++;
      throw new Error(message);
    };
    const size = `Model tiny already exists at ${file}, but the size is 9 bytes (expected 77691713 bytes). Delete ${file} and try again.`;
    await assert.rejects(downloadModel("tiny", { folder: dir, log: () => {}, download: fails(size) }), /already exists/);
    assert.equal(calls, 2);

    // Other failures, and a model that is whole, are left alone.
    writeFileSync(file, "whole");
    calls = 0;
    await assert.rejects(downloadModel("tiny", { folder: dir, download: fails("нет сети") }), /нет сети/);
    const whole = async () => {
      calls++;
      return { alreadyExisted: true };
    };
    assert.deepEqual(await downloadModel("tiny", { folder: dir, download: whole }), { alreadyExisted: true });
    assert.equal(calls, 2);
    assert.ok(existsSync(file));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the speech recognition deadline grows with the audio", () => {
  assert.equal(whisperDeadlineMs(1), 3 * 60_000);
  assert.equal(whisperDeadlineMs(90), 12 * 60_000);
});

test("transcriptions run one at a time and a failed one doesn't stop the line", async () => {
  const turn = oneAtATime();
  const order: string[] = [];
  const job = (name: string, ms: number, fail = false) =>
    turn(async () => {
      order.push(`start ${name}`);
      await new Promise((r) => setTimeout(r, ms));
      order.push(`end ${name}`);
      if (fail) throw new Error(name);
      return name;
    });
  const results = await Promise.allSettled([job("a", 40, true), job("b", 10), job("c", 0)]);
  assert.deepEqual(
    results.map((r) => r.status),
    ["rejected", "fulfilled", "fulfilled"],
  );
  assert.deepEqual(order, ["start a", "end a", "start b", "end b", "start c", "end c"]);
});

test("a whisper that hangs is stopped at the deadline: no crash, no leftover process", { skip: process.platform === "win32" && "needs a shell script" }, async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "whisper-"));
  try {
    writeFileSync(path.join(dir, "main"), `#!/bin/sh\necho $$ > "${dir}/pid"\nexec sleep 60\n`, { mode: 0o755 });
    writeFileSync(path.join(dir, "ggml-small.bin"), "model");
    const wav = path.join(dir, "a.wav");
    writeFileSync(wav, Buffer.alloc(44));
    const spawn = childProcess.spawn;
    const started = Date.now();
    await assert.rejects(
      withDeadline(path.join(dir, "main"), 600, () =>
        transcribe({ inputPath: wav, whisperPath: dir, whisperCppVersion: "1.5.5", model: "small", modelFolder: dir, tokenLevelTimestamps: true, printOutput: false }),
      ),
      /не закончилось за \d+ мин и было остановлено/,
    );
    assert.ok(Date.now() - started < 10_000);
    assert.equal(childProcess.spawn, spawn, "spawn is put back");
    const pid = Number(readFileSync(path.join(dir, "pid"), "utf8"));
    let alive = true;
    for (let i = 0; i < 50 && alive; i++) {
      try {
        process.kill(pid, 0);
        await new Promise((r) => setTimeout(r, 100));
      } catch {
        alive = false;
      }
    }
    assert.ok(!alive, `whisper process ${pid} is still running`);
    // The same wrapper hands back a normal result and an ordinary failure untouched.
    assert.equal(await withDeadline(path.join(dir, "main"), 5000, async () => "done"), "done");
    await assert.rejects(withDeadline(path.join(dir, "main"), 5000, async () => Promise.reject(new Error("обычная ошибка"))), /обычная ошибка/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const rows = (ass: string, style: string) => [...ass.matchAll(new RegExp(`${style},,0,0,0,,(.*)\\n`, "g"))].map((m) => m[1]);
const wide = (n: number, word: string) => Array(n).fill(word).join(" ");

test("a long yellow title is broken into at most three lines, a long plain caption into two", () => {
  const base = { font: "Russo One", fontSize: 78, height: 1920, durationMs: 5000, titleY: 960 };
  const title = captionsToAss([], { ...base, title: wide(9, "ЩЖШМ"), titleStyle: "yellow" });
  const breaks = rows(title, "Title")[0].split("\\N").length;
  assert.ok(breaks >= 2 && breaks <= 3, rows(title, "Title")[0]);
  // The default one-line title stays as it was.
  assert.match(rows(captionsToAss([], { ...base, title: "КЛАТЧ ГОДА", titleStyle: "yellow", titleAnimation: false }), "Title")[0], /^\{\\an5\\pos\(540,960\)\}КЛАТЧ ГОДА$/);
  const page = captionsToAss(speech(500, wide(5, "ЩЖШМЩ")), { ...base, title: null, highlight: false });
  assert.match(rows(page, "Caption")[0], /\\N|\\fs\d+/);
  const calm = captionsToAss(speech(500, "он прыгнул прямо"), { ...base, title: null, highlight: false });
  assert.doesNotMatch(rows(calm, "Caption")[0], /\\N|\\fs\d/);
});

test("a typed backslash can't become a line break", () => {
  const ass = captionsToAss([], { font: "Russo One", fontSize: 78, height: 1920, durationMs: 5000, title: "ДА\\NНЕТ", titleStyle: "yellow", titleAnimation: false, titleY: 960 });
  assert.equal(rows(ass, "Title")[0], "{\\an5\\pos(540,960)}ДА\\\u200bNНЕТ");
});

// Burns the ASS onto grey 1080x1920 and measures how close text gets to the sides.
const hasFfmpeg = process.platform !== "win32" && spawnSync("ffmpeg", ["-version"]).status === 0;
function sideMargins(ass: string, atSec: number) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "ass-"));
  try {
    const file = path.join(dir, "t.ass");
    writeFileSync(file, ass);
    const result = spawnSync(
      "ffmpeg",
      ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=0x808080:s=1080x1920:r=100:d=3", "-vf", `ass=${file}:fontsdir=${fontsDir}`, "-ss", String(atSec), "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
      { maxBuffer: 1 << 26 },
    );
    assert.equal(result.status, 0, String(result.stderr));
    let left = 1080;
    let right = 1080;
    for (let y = 0; y < 1920; y++) {
      for (let x = 0; x < 1080; x++) {
        if (Math.abs(result.stdout[y * 1080 + x] - 128) > 20) {
          left = Math.min(left, x);
          right = Math.min(right, 1079 - x);
        }
      }
    }
    return { left, right };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("rendered: the widest letters stay inside the frame, in the yellow title and in plain captions", { skip: !hasFfmpeg && "no ffmpeg" }, () => {
  const base = { font: "Russo One", fontSize: 78, height: 1920, durationMs: 3000, titleY: 960 };
  for (const title of [wide(9, "ЩЖШМ"), "ЩЖШМЩЖШМЩЖШМЩЖШМЩЖШМЩЖШМЩЖШМЩЖШМЩЖШМЩЖШМЩЖШ"]) {
    for (const at of [0.16, 1]) {
      const m = sideMargins(captionsToAss([], { ...base, title, titleStyle: "yellow" }), at);
      assert.ok(m.left >= 20 && m.left < 1080 && m.right >= 20 && m.right < 1080, `${title.length} letters at ${at}: ${JSON.stringify(m)}`);
    }
  }
  for (const text of [wide(5, "ЩЖШМЩ"), wide(5, "щжшмщ"), wide(4, "ШМЖЩШМ")]) {
    const m = sideMargins(captionsToAss(speech(500, text), { ...base, title: null, highlight: false }), 0.6);
    assert.ok(m.left >= 20 && m.left < 1080 && m.right >= 20 && m.right < 1080, `${text}: ${JSON.stringify(m)}`);
  }
});
