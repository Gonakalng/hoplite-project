// Watches live streams, cuts highlight clips as they happen and posts them.
// Run with `pnpm clipper`; press Enter to clip the last moments by hand.

import { appendFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { watchTwitchChat } from "./chat.ts";
import {
  channelName,
  type ChannelConfig,
  type Config,
  loadConfig,
  root,
  twitchLogin,
} from "./config.ts";
import { cutClip } from "./cutter.ts";
import { HighlightDetector, type Trigger } from "./detector.ts";
import { meanVolume, Recorder } from "./recorder.ts";
import { ensureWhisper } from "./subtitles.ts";
import { ensureTools, type Tools } from "./tools.ts";
import { uploadToYoutube, youtubeCredentials } from "./youtube.ts";

const time = () => new Date().toLocaleTimeString("ru-RU");
const logger = (name: string) => (msg: string) => console.log(`${time()} [${name}] ${msg}`);

const config = loadConfig();
const tools = await ensureTools();
if (config.subtitles.enabled || config.clip.title) await ensureWhisper(config.subtitles.model);
const controller = new AbortController();
const { signal } = controller;

const clipsDir = path.join(config.workDir, "clips");
mkdirSync(clipsDir, { recursive: true });
const clipLog = path.join(clipsDir, "clips.jsonl");

// Uploads one clip at a time and enforces the hourly limit, so a hype
// moment on several channels at once doesn't flood the YouTube channel.
const publisher = (() => {
  const opts = config.publish.youtube;
  const uploads: number[] = [];
  let queue = Promise.resolve();
  const enabled = opts.enabled && youtubeCredentials() !== null;
  if (opts.enabled && !enabled) {
    console.log("Публикация на YouTube включена, но нет ключей: запустите pnpm clipper:youtube-login");
  }
  return (clip: { file: string; channel: ChannelConfig; name: string; title: string | null }, log: (m: string) => void) => {
    if (!enabled) return;
    queue = queue.then(async () => {
      const hourAgo = Date.now() - 3_600_000;
      while (uploads.length && uploads[0] < hourAgo) uploads.shift();
      if (uploads.length >= opts.maxPerHour) {
        log(`лимит ${opts.maxPerHour} видео в час, этот клип не публикую`);
        return;
      }
      const fill = (s: string) =>
        s
          .replaceAll("{title}", clip.title ?? `${clip.name}: момент со стрима`)
          .replaceAll("{channel}", clip.name)
          .replaceAll("{url}", clip.channel.url);
      try {
        const id = await uploadToYoutube(clip.file, {
          title: fill(opts.title),
          description: fill(opts.description),
          tags: opts.tags,
          privacy: opts.privacy,
        });
        uploads.push(Date.now());
        log(`опубликовано: https://youtube.com/shorts/${id} (${opts.privacy})`);
        appendFileSync(clipLog, JSON.stringify({ file: clip.file, youtube: id }) + "\n");
      } catch (error) {
        log(`ошибка публикации: ${(error as Error).message}`);
      }
    });
  };
})();

function startChannel(channel: ChannelConfig, config: Config, tools: Tools) {
  const name = channelName(channel);
  const log = logger(name);
  const dir = path.join(config.workDir, "buffer", name);
  // Leftovers from the last run would be mistaken for this run's segments.
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const detector = new HighlightDetector(config.detector, config.segmentSeconds);
  let busy = false;

  const recorder = new Recorder(channel.url, dir, tools, config, log, (segment) => {
    if (!config.detector.audio.enabled) return;
    meanVolume(tools.ffmpeg, segment.file).then((db) => {
      const trigger = detector.addLoudness(db, (segment.wallStart + segment.wallEnd) / 2);
      if (trigger) void clip(trigger);
    });
  });

  async function clip(trigger: Trigger) {
    if (!recorder.live || busy) return;
    busy = true;
    try {
      log(`момент! ${trigger.reason}`);
      const from = trigger.at - config.clip.preRollSeconds * 1000;
      const to = trigger.at + config.clip.postRollSeconds * 1000;
      // Wait for the stream to deliver the seconds after the moment.
      const deadline = Date.now() + config.clip.postRollSeconds * 1000 + 30_000;
      while (Date.now() < deadline && !signal.aborted) {
        const last = recorder.segments.at(-1);
        if (last && last.wallEnd >= to) break;
        await new Promise((r) => setTimeout(r, 1000));
      }
      const last = recorder.segments.at(-1);
      if (!last) return;
      const segments = recorder.segments.filter(
        (s) => s.session === last.session && s.wallEnd > from && s.wallStart < to,
      );
      if (segments.length === 0) {
        log("нет записи для этого момента, пропускаю");
        return;
      }
      const start = Math.max(from, segments[0].wallStart);
      const end = Math.min(to, segments.at(-1)!.wallEnd);
      const stamp = new Date(trigger.at).toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const file = path.join(clipsDir, `${name}_${stamp}.mp4`);
      const history = recorder.segments.filter((s) => s.session === last.session);
      const { title } = await cutClip({ ffmpeg: tools.ffmpeg, segments, history, from: start, to: end, at: trigger.at, out: file, config, log });
      log(`клип готов: ${path.relative(root, file)} (${Math.round((end - start) / 1000)} с)`);
      appendFileSync(clipLog, JSON.stringify({ file, channel: channel.url, at: new Date(trigger.at).toISOString(), reason: trigger.reason, title }) + "\n");
      publisher({ file, channel, name, title }, log);
    } catch (error) {
      log(`не удалось вырезать клип: ${(error as Error).message}`);
    } finally {
      busy = false;
    }
  }

  const login = twitchLogin(channel);
  if (login && config.detector.chat.enabled) {
    watchTwitchChat(login, (text, at) => detector.addChatMessage(text, at), log, signal);
    const timer = setInterval(() => {
      if (!recorder.live) return;
      const trigger = detector.tickChat(Date.now());
      if (trigger) void clip(trigger);
    }, 1000);
    signal.addEventListener("abort", () => clearInterval(timer));
  }

  void recorder.run(signal);
  return { manual: () => void clip(detector.manual(Date.now())) };
}

const channels = config.channels.map((c) => startChannel(c, config, tools));
console.log(
  `Слежу за каналами: ${config.channels.map(channelName).join(", ")}. ` +
    "Enter — вырезать клип вручную, Ctrl+C — выход. Клипы: " +
    path.relative(root, clipsDir),
);

createInterface({ input: process.stdin }).on("line", () => channels.forEach((c) => c.manual()));
process.on("SIGINT", () => {
  console.log("Останавливаюсь...");
  controller.abort();
  setTimeout(() => process.exit(0), 3000).unref();
});
