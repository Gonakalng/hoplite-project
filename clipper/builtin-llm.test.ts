import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, afterEach, test } from "node:test";
import { builtinRunning, completeModels, download, ensureBuiltin, ensureModel, findModel, settings, stopBuiltin, withBuiltin } from "./builtin-llm.ts";

const real = { ...settings };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const dirs: string[] = [];

// A stand-in for llama-server: what it does depends on the model's file name.
const fakeServer = `#!${process.execPath}
const path = require("node:path");
const args = process.argv.slice(2);
const model = path.basename(args[args.indexOf("-m") + 1]);
const port = Number(args[args.indexOf("--port") + 1]);
if (model.startsWith("exit")) {
  console.error("error: failed to load model");
  process.exit(1);
}
if (model.startsWith("kill")) process.kill(process.pid, "SIGKILL");
setTimeout(() => require("node:http").createServer((req, res) => res.end("ok")).listen(port, "127.0.0.1"), model.startsWith("slow") ? 1500 : 0);
`;

async function freePort() {
  const server = createServer();
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as { port: number };
  await new Promise((r) => server.close(r));
  return port;
}

// Points the engine at a fake program and a folder with one model file.
async function setup(model: string, mode = 0o755) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "llama-"));
  dirs.push(dir);
  const exe = path.join(dir, "llama-server");
  writeFileSync(exe, fakeServer, { mode });
  const models = path.join(dir, "models");
  mkdirSync(models);
  writeFileSync(path.join(models, model), "x");
  Object.assign(settings, { exe, home: dir, modelsDir: models, modelFolders: () => [models], port: await freePort(), idleMs: 400, startTimeoutMs: 20_000 });
  return { dir, models };
}

afterEach(() => {
  stopBuiltin();
  Object.assign(settings, real);
});
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
});

test("a program that can't start is a readable error, not a crash", async () => {
  await setup("ok.gguf", 0o644);
  await assert.rejects(ensureBuiltin("x", () => {}), /не запускается .*EACCES.*антивирус/);
  assert.equal(builtinRunning(), false);
  // The clipper is still here to ask again.
  await sleep(50);
});

test("a program killed by a signal fails at once, not after five minutes", async () => {
  await setup("kill.gguf");
  const started = Date.now();
  await assert.rejects(ensureBuiltin("x", () => {}), /завершился при запуске \(сигнал SIGKILL\)/);
  assert.ok(Date.now() - started < 3000, `${Date.now() - started} ms`);
  assert.equal(builtinRunning(), false);
});

test("a program that exits says why", async () => {
  await setup("exit.gguf");
  await assert.rejects(ensureBuiltin("x", () => {}), /код 1.*failed to load model/);
});

test("the idle countdown starts when the server is ready and when a request ends, never during either", async () => {
  await setup("slow.gguf");
  // Start-up (1.5 s) and the request (1 s) are each longer than the 0.4 s idle time.
  let during = false;
  const answer = await withBuiltin("x", () => {}, async (model) => {
    await sleep(1000);
    during = builtinRunning();
    return model;
  });
  assert.equal(answer, "slow.gguf");
  assert.ok(during, "stopped in the middle of a request");
  assert.equal(builtinRunning(), true, "stopped right after the request");
  await sleep(900);
  assert.equal(builtinRunning(), false, "never stopped when idle");
  // The next request starts it again and the countdown starts again.
  await withBuiltin("x", () => {}, async () => {});
  assert.equal(builtinRunning(), true);
  await sleep(900);
  assert.equal(builtinRunning(), false);
});

test("a start-up longer than the idle time is not cut short, and the countdown still begins after it", async () => {
  await setup("slow.gguf");
  assert.equal(await ensureBuiltin("x", () => {}), "slow.gguf");
  assert.equal(builtinRunning(), true);
  await sleep(900);
  assert.equal(builtinRunning(), false);
});

test("a split model counts only when every part is there, and only by its first part", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "models-"));
  dirs.push(dir);
  const part = (n: number) => path.join(dir, `qwen2.5-7b-instruct-q4_k_m-0000${n}-of-00002.gguf`);
  const single = path.join(dir, "tiny.gguf");
  assert.deepEqual(completeModels([part(1)]), []);
  assert.deepEqual(completeModels([part(2)]), []);
  assert.deepEqual(completeModels([part(1), part(2), single]), [part(1), single]);
  writeFileSync(part(1), "1");
  settings.modelFolders = () => [dir];
  try {
    assert.equal(findModel("Qwen2.5 7B Instruct"), null);
    writeFileSync(part(2), "2");
    assert.equal(findModel("Qwen2.5 7B Instruct"), part(1));
    rmSync(part(1));
    assert.equal(findModel("Qwen2.5 7B Instruct"), null, "the second part alone is not a model");
  } finally {
    Object.assign(settings, real);
  }
});

test("a download appears under its name only when it arrived whole", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "download-"));
  dirs.push(dir);
  const server = createServer((req, res) => {
    if (req.url === "/cut") {
      res.writeHead(200, { "content-length": "1000" });
      res.write("abc");
      setTimeout(() => res.destroy(), 30);
    } else res.end("whole");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  try {
    await assert.rejects(download(`${base}/cut`, path.join(dir, "a.gguf")));
    assert.deepEqual(readdirSync(dir), []);
    await download(`${base}/ok`, path.join(dir, "b.gguf"));
    assert.deepEqual(readdirSync(dir), ["b.gguf"]);
  } finally {
    server.close();
  }
});

test("when the second part fails the first is kept, is not offered as a model, and is not fetched again", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "split-"));
  dirs.push(dir);
  let secondOk = false;
  const hits: string[] = [];
  const server = createServer((req, res) => {
    hits.push(req.url ?? "");
    if (req.url?.includes("00002-of") && !secondOk) {
      res.writeHead(503).end("busy");
    } else res.end("data");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/qwen-00001-of-00002.gguf`;
  Object.assign(settings, { modelUrl: url, modelsDir: dir, modelFolders: () => [dir] });
  try {
    await assert.rejects(ensureModel("x", () => {}), /не скачалось .*503/);
    assert.deepEqual(readdirSync(dir), ["qwen-00001-of-00002.gguf"]);
    assert.equal(findModel("x"), null);
    secondOk = true;
    const model = await ensureModel("x", () => {});
    assert.equal(model, path.join(dir, "qwen-00001-of-00002.gguf"));
    assert.equal(findModel("x"), model);
    assert.equal(hits.filter((h) => h.includes("00001-of")).length, 1);
    assert.ok(existsSync(path.join(dir, "qwen-00002-of-00002.gguf")));
  } finally {
    server.close();
  }
});

// The engine is a zip on Windows, unpacked by PowerShell; here it is a tar.gz.
const unix = { skip: process.platform === "win32" };

// Downloads `archive` from a local server and points the engine at a new folder.
async function engineFrom(archive: Buffer | string) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "engine-"));
  dirs.push(dir);
  const server = createServer((req, res) => res.end(archive));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const models = path.join(dir, "models");
  mkdirSync(models);
  writeFileSync(path.join(models, "ok.gguf"), "x");
  const home = path.join(dir, "llama.cpp");
  Object.assign(settings, {
    toolsDir: path.join(dir, "tools"),
    programUrl: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
    home,
    exe: path.join(home, "llama-server"),
    modelsDir: models,
    modelFolders: () => [models],
    port: await freePort(),
    idleMs: 400,
    startTimeoutMs: 20_000,
  });
  return { dir, home, close: () => server.close() };
}

test("unpacking the engine leaves the program responsive, then the unpacked server starts", unix, async () => {
  const src = path.join(os.tmpdir(), `engine-src-${process.pid}`);
  dirs.push(src);
  mkdirSync(path.join(src, "build"), { recursive: true });
  writeFileSync(path.join(src, "build", "llama-server"), fakeServer, { mode: 0o755 });
  const packed = path.join(src, "engine.tar.gz");
  assert.equal(spawnSync("tar", ["-czf", packed, "-C", src, "build"]).status, 0);
  const engine = await engineFrom(readFileSync(packed));
  // A slow unpack, as a big zip behind a virus scan is.
  const bin = path.join(engine.dir, "bin");
  mkdirSync(bin);
  const realTar = spawnSync("sh", ["-c", "command -v tar"], { encoding: "utf8" }).stdout.trim();
  writeFileSync(path.join(bin, "tar"), `#!/bin/sh\nsleep 1\nexec ${realTar} "$@"\n`, { mode: 0o755 });
  const path0 = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${path0}`;
  const lines: string[] = [];
  let longestGap = 0;
  let last = Date.now();
  const watch = setInterval(() => {
    longestGap = Math.max(longestGap, Date.now() - last);
    last = Date.now();
  }, 20);
  try {
    assert.equal(await ensureBuiltin("x", (m) => lines.push(m)), "ok.gguf");
  } finally {
    clearInterval(watch);
    process.env.PATH = path0;
    engine.close();
  }
  assert.ok(longestGap < 500, `the program stood still for ${longestGap} ms`);
  assert.match(lines[0], /Скачиваю движок нейросети/);
  assert.ok(existsSync(path.join(engine.home, "llama-server")));
  // Neither the archive nor the unpacking folder stays behind.
  assert.deepEqual(readdirSync(path.join(engine.dir, "tools")), []);
});

test("an engine archive that can't be unpacked is a readable error and leaves nothing behind", unix, async () => {
  const engine = await engineFrom("this is not an archive");
  try {
    await assert.rejects(ensureBuiltin("x", () => {}), /не распаковался движок нейросети/);
  } finally {
    engine.close();
  }
  assert.deepEqual(readdirSync(path.join(engine.dir, "tools")), []);
  assert.equal(existsSync(engine.home), false);
  assert.equal(builtinRunning(), false);
});
