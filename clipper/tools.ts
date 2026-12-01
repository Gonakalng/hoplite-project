import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { root } from "./config.ts";

// Remotion ships its own ffmpeg, but it is a slim build without the segment
// muxer, https or the blur filter, so the clipper needs a full one.

export type Tools = { ffmpeg: string; ytDlp: string };

const toolsDir = path.join(root, "tools");
const exe = process.platform === "win32" ? ".exe" : "";

const works = (cmd: string) =>
  spawnSync(cmd, ["-version"], { stdio: "ignore" }).status === 0 ||
  spawnSync(cmd, ["--version"], { stdio: "ignore" }).status === 0;

async function download(url: string, file: string) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Не скачалось ${url}: ${res.status}`);
  await pipeline(
    Readable.fromWeb(res.body as import("node:stream/web").ReadableStream),
    createWriteStream(file),
  );
}

function ytDlpAsset() {
  if (process.platform === "win32") return "yt-dlp.exe";
  if (process.platform === "darwin") return "yt-dlp_macos";
  return process.arch === "arm64" ? "yt-dlp_linux_aarch64" : "yt-dlp_linux";
}

function ffmpegArchive() {
  if (process.platform === "win32" && process.arch === "x64") {
    return "ffmpeg-master-latest-win64-gpl.zip";
  }
  if (process.platform === "linux") {
    return process.arch === "arm64"
      ? "ffmpeg-master-latest-linuxarm64-gpl.tar.xz"
      : "ffmpeg-master-latest-linux64-gpl.tar.xz";
  }
  return null;
}

async function ensureYtDlp() {
  const local = path.join(toolsDir, `yt-dlp${exe}`);
  if (existsSync(local)) {
    // Twitch and YouTube change often; an old yt-dlp stops finding streams.
    spawnSync(local, ["-U"], { stdio: "ignore" });
    return local;
  }
  if (works("yt-dlp")) return "yt-dlp";
  console.log("Скачиваю yt-dlp...");
  await download(
    `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${ytDlpAsset()}`,
    local,
  );
  chmodSync(local, 0o755);
  return local;
}

async function ensureFfmpeg() {
  const local = path.join(toolsDir, `ffmpeg${exe}`);
  if (existsSync(local)) return local;
  if (works("ffmpeg")) return "ffmpeg";
  const archive = ffmpegArchive();
  if (!archive) {
    throw new Error("Нужен ffmpeg. На Mac: brew install ffmpeg");
  }
  console.log("Скачиваю ffmpeg (около 100 МБ, один раз)...");
  const tmp = path.join(toolsDir, "ffmpeg-download");
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const file = path.join(tmp, archive);
  await download(
    `https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/${archive}`,
    file,
  );
  // tar ships with Windows 10+ and reads zip as well.
  await new Promise<void>((resolve, reject) => {
    spawn("tar", ["-xf", archive], { cwd: tmp, stdio: "inherit" })
      .on("error", reject)
      .on("exit", (code) => (code === 0 ? resolve() : reject(new Error("tar"))));
  });
  const dir = readdirSync(tmp).find((f) => f.startsWith("ffmpeg-") && f !== archive);
  if (!dir) throw new Error("В архиве ffmpeg нет папки с программой");
  copyFileSync(path.join(tmp, dir, "bin", `ffmpeg${exe}`), local);
  chmodSync(local, 0o755);
  rmSync(tmp, { recursive: true, force: true });
  return local;
}

export async function ensureTools(): Promise<Tools> {
  mkdirSync(toolsDir, { recursive: true });
  return { ffmpeg: await ensureFfmpeg(), ytDlp: await ensureYtDlp() };
}

// Runs a command and resolves with its stdout and stderr. Rejects on failure
// unless allowFailure is set.
export function run(
  cmd: string,
  args: string[],
  opts: { cwd?: string; allowFailure?: boolean } = {},
) {
  return new Promise<{ code: number; stdout: Buffer; stderr: string }>(
    (resolve, reject) => {
      const child = spawn(cmd, args, { cwd: opts.cwd, windowsHide: true });
      const chunks: Buffer[] = [];
      // The head has ffmpeg's input description, the tail has the errors.
      let head = "";
      let stderr = "";
      child.stdout.on("data", (d: Buffer) => chunks.push(d));
      child.stderr.on("data", (d) => {
        if (head.length < 8000) head += d;
        stderr = (stderr + d).slice(-8000);
      });
      child.on("error", reject);
      child.on("exit", (code) => {
        const stdout = Buffer.concat(chunks);
        if (code === 0 || opts.allowFailure) {
          resolve({ code: code ?? -1, stdout, stderr: head.length < 8000 ? stderr : `${head}\n...\n${stderr}` });
        }
        else reject(new Error(`${path.basename(cmd)} завершился с кодом ${code}: ${stderr.trim().split("\n").slice(-3).join(" | ")}`));
      });
    },
  );
}
