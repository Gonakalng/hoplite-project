import { copyFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Language, WhisperModel } from "@remotion/install-whisper-cpp";

export const root = path.join(import.meta.dirname, "..");

export type ChannelConfig = {
  // Anything yt-dlp can open live: Twitch, YouTube, Kick...
  url: string;
  // Folder and log name; derived from the URL when omitted.
  name?: string;
};

export type Privacy = "private" | "unlisted" | "public";

export type Config = {
  channels: ChannelConfig[];
  workDir: string;
  quality: string;
  segmentSeconds: number;
  bufferMinutes: number;
  clip: {
    preRollSeconds: number;
    postRollSeconds: number;
    // "auto": webcam on top and game below when a webcam is found;
    // "blur": always the whole frame over a blurred background.
    layout: "auto" | "blur";
    // Name of the moment between webcam and game, taken from what was said.
    title: boolean;
    // How much closer than the whole webcam to show the faces; 1 = whole webcam.
    webcamZoom: number;
  };
  subtitles: {
    enabled: boolean;
    // Bigger models hear better but transcribe slower: base, small, medium, large-v3.
    model: WhisperModel;
    language: Language;
    font: string;
    fontSize: number;
  };
  detector: {
    cooldownSeconds: number;
    chat: {
      enabled: boolean;
      windowSeconds: number;
      baselineSeconds: number;
      warmupSeconds: number;
      minMessages: number;
      multiplier: number;
      keywords: string[];
    };
    audio: {
      enabled: boolean;
      baselineSeconds: number;
      thresholdDb: number;
    };
  };
  publish: {
    youtube: {
      enabled: boolean;
      privacy: Privacy;
      maxPerHour: number;
      title: string;
      description: string;
      tags: string[];
    };
  };
};

export const defaults: Config = {
  channels: [],
  workDir: "out/clipper",
  quality: "best[height<=1080]/best",
  segmentSeconds: 2,
  bufferMinutes: 10,
  clip: { preRollSeconds: 25, postRollSeconds: 10, layout: "auto", title: true, webcamZoom: 1.4 },
  subtitles: { enabled: true, model: "small", language: "ru", font: "Russo One", fontSize: 78 },
  detector: {
    cooldownSeconds: 90,
    chat: {
      enabled: true,
      windowSeconds: 10,
      baselineSeconds: 300,
      warmupSeconds: 60,
      minMessages: 15,
      multiplier: 3,
      keywords: [],
    },
    audio: { enabled: true, baselineSeconds: 120, thresholdDb: 10 },
  },
  publish: {
    youtube: {
      enabled: false,
      privacy: "private",
      maxPerHour: 4,
      title: "{title} #shorts",
      description: "Стрим: {url}\n{channel}",
      tags: ["shorts", "stream"],
    },
  },
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function merge<T>(base: T, override: unknown): T {
  if (!isObject(base) || !isObject(override)) {
    return (override === undefined ? base : override) as T;
  }
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    result[key] = merge((base as Record<string, unknown>)[key], value);
  }
  return result as T;
}

export function channelName(channel: ChannelConfig): string {
  if (channel.name) return channel.name;
  const url = new URL(channel.url);
  const last = url.pathname.split("/").filter(Boolean).pop();
  return (last ?? url.hostname).replace(/[^\w.-]/g, "_");
}

export function twitchLogin(channel: ChannelConfig): string | null {
  const url = new URL(channel.url);
  if (!/(^|\.)twitch\.tv$/.test(url.hostname)) return null;
  return url.pathname.split("/").filter(Boolean)[0]?.toLowerCase() ?? null;
}

export function loadConfig(file = path.join(root, "clipper.config.json")) {
  if (!existsSync(file)) {
    copyFileSync(path.join(root, "clipper.config.example.json"), file);
    console.log(
      `Создал ${path.relative(root, file)} из примера. Впишите туда своих стримеров.`,
    );
  }
  const config = merge(defaults, JSON.parse(readFileSync(file, "utf8")));
  if (config.channels.length === 0) {
    throw new Error(`В ${file} нет ни одного канала в "channels".`);
  }
  return { ...config, workDir: path.resolve(root, config.workDir) };
}
