import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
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
  // The control panel at http://127.0.0.1:<panelPort>.
  panelPort: number;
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
  panelPort: 4545,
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

export const configFile = path.join(root, "clipper.config.json");

export function loadConfig(file = configFile): Config {
  if (!existsSync(file)) {
    copyFileSync(path.join(root, "clipper.config.example.json"), file);
  }
  return normalizeConfig(JSON.parse(readFileSync(file, "utf8")));
}

export function saveConfig(config: Config, file = configFile) {
  writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
}

// What whisper.cpp 1.5.5 (the version installed) can run.
export const WHISPER_MODELS = ["base", "small", "medium", "large-v3"] as const;
export const LANGUAGES = ["ru", "uk", "en", "auto"] as const;

const num = (v: unknown, fallback: number, min: number, max: number) => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const str = (v: unknown, fallback: string, max = 500) =>
  typeof v === "string" ? v.slice(0, max) : fallback;
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;
const strings = (v: unknown, fallback: string[]) =>
  Array.isArray(v)
    ? v.filter((s): s is string => typeof s === "string").map((s) => s.trim()).filter(Boolean).slice(0, 100)
    : fallback;

export function validChannelUrl(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

// Settings from the file or the panel: defaults for anything missing and
// every value clamped to something the clipper can work with.
export function normalizeConfig(input: unknown): Config {
  const c = merge(defaults, input);
  const d = defaults;
  return {
    channels: (Array.isArray(c.channels) ? c.channels : [])
      .filter((ch): ch is ChannelConfig => isObject(ch) && typeof ch.url === "string" && validChannelUrl(ch.url))
      .map((ch) => (ch.name ? { url: ch.url, name: str(ch.name, "", 60) } : { url: ch.url })),
    workDir: str(c.workDir, d.workDir),
    panelPort: num(c.panelPort, d.panelPort, 1024, 65535),
    quality: str(c.quality, d.quality, 100),
    segmentSeconds: num(c.segmentSeconds, d.segmentSeconds, 1, 10),
    bufferMinutes: num(c.bufferMinutes, d.bufferMinutes, 2, 60),
    clip: {
      preRollSeconds: num(c.clip.preRollSeconds, d.clip.preRollSeconds, 3, 120),
      postRollSeconds: num(c.clip.postRollSeconds, d.clip.postRollSeconds, 0, 60),
      layout: oneOf(c.clip.layout, ["auto", "blur"], d.clip.layout),
      title: bool(c.clip.title, d.clip.title),
      webcamZoom: num(c.clip.webcamZoom, d.clip.webcamZoom, 1, 3),
    },
    subtitles: {
      enabled: bool(c.subtitles.enabled, d.subtitles.enabled),
      model: oneOf(c.subtitles.model, WHISPER_MODELS, d.subtitles.model as (typeof WHISPER_MODELS)[number]),
      language: oneOf(c.subtitles.language, LANGUAGES, d.subtitles.language as (typeof LANGUAGES)[number]),
      font: str(c.subtitles.font, d.subtitles.font, 100),
      fontSize: num(c.subtitles.fontSize, d.subtitles.fontSize, 30, 160),
    },
    detector: {
      cooldownSeconds: num(c.detector.cooldownSeconds, d.detector.cooldownSeconds, 10, 3600),
      chat: {
        enabled: bool(c.detector.chat.enabled, d.detector.chat.enabled),
        windowSeconds: num(c.detector.chat.windowSeconds, d.detector.chat.windowSeconds, 3, 60),
        baselineSeconds: num(c.detector.chat.baselineSeconds, d.detector.chat.baselineSeconds, 30, 3600),
        warmupSeconds: num(c.detector.chat.warmupSeconds, d.detector.chat.warmupSeconds, 0, 600),
        minMessages: num(c.detector.chat.minMessages, d.detector.chat.minMessages, 1, 1000),
        multiplier: num(c.detector.chat.multiplier, d.detector.chat.multiplier, 1.2, 20),
        keywords: strings(c.detector.chat.keywords, d.detector.chat.keywords),
      },
      audio: {
        enabled: bool(c.detector.audio.enabled, d.detector.audio.enabled),
        baselineSeconds: num(c.detector.audio.baselineSeconds, d.detector.audio.baselineSeconds, 20, 1800),
        thresholdDb: num(c.detector.audio.thresholdDb, d.detector.audio.thresholdDb, 3, 40),
      },
    },
    publish: {
      youtube: {
        enabled: bool(c.publish.youtube.enabled, d.publish.youtube.enabled),
        privacy: oneOf(c.publish.youtube.privacy, ["private", "unlisted", "public"], d.publish.youtube.privacy),
        maxPerHour: num(c.publish.youtube.maxPerHour, d.publish.youtube.maxPerHour, 1, 50),
        title: str(c.publish.youtube.title, d.publish.youtube.title, 200),
        description: str(c.publish.youtube.description, d.publish.youtube.description, 4000),
        tags: strings(c.publish.youtube.tags, d.publish.youtube.tags),
      },
    },
  };
}
