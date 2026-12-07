// The clipper's own model server: llama.cpp's llama-server, downloaded on
// first use. It runs where LM Studio refuses to (processors without AVX2: its
// builds carry code for older CPUs too), uses an AMD card through Vulkan, and
// starts only when a moment needs it and quits after a few idle minutes so
// the video card is free for games.
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { root } from "./config.ts";

const BUILD = "b13032";
const PORT = 8091;
export const BUILTIN_URL = `http://127.0.0.1:${PORT}/v1`;
const IDLE_MS = 5 * 60_000;

const home = path.join(root, "tools", "llama.cpp");
const exe = path.join(home, process.platform === "win32" ? "llama-server.exe" : "llama-server");
const ownModels = path.join(root, "tools", "models");

// Where things are and how long to wait; the tests point these at fakes.
export const settings = {
  port: PORT,
  idleMs: IDLE_MS,
  startTimeoutMs: 5 * 60_000,
  home,
  exe,
  modelFolders: () => modelFolders(),
  modelUrl: "https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF/resolve/main/qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf",
};

function asset() {
  const arm = process.arch === "arm64";
  if (process.platform === "win32") return `llama-${BUILD}-bin-win-vulkan-${arm ? "arm64" : "x64"}.zip`;
  if (process.platform === "darwin") return `llama-${BUILD}-bin-macos-${arm ? "arm64" : "x64"}.tar.gz`;
  return `llama-${BUILD}-bin-ubuntu-vulkan-${arm ? "arm64" : "x64"}.tar.gz`;
}

// The file appears under its name only once it has arrived whole.
export async function download(url: string, file: string) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`не скачалось ${path.basename(url)}: ${response.status}`);
  const part = `${file}.part`;
  try {
    await pipeline(Readable.fromWeb(response.body as never), createWriteStream(part));
    renameSync(part, file);
  } catch (error) {
    rmSync(part, { force: true });
    throw error;
  }
}

function findFile(dir: string, name: string, depth = 4): string | null {
  if (depth < 0 || !existsSync(dir)) return null;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name === name) return full;
    if (entry.isDirectory()) {
      const found = findFile(full, name, depth - 1);
      if (found) return found;
    }
  }
  return null;
}

async function ensureProgram(log: (m: string) => void) {
  if (existsSync(settings.exe)) return;
  log("Скачиваю движок нейросети llama.cpp (один раз, около 40 МБ)...");
  const tmp = path.join(root, "tools", "llama-unpack");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const archive = path.join(root, "tools", asset());
  try {
    await download(`https://github.com/ggml-org/llama.cpp/releases/download/${BUILD}/${asset()}`, archive);
    const result =
      process.platform === "win32"
        ? spawnSync(
            "powershell.exe",
            ["-NoProfile", "-NonInteractive", "-Command", "Expand-Archive -Force -LiteralPath $env:LLAMA_ZIP -DestinationPath $env:LLAMA_TO -ErrorAction Stop"],
            { env: { ...process.env, LLAMA_ZIP: archive, LLAMA_TO: tmp }, windowsHide: true, encoding: "utf8" },
          )
        : spawnSync("tar", ["-xzf", archive, "-C", tmp], { encoding: "utf8" });
    if (result.status !== 0) throw new Error(`не распаковался движок нейросети: ${(result.stderr || String(result.error)).slice(0, 200)}`);
    const server = findFile(tmp, path.basename(exe));
    if (!server) throw new Error("в архиве нет llama-server");
    rmSync(home, { recursive: true, force: true });
    renameSync(path.dirname(server), home);
  } finally {
    rmSync(archive, { force: true });
    rmSync(tmp, { recursive: true, force: true });
  }
}

// Folders where LM Studio keeps downloaded models, so a model already there is
// used instead of downloading it again.
function modelFolders() {
  const h = os.homedir();
  return [ownModels, path.join(h, ".lmstudio", "models"), path.join(h, ".cache", "lm-studio", "models")];
}

function ggufs(dir: string, depth = 4, out: string[] = []) {
  if (depth < 0 || !existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) ggufs(full, depth - 1, out);
    else if (/\.gguf$/i.test(entry.name) && !/mmproj|embed/i.test(entry.name)) out.push(full);
  }
  return out;
}

// The model to run: one matching the name in the settings, else any Qwen
// instruct model, else any model; biggest first among equals.
export function findModel(wanted: string): string | null {
  const all = modelFolders().flatMap((d) => ggufs(d));
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]/g, "");
  const w = norm(wanted);
  const score = (f: string) => {
    const n = norm(path.basename(f));
    return (w && n.includes(w) ? 4 : 0) + (/qwen/.test(n) ? 2 : 0) + (/instruct/.test(n) ? 1 : 0);
  };
  all.sort((a, b) => score(b) - score(a) || statSync(b).size - statSync(a).size);
  return all[0] ?? null;
}

const DEFAULT_MODEL_URL = "https://huggingface.co/Qwen/Qwen2.5-7B-Instruct-GGUF/resolve/main/qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf";

async function ensureModel(wanted: string, log: (m: string) => void) {
  const found = findModel(wanted);
  if (found) return found;
  // Split in two on Hugging Face; llama-server loads the second part itself.
  log("Скачиваю модель Qwen2.5 7B Instruct (один раз, около 4,7 ГБ)...");
  mkdirSync(ownModels, { recursive: true });
  const first = path.join(ownModels, path.basename(DEFAULT_MODEL_URL));
  await download(DEFAULT_MODEL_URL, first);
  await download(DEFAULT_MODEL_URL.replace("00001-of", "00002-of"), first.replace("00001-of", "00002-of"));
  return first;
}

let child: ChildProcess | null = null;
let running: { model: string; ready: Promise<void> } | null = null;
let idle: ReturnType<typeof setTimeout> | null = null;
let starting: Promise<string> | null = null;

function touch() {
  if (idle) clearTimeout(idle);
  idle = setTimeout(stopBuiltin, IDLE_MS);
  idle.unref?.();
}

export function stopBuiltin() {
  if (idle) clearTimeout(idle);
  idle = null;
  child?.kill();
  child = null;
  running = null;
}

async function waitReady(proc: ChildProcess, output: () => string) {
  const until = Date.now() + 5 * 60_000;
  while (Date.now() < until) {
    if (proc.exitCode !== null) throw new Error(`движок нейросети не запустился: ${output().split("\n").filter(Boolean).slice(-2).join(" | ").slice(0, 300)}`);
    const ok = await fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok, () => false);
    if (ok) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("движок нейросети не запустился за 5 минут");
}

// Starts the server if it isn't running and returns the model it serves.
export async function ensureBuiltin(wanted: string, log: (m: string) => void): Promise<string> {
  touch();
  if (running) {
    await running.ready;
    return path.basename(running.model);
  }
  starting ??= (async () => {
    await ensureProgram(log);
    const model = await ensureModel(wanted, log);
    log(`Запускаю нейросеть: ${path.basename(model)}`);
    let output = "";
    const proc = spawn(
      exe,
      // All layers on the video card when it fits; llama.cpp keeps the rest on the processor.
      ["-m", model, "--host", "127.0.0.1", "--port", String(PORT), "-c", "8192", "-ngl", "99", "--no-webui"],
      { cwd: home, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    const keep = (d: Buffer) => (output = (output + d).slice(-4000));
    proc.stdout?.on("data", keep);
    proc.stderr?.on("data", keep);
    proc.on("exit", () => {
      if (child === proc) {
        child = null;
        running = null;
      }
    });
    child = proc;
    const ready = waitReady(proc, () => output);
    running = { model, ready };
    try {
      await ready;
    } catch (error) {
      stopBuiltin();
      // Too big for the card: retry with fewer layers on it.
      if (/out of memory|ErrorOutOfDeviceMemory|failed to allocate/i.test(output)) {
        throw new Error("модель не помещается в видеопамять: скачайте модель поменьше (Qwen2.5 3B Instruct) в LM Studio");
      }
      throw error;
    }
    const gpu = /Vulkan\d*:|using device Vulkan|offloaded \d+\/\d+ layers to GPU/i.exec(output);
    log(gpu ? "Нейросеть запущена на видеокарте" : "Нейросеть запущена (видеокарта не найдена — работает на процессоре, медленнее)");
    return path.basename(model);
  })().finally(() => {
    starting = null;
  });
  return starting;
}

// For the panel, without starting anything: is it set up, and with what.
export function builtinStatus(wanted: string): { ok: boolean; model: string | null; error: string | null } {
  const model = findModel(wanted);
  return {
    ok: true,
    model: model ? path.basename(model) : null,
    error: null,
  };
}

process.on("exit", () => child?.kill());
