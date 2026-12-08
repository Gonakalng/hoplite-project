// Turns a raw stretch of stream into something people watch to the end:
// scores every second by what the user asked to look for (laughter, chat,
// shouts, exclamations, shots and hits, loudness), cuts tightly around the
// best second, drops dead air, and names the clip from the streamer's words.
import type { Caption } from "@remotion/captions";
import { type Config, DEFAULT_FOCUS, type Focus } from "./config.ts";
import { chatCompletion } from "./llm.ts";
import { momentTitle, type Sentence, sentences } from "./subtitles.ts";

// All times are in ms from the start of the recorded window.
export type ChatLine = { atMs: number; text: string };
export type Loudness = { atMs: number; db: number };
// Non-speech marks Whisper hears: "(смеётся)", "[крики]", "*выстрел*".
export type Sound = { startMs: number; endMs: number; text: string };
// Loudness of the window's audio in short frames, from the speech track.
export type AudioFrames = { stepMs: number; db: number[] };
export type Mood = "laugh" | "hype" | "fail" | "shock";

export type EditPlan = {
  startMs: number;
  endMs: number;
  peakMs: number;
  // Parts of [startMs, endMs] to keep; the gaps between them are dead air.
  keep: [number, number][];
  mood: Mood | null;
  // How strong the peak is compared with the rest of the window.
  score: number;
  // What made the peak, strongest first, for the log.
  reasons: string[];
};

// \b and \w are ASCII-only: words are bounded with lookarounds instead.
const BEGIN = "(?<![\\p{L}\\p{N}])";
const END = "(?![\\p{L}\\p{N}])";
// Whole words only.
const words = (...alts: string[]) => `${BEGIN}(?:${alts.join("|")})${END}`;
// The start of a word: "красав" is "красавчик", "красавец".
const stems = (...alts: string[]) => `${BEGIN}(?:${alts.join("|")})`;
const moodRe = (...parts: string[]) => new RegExp(parts.join("|"), "iu");

export const MOODS: Record<Mood, RegExp> = {
  laugh: moodRe(
    // A run of "ха", "ах", "пх" with at least two "х", or hyphenated: "ха-ха".
    words("(?=[пахы]*х[пахы]*х)[пахы]{3,}", "(?:ха|ах)(?:-(?:ха|ах))+", "(?:ah|ha){2,}", "ору+", "кек[вw]?", "l[ou]l[sz]?", "(?:omega)?lulw?", "kekw", "x+d+"),
    stems("смешн"),
    "😂|🤣",
  ),
  hype: moodRe(
    words("pog(?:g+ers?|champ|u)?", "вау+", "wow+", "имба", "g{2,}(?:wp)?", "г{2,}(?:вп)?", "топ+", "e+z+", "из+и+"),
    stems("клатч", "clutch", "красав", "легенд", "сильн", "топов", "топчик"),
    "🔥|💪",
  ),
  fail: moodRe(words("f", "rip+", "рип+", "ау+ч+", "sadge", "pepehands"), stems("кринж", "cringe", "позор", "провал"), "💀|😭"),
  shock: moodRe(
    "\\?{2,}",
    "o_o",
    words("wtf+", "омг+", "omg+"),
    // "что" only as the last word of the line, alone it is a question.
    `${BEGIN}чт[оё]+(?=[?!]*\\s*$)`,
    stems("капец", "жесть", "офиг", "обалд", "monka"),
    "😱",
  ),
};
export const LAUGH_WORD = moodRe(
  "^(?:(?=[пахы-]*х[пахы-]*х)[пахы-]{3,}|(?:хи-?){2,}|(?:хе-?){2,}|пф+)$",
);
export const LAUGH_SOUND = moodRe(stems("смех", "смеёт", "смеет", "смеют", "смеял", "смеясь", "хохо", "хихи", "laugh"));
const SHOUT_SOUND = moodRe(stems("крик", "крич", "ор[её]т", "визг", "scream", "shout"));
const HIT_SOUND = moodRe(stems("выстрел", "стрельб", "взрыв", "удар", "gunshot", "explosion", "shot"), words("бах", "бум"));

// Words that carry emotion in a streamer's line.
export const EXCITED =
  /^(блин|блять|бля|сука|капец|жесть|вау|офигеть|обалдеть|нет|да|стоп|подожди|чего|что|как|серьёзно|серьезно|невозможно|ужас|кошмар|ура|давай|го|бежим|беги|помогите|мама|господи|боже|пиздец|ебать|охренеть|нифига|лол|имба|клатч|победа|проиграл|умер|убили|сдох|нахуй|хуйня)$/i;
// Openers and fillers that add nothing to a title.
const FILLER = /^(ну|да|так|это|вот|короче|типа|ага|угу|ладно|окей|ок|а|и|слушай|смотри|смотрите|блин|значит|в общем|кстати|просто)$/i;
const OPENERS = /^(я (вам |тебе )?так (скажу|понял|думаю)|я считаю|как бы|в общем|так сказать|честно говоря|если честно)\s*,?\s*/i;

const clean = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}-]/gu, "");

function median(values: number[]) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
}

function smooth(values: number[], radius: number) {
  return values.map((_, i) => {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(values.length - 1, i + radius); j++) {
      sum += values[j];
      n++;
    }
    return sum / n;
  });
}

export function chatMood(chat: ChatLine[], fromMs: number, toMs: number): Mood | null {
  const lines = chat.filter((c) => c.atMs >= fromMs && c.atMs <= toMs);
  if (lines.length < 3) return null;
  let best: { mood: Mood; count: number } | null = null;
  for (const mood of Object.keys(MOODS) as Mood[]) {
    const count = lines.filter((l) => MOODS[mood].test(l.text)).length;
    if (!best || count > best.count) best = { mood, count };
  }
  return best && best.count >= 3 && best.count >= lines.length * 0.2 ? best.mood : null;
}

// Loudness of 16-bit mono PCM in frames of `stepMs`, in dB.
export function pcmFrames(pcm: Int16Array, sampleRate: number, stepMs = 100): AudioFrames {
  const size = Math.max(1, Math.round((sampleRate * stepMs) / 1000));
  const db: number[] = [];
  for (let start = 0; start < pcm.length; start += size) {
    let sum = 0;
    const end = Math.min(pcm.length, start + size);
    for (let i = start; i < end; i++) sum += pcm[i] * pcm[i];
    const rms = Math.sqrt(sum / Math.max(1, end - start)) / 32768;
    db.push(rms > 0 ? 20 * Math.log10(rms) : -100);
  }
  return { stepMs, db };
}

type Inputs = {
  windowMs: number;
  captions: Caption[];
  chat: ChatLine[];
  loudness: Loudness[];
  sounds?: Sound[];
  audio?: AudioFrames | null;
  focus?: Focus;
};

const KINDS = ["laugh", "chat", "shouts", "exclamations", "hits", "loudness"] as const;
const KIND_NAMES: Record<(typeof KINDS)[number], string> = {
  laugh: "смех",
  chat: "чат",
  shouts: "крики",
  exclamations: "восклицания",
  hits: "выстрелы и удары",
  loudness: "громкость",
};

// Per second: how much of each kind of moment there is, and the weighted sum.
// Chat reacts a few seconds after what caused it, so chat is moved back by
// its usual lag.
export function interestCurve(opts: Inputs) {
  const n = Math.max(1, Math.ceil(opts.windowMs / 1000));
  const focus = opts.focus ?? DEFAULT_FOCUS;
  const zero = () => new Array<number>(n).fill(0);
  const parts = { laugh: zero(), chat: zero(), shouts: zero(), exclamations: zero(), hits: zero(), loudness: zero() };
  const at = (ms: number) => Math.floor(ms / 1000);
  const add = (kind: keyof typeof parts, ms: number, value: number) => {
    const i = at(ms);
    if (i >= 0 && i < n) parts[kind][i] += value;
  };

  const CHAT_LAG = 3000;
  const chatCount = zero();
  for (const line of opts.chat) {
    const i = at(line.atMs - CHAT_LAG);
    if (i < 0 || i >= n) continue;
    chatCount[i]++;
  }
  const chatUsual = median(chatCount) + 1;
  const chatLaugh = zero();
  for (const line of opts.chat) {
    const i = at(line.atMs - CHAT_LAG);
    if (i >= 0 && i < n && MOODS.laugh.test(line.text)) chatLaugh[i]++;
  }
  for (let i = 0; i < n; i++) {
    parts.chat[i] = Math.min(4, Math.max(0, chatCount[i] / chatUsual - 1));
    parts.laugh[i] += Math.min(3, chatLaugh[i] / chatUsual);
  }

  // Loudness: the window's own audio when there is one, else the stream's
  // per-segment loudness.
  const loud = new Array<number>(n).fill(NaN);
  if (opts.audio?.db.length) {
    const per = Math.round(1000 / opts.audio.stepMs);
    for (let i = 0; i < n; i++) {
      const frames = opts.audio.db.slice(i * per, (i + 1) * per);
      if (frames.length) loud[i] = 10 * Math.log10(frames.reduce((s, d) => s + 10 ** (d / 10), 0) / frames.length);
    }
  } else {
    for (const l of opts.loudness) {
      const i = at(l.atMs);
      if (i >= 0 && i < n) loud[i] = l.db;
    }
    for (let i = 0, last = NaN; i < n; i++) loud[i] = Number.isFinite(loud[i]) ? (last = loud[i]) : last;
  }
  const loudUsual = median(loud);
  for (let i = 0; i < n; i++) if (Number.isFinite(loud[i])) parts.loudness[i] = Math.min(4, Math.max(0, loud[i] - loudUsual - 3) / 4);

  // Shots and hits: a sudden jump in loudness. Shouts: loud for half a
  // second or more.
  if (opts.audio?.db.length) {
    const { db, stepMs } = opts.audio;
    const usual = median(db);
    let run = 0;
    for (let k = 0; k < db.length; k++) {
      const before = Math.min(...db.slice(Math.max(0, k - 4), k), Infinity);
      // A hit dies away within a few frames; speech after a pause goes on.
      const after = Math.max(...db.slice(k + 2, k + 5), -Infinity);
      if (k >= 2 && db[k] - db[k - 1] >= 10 && db[k] - before >= 14 && db[k] >= usual + 10 && db[k] - after >= 6) {
        add("hits", k * stepMs, 1.5);
        k += 2;
        run = 0;
        continue;
      }
      run = db[k] >= usual + 12 ? run + 1 : 0;
      if (run >= Math.round(500 / stepMs)) add("shouts", k * stepMs, stepMs / 300);
    }
    for (let i = 0; i < n; i++) {
      parts.hits[i] = Math.min(4, parts.hits[i]);
      parts.shouts[i] = Math.min(4, parts.shouts[i]);
    }
  }

  for (const s of opts.sounds ?? []) {
    for (let ms = s.startMs; ms < Math.max(s.endMs, s.startMs + 1); ms += 1000) {
      if (LAUGH_SOUND.test(s.text)) add("laugh", ms, 2);
      if (SHOUT_SOUND.test(s.text)) add("shouts", ms, 2);
      if (HIT_SOUND.test(s.text)) add("hits", ms, 2);
    }
  }

  for (const word of opts.captions) {
    const text = word.text.trim();
    const bare = clean(text);
    if (LAUGH_WORD.test(bare)) add("laugh", word.startMs, 1.5);
    if (/!/.test(text)) add("exclamations", word.startMs, 1);
    if (/\?!|!\?/.test(text)) add("exclamations", word.startMs, 0.5);
    if (EXCITED.test(bare)) add("exclamations", word.startMs, 0.6);
    if (text.length > 2 && text === text.toUpperCase() && /\p{L}/u.test(text)) add("shouts", word.startMs, 0.5);
  }
  for (let i = 0; i < n; i++) parts.exclamations[i] = Math.min(3, parts.exclamations[i]);

  const raw = Array.from({ length: n }, (_, i) => KINDS.reduce((sum, k) => sum + (focus[k] / 5) * parts[k][i], 0));
  return { curve: smooth(raw, 1), parts, loud, loudUsual, chatCount, chatUsual };
}

export function planEdit(
  opts: Inputs & {
    // The trigger, as the detector saw it.
    atMs: number;
    minSeconds?: number;
    maxSeconds: number;
    smart: boolean;
    // Start and end picked elsewhere (the language model); only pauses are cut.
    bounds?: [number, number];
  },
): EditPlan {
  const { windowMs, captions } = opts;
  const { curve, parts, loud, loudUsual, chatCount, chatUsual } = interestCurve(opts);
  const n = curve.length;

  // The peak: the most intense second from a little before the trigger on.
  const lo = Math.max(0, Math.floor(opts.atMs / 1000) - 10);
  let peak = Math.min(n - 1, Math.max(0, Math.floor(opts.atMs / 1000)));
  for (let i = lo; i < n; i++) if (curve[i] > curve[peak]) peak = i;
  const peakMs = peak * 1000 + 500;
  const usual = median(curve) || 0.1;
  const score = Math.round((curve[peak] / usual) * 10) / 10;
  const mood = chatMood(opts.chat, peakMs - 2000, peakMs + 12_000);
  const focus = opts.focus ?? DEFAULT_FOCUS;
  const reasons = KINDS.map((k) => {
    let v = 0;
    for (let i = Math.max(0, peak - 1); i <= Math.min(n - 1, peak + 1); i++) v += parts[k][i];
    return { k, v: v * focus[k] };
  })
    .filter((r) => r.v > 0.5)
    .sort((a, b) => b.v - a.v)
    .map((r) => KIND_NAMES[r.k]);

  // The peak is always followed by `after` ms of reaction inside the maximum
  // length; the setup before it gets the rest.
  const maxMs = Math.max(5, opts.maxSeconds) * 1000;
  const after = Math.min(8_000, Math.max(3_000, maxMs * 0.3));
  const room = Math.max(maxMs - after, maxMs / 2);

  if (!opts.smart && !opts.bounds) {
    if (windowMs <= maxMs) return { startMs: 0, endMs: windowMs, peakMs, keep: [[0, windowMs]], mood, score, reasons };
    const from = Math.min(Math.max(0, peakMs - room), windowMs - maxMs);
    return { startMs: from, endMs: from + maxMs, peakMs, keep: [[from, from + maxMs]], mood, score, reasons };
  }

  const minMs = Math.min(maxMs, Math.max(5, opts.minSeconds ?? 10) * 1000);
  const phrases = sentences(captions);
  let startMs: number;
  let endMs: number;
  if (opts.bounds) {
    // Chosen by the language model from what was said.
    [startMs, endMs] = opts.bounds;
    if (!opts.smart) return { startMs, endMs, peakMs, keep: [[startMs, endMs]], mood, score, reasons };
  } else {
    // Start: where the story begins. The first phrase after a pause 6-20 s
    // before the peak, closest to 10 s: a viewer who didn't watch the stream
    // needs the setup to get the payoff. With a short maximum length the setup
    // shrinks so that the peak and its reaction still fit.
    const lowest = Math.max(0, peakMs - room);
    const reach = Math.min(20_000, room - 200);
    const target = peakMs - Math.min(10_000, room);
    const starts = phrases
      .filter((s, i) => s.startMs >= peakMs - reach && s.startMs <= peakMs - Math.min(6_000, reach) && (i === 0 || s.startMs - phrases[i - 1].endMs > 700))
      .map((s) => s.startMs);
    startMs = starts.length ? starts.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a)) - 200 : target;
    const cutWord = captions.find((w) => w.startMs <= startMs && w.endMs >= startMs);
    if (cutWord) startMs = cutWord.startMs - 200 >= lowest ? cutWord.startMs - 200 : cutWord.endMs + 50;
    startMs = Math.max(lowest, startMs);

    // End: once the reaction has calmed down, after the line being said,
    // and on while the streamer keeps talking about it.
    endMs = windowMs;
    for (let i = peak + 2; i < n - 1; i++) {
      if (curve[i] < curve[peak] * 0.35 && curve[i + 1] < curve[peak] * 0.35) {
        endMs = i * 1000 + 800;
        break;
      }
    }
    const calm = endMs;
    for (const s of phrases) {
      if (s.startMs < endMs + 700 && s.endMs > endMs && s.endMs - calm < 10_000) endMs = s.endMs + 300;
    }
  }
  endMs = Math.min(windowMs, endMs, startMs + maxMs);
  // Too short to make sense of: more setup first, then more after.
  if (endMs - startMs < minMs) {
    startMs = Math.max(0, Math.min(startMs, endMs - minMs));
    endMs = Math.min(windowMs, Math.max(endMs, startMs + minMs));
  }

  // Dead air: over 1.2 s with nobody talking and nothing happening, never
  // right around the peak. Cutting it gives the quick jump cuts of clip
  // channels.
  const gaps: [number, number][] = [];
  if (captions.length) {
    const words = captions.filter((w) => w.endMs > startMs && w.startMs < endMs);
    const marks = [startMs, ...words.flatMap((w) => [w.startMs, w.endMs]), endMs].sort((a, b) => a - b);
    for (let i = 0; i < marks.length - 1; i++) {
      let [a, b] = [marks[i], marks[i + 1]];
      if (words.some((w) => w.startMs < b && w.endMs > a)) continue;
      if (b > peakMs - 2500 && a < peakMs + 2500) {
        if (a < peakMs - 2500) b = peakMs - 2500;
        else if (b > peakMs + 2500) a = peakMs + 2500;
        else continue;
      }
      if (b - a < 1200) continue;
      let quiet = true;
      for (let s = Math.floor(a / 1000); s < Math.ceil(b / 1000); s++) {
        if (chatCount[s] > chatUsual * 1.5 || loud[s] > loudUsual + 4 || parts.hits[s] > 0 || parts.laugh[s] > 0) quiet = false;
      }
      if (!quiet) continue;
      gaps.push([a, b]);
    }
  }
  const hasWord = (a: number, b: number) => captions.some((w) => w.endMs > a && w.startMs < b);
  const pieces = (cuts: [number, number][]) => {
    const out: [number, number][] = [];
    let from = startMs;
    for (const [a, b] of [...cuts].sort((x, y) => x[0] - y[0])) {
      out.push([from, a + 150]);
      from = b - 150;
    }
    out.push([from, endMs]);
    // A short scrap of nothing is dropped, a piece with a spoken word never.
    const kept = out.filter(([a, b]) => b - a > 300 || hasWord(a, b));
    return kept.length ? kept : [[startMs, endMs] as [number, number]];
  };
  const total = (list: [number, number][]) => list.reduce((sum, [a, b]) => sum + b - a, 0);
  // The longest pauses go first; one that would leave less than the minimum
  // length is cut only as far as that allows.
  let cuts: [number, number][] = [];
  for (const [a, b] of [...gaps].sort((x, y) => y[1] - y[0] - (x[1] - x[0]))) {
    const short = minMs - total(pieces([...cuts, [a, b]]));
    const gap: [number, number] = [a, short > 0 ? b - short : b];
    if (gap[1] - gap[0] >= 1200 && total(pieces([...cuts, gap])) >= minMs) cuts = [...cuts, gap];
  }
  return { startMs, endMs, peakMs, keep: pieces(cuts), mood, score, reasons };
}

// Where `ms` of the original lands once the gaps are cut out.
export function mapTime(keep: [number, number][], ms: number) {
  let out = 0;
  for (const [a, b] of keep) {
    if (ms <= a) return out;
    if (ms <= b) return out + (ms - a);
    out += b - a;
  }
  return out;
}

// A phrase as a title: no openers and fillers at the ends, no trailing commas.
function trimPhrase(text: string) {
  let t = text.replace(/\s+/g, " ").trim().replace(OPENERS, "");
  let words = t.split(" ").filter(Boolean);
  while (words.length > 1 && FILLER.test(clean(words[0]))) words = words.slice(1);
  while (words.length > 1 && FILLER.test(clean(words.at(-1)!))) words = words.slice(0, -1);
  t = words.join(" ").replace(/^[,.;:—-]+\s*/, "").replace(/[,;:—-]+$/, "");
  return t;
}

// Short candidates from a sentence: its clauses and neighbouring clause
// pairs, so "Я так скажу, хуйня, не отсылка, блять" offers "хуйня, не отсылка".
function candidates(s: Sentence) {
  const clauses = s.text.split(/(?<=[,;:—])\s+/).map((c) => c.trim()).filter(Boolean);
  const out = new Set<string>([s.text]);
  for (let i = 0; i < clauses.length; i++) {
    out.add(clauses[i]);
    if (i + 1 < clauses.length) out.add(`${clauses[i]} ${clauses[i + 1]}`);
    if (i + 2 < clauses.length) out.add(`${clauses[i]} ${clauses[i + 1]} ${clauses[i + 2]}`);
  }
  // A question or exclamation keeps its mark even when cut from the end.
  const mark = /[!?]+$/.exec(s.text.trim())?.[0] ?? "";
  return [...out].map((c) => {
    let t = trimPhrase(c);
    if (mark && !/[!?]$/.test(t) && s.text.trim().endsWith(c.trim())) t += mark;
    return t;
  });
}

// Up to about three lines at title size: long enough to say what happened.
const TITLE_CHARS = 44;

export function fit(text: string, maxChars = 30) {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const kept: string[] = [];
  for (const word of words.slice(0, 9)) {
    if (kept.length && [...kept, word].join(" ").replace(/[.,;:!?…—-]+$/, "").length > maxChars) break;
    kept.push(word);
  }
  // Never end on a dangling "не", "и", "в" before the ellipsis.
  while (kept.length > 2 && kept.length < words.length && kept.at(-1)!.replace(/\P{L}/gu, "").length <= 2) kept.pop();
  const short = kept.join(" ").replace(/[.,;:—-]+$/, "");
  return (kept.length < words.length ? `${short}...` : short).toUpperCase();
}

// The words that made the moment: a short, whole, emotional phrase the
// streamer said just before the peak, followed by chat going off. Only the
// streamer's own words: chat memes read as random text to someone who wasn't
// watching the stream.
export function storyTitle(opts: Inputs & { peakMs: number; mood: Mood | null }): { title: string | null; why: string } {
  const { loud, loudUsual, chatCount, chatUsual } = interestCurve(opts);
  let best: { text: string; score: number } | null = null;
  for (const s of sentences(opts.captions)) {
    if (s.endMs < opts.peakMs - 15_000 || s.startMs > opts.peakMs + 5_000) continue;
    let base = 0;
    // Before the peak is the cause; after it, the reaction.
    const distance = s.endMs <= opts.peakMs ? (opts.peakMs - s.endMs) / 1000 : (s.startMs - opts.peakMs) / 700;
    base -= Math.max(0, distance) / 4;
    let after = 0;
    for (let i = Math.floor(s.endMs / 1000) - 1; i <= Math.floor(s.endMs / 1000) + 4; i++) after += chatCount[i] ?? 0;
    base += Math.min(4, after / 6 / chatUsual);
    let db = -Infinity;
    for (let i = Math.floor(s.startMs / 1000); i <= Math.floor(s.endMs / 1000); i++) if (loud[i] > db) db = loud[i];
    if (Number.isFinite(db)) base += Math.min(3, Math.max(0, db - loudUsual) / 4);
    for (const text of candidates(s)) {
      const words = text.split(/\s+/).map(clean).filter(Boolean);
      if (words.length < 2 || text.length > TITLE_CHARS) continue;
      let score = base;
      score += Math.min(2, words.filter((w) => EXCITED.test(w)).length * 1);
      if (/!/.test(text)) score += 1;
      if (/\?/.test(text)) score += 1.5;
      if (words.some((w, i) => w.length > 1 && w === words[i + 1])) score += 0.5;
      // Words that tell what happened, not just how he felt about it.
      const content = words.filter((w) => w.length >= 4 && !FILLER.test(w) && !EXCITED.test(w) && !isSwear(w));
      score += Math.min(3.5, content.length * 0.8);
      // Four to eight words say what's going on and still read at a glance.
      score += words.length >= 4 && words.length <= 8 ? 2 : words.length === 3 ? 0.5 : words.length <= 2 ? -1.5 : -0.5;
      if (words.every((w) => FILLER.test(w))) score -= 4;
      if (!best || score > best.score) best = { text, score };
    }
  }
  if (best && best.score >= 1) return { title: fit(best.text, TITLE_CHARS), why: "самая яркая фраза стримера в момент" };
  const nearest = momentTitle(opts.captions, opts.peakMs, 9, TITLE_CHARS);
  if (nearest) return { title: nearest, why: "фраза стримера рядом с моментом" };
  // Nobody spoke (or speech wasn't recognised): a clip still needs a hook.
  return { title: MOOD_TITLES[opts.mood ?? "none"], why: "по реакции чата" };
}

const MOOD_TITLES: Record<Mood | "none", string> = {
  laugh: "ЧАТ ЛЁГ ОТ СМЕХА",
  hype: "ЭТО БЫЛО МОЩНО",
  fail: "НУ И ПРОВАЛ...",
  shock: "ЧАТ В ШОКЕ",
  none: "ЧТО ТУТ ПРОИЗОШЛО?!",
};

// Swear words, for "Закрывать мат": matched on the start of a word or on
// roots that turn up inside words ("нахуй", "заебал").
// Prefixes of "заебал", "нахер", "охерел"; not "с" ("себя") or "ре" ("ребята").
const SWEAR_PREFIX = "(?:на|за|по|вы|от|об|под|при|про|пере|раз|до|съ|у|вз|из|о|а)?";
const SWEAR = new RegExp(
  "(?:^|-)(?:бля(?![хш])|ебл|ебан|ебат|еби|ёб|ебу|ебн|сук[аио]|сучк|муда|мудак|пидор|пидр|залуп|шлюх|гандон|долбо|далба)" +
    // "бляха" is a belt buckle, "Херсон" and "херувим" start with "хер" too.
    `|(?:^|-)${SWEAR_PREFIX}(?:[её]б|говн|говен|говён|хер(?:н|ов|ач|ак|ил|ел|ан)|хер(?:ом|а|у|е|ы)?$|хул[ие]$|ху[ию])` +
    // "хую", "хуи" only at a word start: "плохую", "тихую" end the same way.
    "|ху[йеёя]|пизд|[ауоыи]еб|ъеб",
  "i",
);

export function isSwear(word: string) {
  const w = clean(word);
  // "страхуй", "психуй" are not swears.
  return w.length >= 3 && SWEAR.test(w) && !/страху|психу/.test(w);
}

// "блять" -> "б****", keeping punctuation.
export function maskSwears(text: string) {
  return text.replace(/[\p{L}-]+/gu, (w) => (isSwear(w) ? w[0] + "*".repeat(w.length - 1) : w));
}

// With the local model turned on or an OpenAI key in .env, a language model
// reads what was said and what chat wrote and names the moment like a clip
// channel would.
export async function aiTitle(opts: {
  captions: Caption[];
  chat: ChatLine[];
  peakMs: number;
  language: string;
  ai?: Config["ai"];
}): Promise<string | null> {
  const said = sentences(opts.captions)
    .map((s) => `[${Math.round((s.startMs - opts.peakMs) / 1000)} с] ${s.text}`)
    .join("\n")
    .slice(-3000);
  const chat = opts.chat
    .filter((c) => Math.abs(c.atMs - opts.peakMs) < 15_000)
    .map((c) => c.text)
    .slice(-80)
    .join("\n")
    .slice(-2000);
  const answer = await chatCompletion(
    opts.ai,
    [
      {
        role: "system",
        content:
          "Ты редактор канала с нарезками стримов. По расшифровке речи стримера (время относительно пика момента) и сообщениям чата придумай заголовок клипа: 2-6 слов, до 30 символов, интригующий, передаёт суть самого яркого момента, без кавычек, хэштегов и эмодзи. " +
          `Язык: ${opts.language === "auto" ? "язык стримера" : opts.language}. Ответь только заголовком.`,
      },
      { role: "user", content: `Речь стримера:\n${said || "(нет речи)"}\n\nЧат:\n${chat || "(чат молчал)"}` },
    ],
    { temperature: 0.7, timeoutMs: 120_000 },
  );
  const text = answer?.split("\n").find((line) => line.trim())?.replace(/["«»#*]/g, "").trim();
  return text ? fit(text, 34) : null;
}
