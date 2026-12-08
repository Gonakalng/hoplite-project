import { FIDGET_STYLES, type FidgetStyle } from "./fidget.ts";
import { copyFileSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Language, WhisperModel } from "@remotion/install-whisper-cpp";

export const root = path.join(import.meta.dirname, "..");

export type ChannelConfig = {
  // Anything yt-dlp can open live: Twitch, YouTube, Kick...
  url: string;
  // Folder and log name; derived from the URL when omitted.
  name?: string;
  // This streamer's own values for some settings; the rest come from the
  // common settings. Only the keys in CHANNEL_SETTINGS are kept.
  settings?: ChannelSettings;
  // Stopped from the panel: not recorded or clipped until started again.
  paused?: boolean;
};

type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends unknown[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K];
};
export type ChannelSettings = DeepPartial<Pick<Config, "clip" | "subtitles" | "detector">>;

// What can be set per streamer. The speech model, font and keywords stay
// common: they're about the computer and the language, not the streamer.
export const CHANNEL_SETTINGS = [
  "clip.layout",
  "clip.fidget",
  "clip.image",
  "clip.webcamZoom",
  "clip.title",
  "clip.titleText",
  "clip.titleAnimation",
  "clip.titleStyle",
  "clip.watermark",
  "clip.preRollSeconds",
  "clip.postRollSeconds",
  "clip.minSeconds",
  "clip.maxSeconds",
  "clip.banner",
  "clip.bannerSeconds",
  "clip.smartCut",
  "clip.punchIn",
  "clip.focus.laugh",
  "clip.focus.chat",
  "clip.focus.shouts",
  "clip.focus.exclamations",
  "clip.focus.hits",
  "clip.focus.loudness",
  "subtitles.enabled",
  "subtitles.highlight",
  "subtitles.censor",
  "subtitles.fontSize",
  "subtitles.language",
  "detector.cooldownSeconds",
  "detector.sustainSeconds",
  "detector.chat.enabled",
  "detector.chat.minMessages",
  "detector.chat.multiplier",
  "detector.audio.enabled",
  "detector.audio.thresholdDb",
  "detector.viewerClips.enabled",
] as const;

// How much each kind of moment counts when choosing what to cut, 0-10.
export type Focus = { laugh: number; chat: number; shouts: number; exclamations: number; hits: number; loudness: number };
export const DEFAULT_FOCUS: Focus = { laugh: 6, chat: 5, shouts: 5, exclamations: 4, hits: 4, loudness: 3 };

export type Privacy = "private" | "unlisted" | "public";
// "Only me" is the only choice until TikTok audits the app.
export const TIKTOK_PRIVACY = ["SELF_ONLY", "MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR", "PUBLIC_TO_EVERYONE"] as const;
export type TiktokPrivacy = (typeof TIKTOK_PRIVACY)[number];

export type Config = {
  // Bumped when defaults change in a way saved configs should pick up.
  version: number;
  channels: ChannelConfig[];
  workDir: string;
  // The control panel at http://127.0.0.1:<panelPort>.
  panelPort: number;
  quality: string;
  segmentSeconds: number;
  bufferMinutes: number;
  // Link behind the Telegram button in the panel.
  telegram: string;
  clip: {
    preRollSeconds: number;
    postRollSeconds: number;
    // While the surge goes on the clip keeps growing, up to this long.
    maxSeconds: number;
    // The edit never makes a clip shorter than this.
    minSeconds: number;
    // "auto": webcam on top and game below when a webcam is found;
    // "blur": always the whole frame over a blurred background;
    // "image": `image` on top instead of a webcam, game below.
    layout: "auto" | "blur" | "image" | "fidget";
    // Colours of the animation under a webcam-only stream ("fidget" layout).
    fidget: FidgetStyle;
    // File name in <workDir>/images, uploaded from the panel.
    image: string;
    // Name of the moment between webcam and game, taken from what was said.
    title: boolean;
    // One caption for every clip instead of the streamer's words; "" = pick it.
    titleText: string;
    // Title pops in at the start; off = it just appears and stays still.
    titleAnimation: boolean;
    // "plate": two labels, black on green then white on black, heavy italic;
    // "duo": under the seam, green first line and white second, heavy italic;
    // "yellow": one yellow line on the seam.
    titleStyle: "plate" | "duo" | "yellow";
    // Small "@streamer" under the captions.
    watermark: boolean;
    // How much closer than the whole webcam to show the faces; 1 = whole webcam.
    webcamZoom: number;
    // Picture or video in <workDir>/images shown before every clip; "" = none.
    banner: string;
    // How long the banner shows; a longer banner video is cut to this.
    bannerSeconds: number;
    // Start close to the action, end once the reaction dies down, drop pauses.
    smartCut: boolean;
    // A quick zoom on the whole frame at the peak.
    punchIn: boolean;
    // What makes a moment worth clipping, 0-10 each.
    focus: Focus;
  };
  subtitles: {
    enabled: boolean;
    // The word being said is highlighted, karaoke style.
    highlight: boolean;
    // Swear words are beeped and shown as "б****".
    censor: boolean;
    // Bigger models hear better but transcribe slower: base, small, medium, large-v3.
    model: WhisperModel;
    language: Language;
    font: string;
    fontSize: number;
  };
  detector: {
    cooldownSeconds: number;
    // How long chat or sound must stay above the bar: a short blip isn't a moment.
    sustainSeconds: number;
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
    // Twitch only: clips viewers make of the stream, looked up once a minute.
    viewerClips: { enabled: boolean };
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
    tiktok: {
      enabled: boolean;
      privacy: TiktokPrivacy;
      maxPerHour: number;
      title: string;
    };
  };
  // Moments are collected and compared; only the best ones become clips.
  select: {
    enabled: boolean;
    // Every this many minutes the collected moments of a streamer are compared.
    roundMinutes: number;
    // How many of them are kept each time.
    bestPerRound: number;
    // Moments scored below this (0-10) are dropped.
    minScore: number;
    // Only clips scored at least this are published by themselves; the rest
    // wait in the panel for a click.
    publishScore: number;
  };
  // A local model in LM Studio (or anything with the same API) that reads what
  // was said and written, scores the moment and names the clip.
  ai: {
    enabled: boolean;
    // "builtin": the clipper runs llama.cpp itself (works on older processors);
    // "lmstudio": an LM Studio server at `url`.
    engine: "builtin" | "lmstudio";
    url: string;
    model: string;
  };
  // How much disk the clipper may take beyond the finished clips.
  storage: {
    // Recorded stream kept for the second pass and for checking, all channels together.
    archiveGb: number;
    // How long a clip's source and editing decisions are kept for the editor.
    sourceDays: number;
  };
};

export const defaults: Config = {
  version: 3,
  channels: [],
  workDir: "out/clipper",
  panelPort: 4545,
  quality: "best[height<=1080]/best",
  segmentSeconds: 2,
  bufferMinutes: 10,
  telegram: "",
  clip: { preRollSeconds: 45, postRollSeconds: 20, minSeconds: 15, maxSeconds: 60, layout: "auto", fidget: "random", image: "", title: true, titleText: "", titleAnimation: true, titleStyle: "plate", watermark: true, webcamZoom: 1.4, banner: "", bannerSeconds: 3, smartCut: true, punchIn: false, focus: { ...DEFAULT_FOCUS } },
  subtitles: { enabled: true, highlight: true, censor: false, model: "small", language: "ru", font: "Russo One", fontSize: 78 },
  detector: {
    cooldownSeconds: 90,
    sustainSeconds: 4,
    chat: {
      enabled: true,
      windowSeconds: 10,
      baselineSeconds: 300,
      warmupSeconds: 60,
      minMessages: 6,
      multiplier: 3,
      keywords: [],
    },
    audio: { enabled: true, baselineSeconds: 120, thresholdDb: 10 },
    viewerClips: { enabled: true },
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
    tiktok: { enabled: false, privacy: "SELF_ONLY", maxPerHour: 4, title: "{title} #стрим #{channel}" },
  },
  select: { enabled: true, roundMinutes: 10, bestPerRound: 2, minScore: 4, publishScore: 7 },
  ai: { enabled: false, engine: "builtin", url: "http://127.0.0.1:1234/v1", model: "qwen2.5-7b-instruct" },
  storage: { archiveGb: 50, sourceDays: 7 },
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function merge<T>(base: T, override: unknown): T {
  if (isObject(base) && !isObject(override)) return base;
  if (!isObject(base) || !isObject(override)) {
    return (override === undefined ? base : override) as T;
  }
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(override)) {
    result[key] = merge((base as Record<string, unknown>)[key], value);
  }
  return result as T;
}

// Pages of a channel, not its name: youtube.com/@name/live, twitch.tv/name/videos.
const CHANNEL_PAGES = new Set(["live", "videos", "streams", "featured", "about", "clips", "shorts", "schedule"]);

export function channelName(channel: ChannelConfig): string {
  if (channel.name) return channel.name;
  const url = new URL(channel.url);
  const parts = url.pathname.split("/").filter(Boolean);
  while (parts.length > 1 && CHANNEL_PAGES.has(parts.at(-1)!.toLowerCase())) parts.pop();
  // A single stream has its id in the query: youtube.com/watch?v=...
  const last = url.searchParams.get("v") || parts.pop()?.replace(/^@/, "");
  return (last || url.hostname).replace(/[^\w.-]/g, "_");
}

// A name none of `taken` has: twitch.tv/foo and kick.com/foo are both "foo",
// so the later one gets its site added.
export function uniqueChannelName(taken: Iterable<string>, channel: ChannelConfig): string {
  // Windows folders are case-insensitive: "Foo" and "foo" would share one.
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  const name = channelName(channel);
  if (!used.has(name.toLowerCase())) return name;
  const host = new URL(channel.url).hostname;
  const site = (host.split(".").at(-2) ?? host).replace(/[^\w-]/g, "_");
  let unique = `${name}_${site}`;
  for (let n = 2; used.has(unique.toLowerCase()); n++) unique = `${name}_${site}${n}`;
  return unique;
}

export function twitchLogin(channel: ChannelConfig): string | null {
  const url = new URL(channel.url);
  if (!/(^|\.)twitch\.tv$/.test(url.hostname)) return null;
  return url.pathname.split("/").filter(Boolean)[0]?.toLowerCase() ?? null;
}

// What identifies a channel: its Twitch login, or the page without letter
// case, "www."/"m." and channel-page suffixes. A watch link keeps its video id.
function channelKey(url: string): string {
  const login = twitchLogin({ url });
  if (login) return `twitch.tv/${login}`;
  const parsed = new URL(url);
  const host = parsed.hostname.replace(/^(www|m)\./, "");
  const parts = parsed.pathname.toLowerCase().split("/").filter(Boolean);
  while (parts.length > 1 && CHANNEL_PAGES.has(parts.at(-1)!)) parts.pop();
  return `${host}/${parts.join("/")}?v=${parsed.searchParams.get("v") ?? ""}`;
}

// The same streamer's page, however the link was typed. The same login on
// another site is another channel.
export function sameChannel(a: string, b: string): boolean {
  try {
    return channelKey(a) === channelKey(b);
  } catch {
    return a === b;
  }
}

// The file is replaced whole, so closing the program mid-write can't leave it
// empty. Antivirus on Windows may hold the target and fail the rename: then
// write in place rather than lose the save.
export function writeFileAtomic(file: string, data: string) {
  const temp = `${file}.tmp`;
  try {
    writeFileSync(temp, data);
    renameSync(temp, file);
  } catch (error) {
    rmSync(temp, { force: true });
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES") throw error;
    writeFileSync(file, data);
  }
}

export const configFile = path.join(root, "clipper.config.json");

export function loadConfig(file = configFile): Config {
  if (!existsSync(file)) {
    copyFileSync(path.join(root, "clipper.config.example.json"), file);
  }
  // Notepad saves UTF-8 with a byte-order mark, which JSON.parse rejects.
  const text = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = (error as Error).message;
    const slashes = /escape/i.test(reason)
      ? " Частая причина: в пути к папке обратная косая черта должна быть двойной (D:\\\\clips) или заменена на обычную (D:/clips)."
      : "";
    throw new Error(
      `Не получилось прочитать файл настроек ${file}: в нём ошибка (${reason}).${slashes} ` +
        "Откройте файл в Блокноте и поправьте это место; чтобы начать заново, переименуйте файл, и программа создаст новый.",
    );
  }
  return normalizeConfig(parsed);
}

export function saveConfig(config: Config, file = configFile) {
  writeFileAtomic(file, JSON.stringify(config, null, 2) + "\n");
}

// What whisper.cpp 1.5.5 (the version installed) can run.
export const WHISPER_MODELS = ["base", "small", "medium", "large-v3"] as const;
export const LANGUAGES = ["ru", "uk", "en", "auto"] as const;

const num = (v: unknown, fallback: number, min: number, max: number) => {
  // An empty box means "not set", not 0 (which is what Number("") gives).
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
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
  const c = merge(defaults, migrate(input));
  const d = defaults;
  const urls: string[] = [];
  const names = new Set<string>();
  const config: Config = {
    version: d.version,
    channels: (Array.isArray(c.channels) ? c.channels : [])
      .filter((ch): ch is ChannelConfig => isObject(ch) && typeof ch.url === "string" && validChannelUrl(ch.url))
      .filter((ch) => {
        const fresh = !urls.some((url) => sameChannel(url, ch.url));
        urls.push(ch.url);
        return fresh;
      })
      .map((ch) => {
        const out: ChannelConfig = { url: ch.url };
        const name = safeName(ch.name);
        if (name) out.name = name;
        if (ch.paused === true) out.paused = true;
        const settings = normalizeChannelSettings(ch.settings);
        if (Object.keys(settings).length) out.settings = settings;
        // The name is a folder and file name, so two streamers can't share one.
        if (names.has(channelName(out).toLowerCase())) out.name = uniqueChannelName(names, out);
        names.add(channelName(out).toLowerCase());
        return out;
      }),
    workDir: str(c.workDir, d.workDir),
    panelPort: num(c.panelPort, d.panelPort, 1024, 65535),
    quality: str(c.quality, d.quality, 100),
    segmentSeconds: num(c.segmentSeconds, d.segmentSeconds, 1, 10),
    bufferMinutes: num(c.bufferMinutes, d.bufferMinutes, 2, 60),
    telegram: telegramUrl(c.telegram),
    clip: {
      preRollSeconds: num(c.clip.preRollSeconds, d.clip.preRollSeconds, 3, 120),
      postRollSeconds: num(c.clip.postRollSeconds, d.clip.postRollSeconds, 0, 60),
      maxSeconds: num(c.clip.maxSeconds, d.clip.maxSeconds, 10, 180),
      minSeconds: Math.min(num(c.clip.minSeconds, d.clip.minSeconds, 5, 60), num(c.clip.maxSeconds, d.clip.maxSeconds, 10, 180)),
      layout: oneOf(c.clip.layout, ["auto", "blur", "image", "fidget"], d.clip.layout),
      fidget: oneOf(c.clip.fidget, FIDGET_STYLES, d.clip.fidget),
      image: imageName(c.clip.image),
      title: bool(c.clip.title, d.clip.title),
      titleText: str(c.clip.titleText, d.clip.titleText, 60).trim(),
      titleAnimation: bool(c.clip.titleAnimation, d.clip.titleAnimation),
      titleStyle: oneOf(c.clip.titleStyle, ["plate", "duo", "yellow"], d.clip.titleStyle),
      watermark: bool(c.clip.watermark, d.clip.watermark),
      webcamZoom: num(c.clip.webcamZoom, d.clip.webcamZoom, 1, 3),
      banner: imageName(c.clip.banner),
      bannerSeconds: num(c.clip.bannerSeconds, d.clip.bannerSeconds, 1, 10),
      smartCut: bool(c.clip.smartCut, d.clip.smartCut),
      punchIn: bool(c.clip.punchIn, d.clip.punchIn),
      focus: {
        laugh: num(c.clip.focus?.laugh, d.clip.focus.laugh, 0, 10),
        chat: num(c.clip.focus?.chat, d.clip.focus.chat, 0, 10),
        shouts: num(c.clip.focus?.shouts, d.clip.focus.shouts, 0, 10),
        exclamations: num(c.clip.focus?.exclamations, d.clip.focus.exclamations, 0, 10),
        hits: num(c.clip.focus?.hits, d.clip.focus.hits, 0, 10),
        loudness: num(c.clip.focus?.loudness, d.clip.focus.loudness, 0, 10),
      },
    },
    subtitles: {
      enabled: bool(c.subtitles.enabled, d.subtitles.enabled),
      highlight: bool(c.subtitles.highlight, d.subtitles.highlight),
      censor: bool(c.subtitles.censor, d.subtitles.censor),
      model: oneOf(c.subtitles.model, WHISPER_MODELS, d.subtitles.model as (typeof WHISPER_MODELS)[number]),
      language: oneOf(c.subtitles.language, LANGUAGES, d.subtitles.language as (typeof LANGUAGES)[number]),
      font: str(c.subtitles.font, d.subtitles.font, 100),
      fontSize: num(c.subtitles.fontSize, d.subtitles.fontSize, 30, 160),
    },
    detector: {
      cooldownSeconds: num(c.detector.cooldownSeconds, d.detector.cooldownSeconds, 10, 3600),
      sustainSeconds: num(c.detector.sustainSeconds, d.detector.sustainSeconds, 0, 30),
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
      viewerClips: { enabled: bool(c.detector.viewerClips.enabled, d.detector.viewerClips.enabled) },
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
      tiktok: {
        enabled: bool(c.publish.tiktok.enabled, d.publish.tiktok.enabled),
        privacy: oneOf(c.publish.tiktok.privacy, TIKTOK_PRIVACY, d.publish.tiktok.privacy),
        maxPerHour: num(c.publish.tiktok.maxPerHour, d.publish.tiktok.maxPerHour, 1, 20),
        title: str(c.publish.tiktok.title, d.publish.tiktok.title, 2200),
      },
    },
    select: {
      enabled: bool(c.select.enabled, d.select.enabled),
      roundMinutes: num(c.select.roundMinutes, d.select.roundMinutes, 2, 60),
      bestPerRound: num(c.select.bestPerRound, d.select.bestPerRound, 1, 10),
      minScore: num(c.select.minScore, d.select.minScore, 0, 10),
      publishScore: num(c.select.publishScore, d.select.publishScore, 0, 10),
    },
    ai: {
      enabled: bool(c.ai.enabled, d.ai.enabled),
      engine: oneOf(c.ai.engine, ["builtin", "lmstudio"], d.ai.engine),
      url: aiUrl(c.ai.url) ?? d.ai.url,
      model: str(c.ai.model, d.ai.model, 200).trim() || d.ai.model,
    },
    storage: {
      archiveGb: num(c.storage.archiveGb, d.storage.archiveGb, 1, 2000),
      sourceDays: num(c.storage.sourceDays, d.storage.sourceDays, 0, 365),
    },
  };
  // Recording must keep a whole clip, with a minute to spare.
  const longest = [config, ...config.channels.map((ch) => channelConfig(config, ch))].map(
    ({ clip }) => Math.max(clip.preRollSeconds + clip.postRollSeconds, clip.maxSeconds),
  );
  config.bufferMinutes = Math.max(config.bufferMinutes, Math.ceil(Math.max(...longest) / 60) + 1);
  // A viewer's clip is first seen up to ten minutes after it was made (see
  // listViewerClips), then a minute passes until the next look, and the clip
  // of its moment starts before it: all of that must still be on disk.
  const viewerClips = config.channels.some((ch) => twitchLogin(ch) && channelConfig(config, ch).detector.viewerClips.enabled);
  if (viewerClips) config.bufferMinutes = Math.max(config.bufferMinutes, 13);
  return config;
}

// Letters, digits and a few separators only: the name ends up in clip file
// names and ffmpeg filter arguments.
function safeName(v: unknown) {
  const name = str(v, "", 60).replace(/[^\p{L}\p{N} _.-]/gu, "_").trim();
  return /^\.*$/.test(name) ? "" : name;
}

const aiUrl = (v: unknown) => {
  let url = typeof v === "string" ? v.trim().replace(/\/+$/, "") : "";
  if (url && !/^[a-z][\w+.-]*:\/\//i.test(url)) url = `http://${url}`;
  return /^https?:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(url) ? url : null;
};

// Saved configs move to the current defaults where they still hold an old
// default; anything the user changed stays.
//  v1 → v2: 25 s before and 10 s after a moment and 10 s clips were too little
//           for a story.
//  v2 → v3: at least 15 (or 25 in the example file) chat messages per window
//           kept small streams from ever triggering; the multiplier over the
//           channel's usual rate is what matters, the floor only guards dead chats.
function migrate(input: unknown): unknown {
  const version = isObject(input) && typeof input.version === "number" ? input.version : 1;
  if (!isObject(input) || version >= 3) return input;
  const steps: { path: string[]; from: number[]; to: number; since: number }[] = [
    { path: ["clip", "preRollSeconds"], from: [25], to: 45, since: 2 },
    { path: ["clip", "postRollSeconds"], from: [10], to: 20, since: 2 },
    { path: ["clip", "minSeconds"], from: [10], to: 15, since: 2 },
    { path: ["detector", "chat", "minMessages"], from: [15, 25], to: 6, since: 3 },
  ];
  const apply = (obj: Record<string, unknown>) => {
    const out = structuredClone(obj);
    for (const step of steps) {
      if (version >= step.since) continue;
      let node: unknown = out;
      for (const key of step.path.slice(0, -1)) node = isObject(node) ? node[key] : undefined;
      const last = step.path.at(-1)!;
      if (isObject(node) && step.from.includes(node[last] as number)) node[last] = step.to;
    }
    return out;
  };
  const migrated = apply(input);
  if (Array.isArray(migrated.channels)) {
    migrated.channels = migrated.channels.map((ch) =>
      isObject(ch) && isObject(ch.settings) ? { ...ch, settings: apply(ch.settings) } : ch,
    );
  }
  return migrated;
}

// Only Telegram links, since the panel opens it in a new tab. "@name" and
// "t.me/name" are completed to a full link.
const telegramUrl = (v: unknown) => {
  let url = typeof v === "string" ? v.trim() : "";
  if (/^@\w{3,64}$/.test(url)) url = `https://t.me/${url.slice(1)}`;
  else if (/^(t\.me|telegram\.me)\//.test(url)) url = `https://${url}`;
  return /^https:\/\/(t\.me|telegram\.me)\/[\w+/?=&%.-]{1,200}$/.test(url) ? url : "";
};

// Uploaded images are only ever looked up by a bare file name.
const imageName = (v: unknown) =>
  typeof v === "string" && /^[\w-][\w.-]{0,99}$/.test(v) ? v : "";

const getPath = (obj: unknown, key: string) =>
  key.split(".").reduce<unknown>((o, k) => (isObject(o) ? o[k] : undefined), obj);
const setPath = (obj: Record<string, unknown>, key: string, value: unknown) => {
  const keys = key.split(".");
  const last = keys.pop()!;
  let o = obj;
  for (const k of keys) o = (o[k] ??= {}) as Record<string, unknown>;
  o[last] = value;
};

// Keeps only the per-streamer keys that were given, clamped like the
// common settings.
export function normalizeChannelSettings(input: unknown): ChannelSettings {
  if (!isObject(input)) return {};
  // The current version, so the old-config migration doesn't rewrite overrides.
  const clean = normalizeConfig({ version: defaults.version, clip: input.clip, subtitles: input.subtitles, detector: input.detector });
  const out: Record<string, unknown> = {};
  for (const key of CHANNEL_SETTINGS) {
    if (getPath(input, key) !== undefined) setPath(out, key, getPath(clean, key));
  }
  return out as ChannelSettings;
}

// The settings a channel's clips are made with.
export function channelConfig(config: Config, channel: ChannelConfig | undefined): Config {
  if (!channel?.settings) return config;
  const merged = merge(config, channel.settings);
  // The channel's own max can be below the common min, or the other way round.
  const { minSeconds, maxSeconds } = merged.clip;
  return { ...merged, clip: { ...merged.clip, minSeconds: Math.min(minSeconds, maxSeconds) } };
}

export const imagesDir = (config: Config) => path.resolve(root, config.workDir, "images");
