// Turns a raw stretch of stream into something people watch to the end:
// finds the peak of the moment from chat, sound and speech, starts the clip
// shortly before it, ends once the reaction dies down, drops dead air, and
// names the clip after what made the moment.
import type { Caption } from "@remotion/captions";
import { momentTitle, type Sentence, sentences } from "./subtitles.ts";

// All times are in ms from the start of the recorded window.
export type ChatLine = { atMs: number; text: string };
export type Loudness = { atMs: number; db: number };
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
};

const MOODS: Record<Mood, RegExp> = {
  laugh: /(ах){2,}|(ха){2,}|хах|аха|ору|смешн|кек|lol|lul|kekw|xd|😂|🤣/i,
  hype: /pog|вау|wow|имба|клатч|clutch|красав|легенд|\bgg\b|(^|\s)гг(\s|$)|сильн|топ|ez|изи|🔥|💪/i,
  fail: /(^|\s)f(\s|$)|rip|рип|кринж|cringe|позор|провал|ауч|sadge|pepehands|💀|😭/i,
  shock: /\?{2,}|wtf|омг|omg|o_o|чт[оё]\s*$|капец|жесть|офиг|обалд|😱|monka/i,
};

// Words that carry emotion in a streamer's line.
const EXCITED =
  /^(блин|блять|бля|капец|жесть|вау|офигеть|обалдеть|нет|да|ахаха|ахах|хаха|стоп|подожди|чего|что|как|серьёзно|серьезно|невозможно|ужас|кошмар|ура|давай|го|бежим|беги|помогите|мама|господи|боже|пиздец|ебать|охренеть|нифига|лол|имба|клатч|победа|проиграл|умер|убили|сдох)$/i;
const FILLER = /^(ну|да|так|это|вот|короче|типа|ага|угу|ладно|окей|ок|а|и)$/i;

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

// Per second: how much is going on. Chat reacts a few seconds after what
// caused it, so chat is moved back by its usual lag.
export function interestCurve(opts: { windowMs: number; captions: Caption[]; chat: ChatLine[]; loudness: Loudness[] }) {
  const n = Math.max(1, Math.ceil(opts.windowMs / 1000));
  const chat = new Array<number>(n).fill(0);
  const CHAT_LAG = 3;
  for (const line of opts.chat) {
    const i = Math.floor(line.atMs / 1000) - CHAT_LAG;
    if (i < 0 || i >= n) continue;
    const reaction = Object.values(MOODS).some((re) => re.test(line.text));
    chat[i] += reaction ? 1.5 : 1;
  }
  const chatUsual = median(chat) + 1;

  const loud = new Array<number>(n).fill(NaN);
  for (const l of opts.loudness) {
    const i = Math.floor(l.atMs / 1000);
    if (i >= 0 && i < n) loud[i] = l.db;
  }
  // Segments are a couple of seconds long: fill the seconds between them.
  for (let i = 0, last = NaN; i < n; i++) loud[i] = Number.isFinite(loud[i]) ? (last = loud[i]) : last;
  const loudUsual = median(loud);

  const speech = new Array<number>(n).fill(0);
  for (const word of opts.captions) {
    const i = Math.floor(word.startMs / 1000);
    if (i < 0 || i >= n) continue;
    const text = word.text.trim();
    if (/[!?]/.test(text)) speech[i] += 0.4;
    if (EXCITED.test(clean(text))) speech[i] += 0.3;
    if (text.length > 2 && text === text.toUpperCase() && /\p{L}/u.test(text)) speech[i] += 0.3;
  }

  const raw = chat.map(
    (c, i) => c / chatUsual + (Number.isFinite(loud[i]) ? Math.max(0, loud[i] - loudUsual) / 4 : 0) + speech[i],
  );
  return { curve: smooth(raw, 1), loud, loudUsual, chat, chatUsual };
}

export function planEdit(opts: {
  windowMs: number;
  // The trigger, as the detector saw it.
  atMs: number;
  captions: Caption[];
  chat: ChatLine[];
  loudness: Loudness[];
  maxSeconds: number;
  smart: boolean;
}): EditPlan {
  const { windowMs, captions } = opts;
  const { curve, loud, loudUsual, chat, chatUsual } = interestCurve(opts);
  const n = curve.length;

  // The peak: the most intense second from a little before the trigger on.
  const lo = Math.max(0, Math.floor(opts.atMs / 1000) - 8);
  let peak = Math.min(n - 1, Math.max(0, Math.floor(opts.atMs / 1000)));
  for (let i = lo; i < n; i++) if (curve[i] > curve[peak]) peak = i;
  const peakMs = peak * 1000 + 500;
  const usual = median(curve) || 0.1;
  const score = Math.round((curve[peak] / usual) * 10) / 10;
  const mood = chatMood(opts.chat, peakMs - 2000, peakMs + 12_000);

  if (!opts.smart) return { startMs: 0, endMs: windowMs, peakMs, keep: [[0, windowMs]], mood, score };

  // Start: a phrase beginning 6-18 s before the peak, closest to 10 s, so
  // the viewer gets just enough setup.
  const phrases = sentences(captions);
  const target = peakMs - 10_000;
  const starts = phrases.map((s) => s.startMs).filter((ms) => ms >= peakMs - 18_000 && ms <= peakMs - 6_000);
  let startMs = starts.length
    ? starts.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a)) - 250
    : target;
  const cutWord = captions.find((w) => w.startMs <= startMs && w.endMs >= startMs);
  if (cutWord) startMs = cutWord.startMs - 250;
  startMs = Math.max(0, startMs);

  // End: once the reaction has calmed down for 2 s, after the line being said.
  let endMs = windowMs;
  for (let i = peak + 3; i < n - 1; i++) {
    if (curve[i] < curve[peak] * 0.35 && curve[i + 1] < curve[peak] * 0.35) {
      endMs = (i + 1) * 1000 + 500;
      break;
    }
  }
  const phraseAtEnd = phrases.find((s) => s.startMs < endMs && s.endMs > endMs);
  if (phraseAtEnd) endMs = phraseAtEnd.endMs + 400;
  endMs = Math.min(windowMs, endMs, startMs + opts.maxSeconds * 1000);
  // Too short to make sense of: give it room on both sides.
  if (endMs - startMs < 12_000) {
    endMs = Math.min(windowMs, startMs + 12_000);
    startMs = Math.max(0, endMs - 12_000);
  }

  // Dead air: over 2 s with nobody talking, a quiet stream and a quiet chat.
  // Only when there is speech to go by, and never right around the peak.
  const keep: [number, number][] = [];
  let from = startMs;
  if (captions.length) {
    const words = captions.filter((w) => w.endMs > startMs && w.startMs < endMs);
    const marks = [startMs, ...words.flatMap((w) => [w.startMs, w.endMs]), endMs].sort((a, b) => a - b);
    for (let i = 0; i < marks.length - 1; i++) {
      let [a, b] = [marks[i], marks[i + 1]];
      if (words.some((w) => w.startMs < b && w.endMs > a)) continue;
      // The run-up to the peak stays whole.
      if (b > peakMs - 3000 && a < peakMs + 3000) {
        if (a < peakMs - 3000) b = peakMs - 3000;
        else if (b > peakMs + 3000) a = peakMs + 3000;
        else continue;
      }
      if (b - a < 2000) continue;
      let quiet = true;
      for (let s = Math.floor(a / 1000); s < Math.ceil(b / 1000); s++) {
        if ((chat[s] ?? 0) > chatUsual || loud[s] > loudUsual + 2) quiet = false;
      }
      if (!quiet) continue;
      // Keep a breath on both sides so it doesn't feel chopped.
      keep.push([from, a + 250]);
      from = b - 250;
    }
  }
  keep.push([from, endMs]);
  return { startMs, endMs, peakMs, keep: keep.filter(([a, b]) => b - a > 300), mood, score };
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

const MOOD_TITLES: Record<Mood, string[]> = {
  laugh: ["ЧАТ УМЕР СО СМЕХУ", "Я НЕ МОГУ, ЭТО СЛИШКОМ СМЕШНО"],
  hype: ["ЭТО БЫЛО ЛЕГЕНДАРНО", "ЧАТ НЕ ПОВЕРИЛ ГЛАЗАМ"],
  fail: ["ПОЛНЫЙ ПРОВАЛ", "ЭТО БЫЛО БОЛЬНО"],
  shock: ["ЧТО ЭТО БЫЛО?!", "ВЕСЬ ЧАТ В ШОКЕ"],
};

function fit(text: string, maxChars = 30) {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const kept: string[] = [];
  for (const word of words.slice(0, 7)) {
    if (kept.length && [...kept, word].join(" ").length > maxChars) break;
    kept.push(word);
  }
  const short = kept.join(" ").replace(/[.,;:—-]+$/, "");
  return (kept.length < words.length ? `${short}...` : short).toUpperCase();
}

// What chat kept repeating at the peak, e.g. "КЛАТЧ" or "НЕЕТ".
export function chatCatchphrase(chat: ChatLine[], fromMs: number, toMs: number) {
  const counts = new Map<string, number>();
  for (const line of chat) {
    if (line.atMs < fromMs || line.atMs > toMs) continue;
    const text = line.text.trim().toLowerCase().replace(/(.)\1{2,}/gu, "$1$1");
    if (!/^[\p{L}\s!?]{3,24}$/u.test(text)) continue;
    counts.set(text, (counts.get(text) ?? 0) + 1);
  }
  const [best] = [...counts].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= 4 ? best[0].toUpperCase() : null;
}

// The line that made the moment: said just before the peak, loud, emotional,
// short, and followed by chat going off. Without one, what chat shouted.
export function storyTitle(opts: {
  captions: Caption[];
  chat: ChatLine[];
  loudness: Loudness[];
  peakMs: number;
  mood: Mood | null;
  windowMs: number;
}): { title: string | null; why: string } {
  const { loud, loudUsual, chat, chatUsual } = interestCurve(opts);
  let best: { s: Sentence; score: number } | null = null;
  for (const s of sentences(opts.captions)) {
    const words = s.text.split(/\s+/).map(clean).filter(Boolean);
    if (words.length < 2) continue;
    if (s.endMs < opts.peakMs - 15_000 || s.startMs > opts.peakMs + 5_000) continue;
    let score = 0;
    // Before the peak is the cause; after it, the reaction.
    const distance = s.endMs <= opts.peakMs ? (opts.peakMs - s.endMs) / 1000 : (s.startMs - opts.peakMs) / 700;
    score -= Math.max(0, distance) / 4;
    // Chat going off in the seconds after the line (chat lag is built in).
    let after = 0;
    for (let i = Math.floor(s.endMs / 1000) - 1; i <= Math.floor(s.endMs / 1000) + 4; i++) after += chat[i] ?? 0;
    score += Math.min(4, after / 6 / chatUsual);
    let db = -Infinity;
    for (let i = Math.floor(s.startMs / 1000); i <= Math.floor(s.endMs / 1000); i++) if (loud[i] > db) db = loud[i];
    if (Number.isFinite(db)) score += Math.min(3, Math.max(0, db - loudUsual) / 4);
    score += Math.min(3, words.filter((w) => EXCITED.test(w)).length * 1.5);
    if (/!/.test(s.text)) score += 1.5;
    if (/\?/.test(s.text)) score += 1;
    if (words.some((w, i) => w.length > 1 && w === words[i + 1])) score += 1;
    if (words.length >= 3 && words.length <= 8) score += 2;
    if (words.length > 12) score -= 2;
    if (words.every((w) => FILLER.test(w))) score -= 4;
    if (!best || score > best.score) best = { s, score };
  }
  if (best && best.score >= 2) return { title: fit(best.s.text), why: "самая яркая фраза стримера в момент" };
  const phrase = chatCatchphrase(opts.chat, opts.peakMs - 2000, opts.peakMs + 12_000);
  if (phrase) return { title: fit(`ЧАТ: «${phrase}»`), why: "так отреагировал чат" };
  if (opts.mood) {
    const options = MOOD_TITLES[opts.mood];
    return { title: options[Math.floor(opts.peakMs / 1000) % options.length], why: "по настроению чата" };
  }
  const nearest = momentTitle(opts.captions, opts.peakMs);
  return { title: nearest, why: nearest ? "фраза рядом с моментом" : "в момент никто не говорил" };
}

// With an OpenAI key in .env, a language model reads what was said and what
// chat wrote and names the moment like a clip channel would.
export async function aiTitle(opts: {
  captions: Caption[];
  chat: ChatLine[];
  peakMs: number;
  language: string;
}): Promise<string | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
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
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20_000),
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.7,
      messages: [
        {
          role: "system",
          content:
            "Ты редактор канала с нарезками стримов. По расшифровке речи стримера (время относительно пика момента) и сообщениям чата придумай заголовок клипа: 2-6 слов, до 30 символов, интригующий, передаёт суть самого яркого момента, без кавычек, хэштегов и эмодзи. " +
            `Язык: ${opts.language === "auto" ? "язык стримера" : opts.language}. Ответь только заголовком.`,
        },
        { role: "user", content: `Речь стримера:\n${said || "(нет речи)"}\n\nЧат:\n${chat || "(чат молчал)"}` },
      ],
    }),
  });
  if (!response.ok) throw new Error(`OpenAI ответил ${response.status}`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.replace(/["«»#]/g, "").trim();
  return text ? fit(text, 34) : null;
}
