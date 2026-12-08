// The clipper's own model server: llama.cpp's llama-server, downloaded on
// first use. It runs where LM Studio refuses to (processors without AVX2: its
// builds carry code for older CPUs too), uses an AMD card through Vulkan, and
// starts only when a moment needs it and quits after a few idle minutes so
// the video card is free for games.
import { type ChildProcess, spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { root } from "./config.ts";
import { run } from "./tools.ts";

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
  toolsDir: path.join(root, "tools"),
  programUrl: `https://github.com/ggml-org/llama.cpp/releases/download/${BUILD}`,
  home,
  exe,
  modelsDir: ownModels,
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
  const tmp = path.join(settings.toolsDir, "llama-unpack");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const archive = path.join(settings.toolsDir, asset());
  try {
    await download(`${settings.programUrl}/${asset()}`, archive);
    // Not spawnSync: unpacking takes a while, and a frozen clipper makes the recorders think every stream stalled.
    const unpacked =
      process.platform === "win32"
        ? run(
            "powershell.exe",
            ["-NoProfile", "-NonInteractive", "-Command", "Expand-Archive -Force -LiteralPath $env:LLAMA_ZIP -DestinationPath $env:LLAMA_TO -ErrorAction Stop"],
            { env: { ...process.env, LLAMA_ZIP: archive, LLAMA_TO: tmp }, allowFailure: true },
          )
        : run("tar", ["-xzf", archive, "-C", tmp], { allowFailure: true });
    const result = await unpacked.catch((error) => ({ code: -1, stderr: String(error) }));
    if (result.code !== 0) throw new Error(`не распаковался движок нейросети: ${(result.stderr || `код ${result.code}`).slice(0, 200)}`);
    const server = findFile(tmp, path.basename(settings.exe));
    if (!server) throw new Error("в архиве нет llama-server");
    rmSync(settings.home, { recursive: true, force: true });
    renameSync(path.dirname(server), settings.home);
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

// A model split in parts ("…-00001-of-00002.gguf") loads from its first part
// and needs the others next to it: only a complete one is a model, and only
// by its first part.
export function completeModels(files: string[]): string[] {
  const present = new Set(files);
  return files.filter((file) => {
    const m = /^(.*)-(\d{5})(-of-)(\d{5})(\.gguf)$/i.exec(path.basename(file));
    if (!m) return true;
    if (Number(m[2]) !== 1) return false;
    for (let i = 2; i <= Number(m[4]); i++) {
      if (!present.has(path.join(path.dirname(file), `${m[1]}-${String(i).padStart(5, "0")}${m[3]}${m[4]}${m[5]}`))) return false;
    }
    return true;
  });
}

// The model to run: one matching the name in the settings, else any Qwen
// instruct model, else any model; biggest first among equals.
export function findModel(wanted: string): string | null {
  const all = settings.modelFolders().flatMap((d) => completeModels(ggufs(d)));
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]/g, "");
  const w = norm(wanted);
  const score = (f: string) => {
    const n = norm(path.basename(f));
    return (w && n.includes(w) ? 4 : 0) + (/qwen/.test(n) ? 2 : 0) + (/instruct/.test(n) ? 1 : 0);
  };
  all.sort((a, b) => score(b) - score(a) || statSync(b).size - statSync(a).size);
  return all[0] ?? null;
}

export async function ensureModel(wanted: string, log: (m: string) => void) {
  const found = findModel(wanted);
  if (found) return found;
  // Split in two on Hugging Face; llama-server loads the second part itself.
  // A part that arrived in an earlier try is not downloaded again.
  log("Скачиваю модель Qwen2.5 7B Instruct (один раз, около 4,7 ГБ)...");
  mkdirSync(settings.modelsDir, { recursive: true });
  const first = path.join(settings.modelsDir, path.basename(settings.modelUrl));
  for (const [url, file] of [
    [settings.modelUrl, first],
    [settings.modelUrl.replace("00001-of", "00002-of"), first.replace("00001-of", "00002-of")],
  ]) {
    if (!existsSync(file)) await download(url, file);
  }
  return first;
}

let child: ChildProcess | null = null;
let running: { model: string; ready: Promise<void> } | null = null;
let idle: ReturnType<typeof setTimeout> | null = null;
let starting: Promise<string> | null = null;
// Start-ups and requests in progress: the server is never stopped for being idle meanwhile.
let busy = 0;

const clearIdle = () => {
  if (idle) clearTimeout(idle);
  idle = null;
};

function hold() {
  busy++;
  clearIdle();
}

// The idle countdown starts when the last start-up or request ends.
function release() {
  busy--;
  if (busy > 0 || !child) return;
  clearIdle();
  idle = setTimeout(() => {
    idle = null;
    if (busy === 0) stopBuiltin();
  }, settings.idleMs);
  idle.unref?.();
}

export function stopBuiltin() {
  clearIdle();
  child?.kill();
  child = null;
  running = null;
}

export const builtinRunning = () => child !== null;

async function waitReady(output: () => string, died: Promise<Error>) {
  const until = Date.now() + settings.startTimeoutMs;
  const state: { failure: Error | null } = { failure: null };
  void died.then((error) => (state.failure = error));
  while (Date.now() < until) {
    if (state.failure) throw state.failure;
    const ok = await fetch(`http://127.0.0.1:${settings.port}/health`, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false);
    if (ok) return;
    await Promise.race([new Promise((r) => setTimeout(r, 1000)), died]);
  }
  throw new Error(`движок нейросети не запустился за ${Math.round(settings.startTimeoutMs / 60_000)} мин: ${tail(output())}`);
}

const tail = (output: string) => output.split("\n").filter(Boolean).slice(-2).join(" | ").slice(0, 300);

function spawnFailure(error: NodeJS.ErrnoException) {
  return error.code === "ENOENT"
    ? `нет программы ${settings.exe}: удалите папку ${settings.home} и перезапустите, она скачается заново`
    : `не запускается ${settings.exe} (${error.code ?? error.message}): возможно, её блокирует антивирус или она собрана не для этого компьютера`;
}

// Starts the server if it isn't running and returns the model it serves.
export async function ensureBuiltin(wanted: string, log: (m: string) => void): Promise<string> {
  hold();
  try {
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
        settings.exe,
        // All layers on the video card when it fits; llama.cpp keeps the rest on the processor.
        ["-m", model, "--host", "127.0.0.1", "--port", String(settings.port), "-c", "8192", "-ngl", "99", "--no-webui"],
        { cwd: settings.home, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
      );
      const keep = (d: Buffer) => (output = (output + d).slice(-4000));
      proc.stdout?.on("data", keep);
      proc.stderr?.on("data", keep);
      // A program that can't start (blocked, wrong architecture) reports it here;
      // without a listener that would end the whole clipper.
      const died = new Promise<Error>((resolve) => {
        proc.on("error", (error) => resolve(new Error(spawnFailure(error))));
        proc.on("exit", (code, signal) =>
          resolve(new Error(`движок нейросети завершился при запуске (${signal ? `сигнал ${signal}` : `код ${code}`})${output.trim() ? `: ${tail(output)}` : ""}`)),
        );
      });
      const forget = () => {
        if (child === proc) {
          child = null;
          running = null;
        }
      };
      proc.on("error", forget);
      proc.on("exit", forget);
      child = proc;
      const ready = waitReady(() => output, died);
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
    return await starting;
  } finally {
    release();
  }
}

// Runs a request against the server, starting it first. The server stays up
// until `idleMs` after the request ends.
export async function withBuiltin<T>(wanted: string, log: (m: string) => void, task: (model: string) => Promise<T>): Promise<T> {
  hold();
  try {
    return await task(await ensureBuiltin(wanted, log));
  } finally {
    release();
  }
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
