// How good a moment is, 0-10, so only the best ones become clips. Chat and
// loudness only say that something happened; what the streamer said says
// whether there is something to watch.
import type { Caption } from "@remotion/captions";
import type { Config } from "./config.ts";
import { chatCompletion } from "./llm.ts";
import { type ChatLine, chatMood, EXCITED, type EditPlan, fit, LAUGH_SOUND, LAUGH_WORD, type Sound } from "./story.ts";
import { sentences } from "./subtitles.ts";

export type Judgement = { score: number; why: string[] };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v * 10) / 10;
const word = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}-]/gu, "");

export function judgeMoment(opts: {
  plan: EditPlan;
  windowMs: number;
  captions: Caption[] | null;
  sounds: Sound[];
  chat: ChatLine[];
}): Judgement {
  const { plan, windowMs } = opts;
  const inClip = (ms: number) => ms >= plan.startMs && ms <= plan.endMs;
  const why: string[] = [];
  let score = 2;

  // The peak standing out from the rest of the window.
  const peak = clamp((plan.score - 1) * 1.2, 0, 3.5);
  score += peak;
  if (peak >= 1.5) why.push("яркий пик");

  // Chat answering the moment, compared with how it was going otherwise.
  const afterFrom = plan.peakMs - 2000;
  const afterTo = plan.peakMs + 15_000;
  const after = opts.chat.filter((c) => c.atMs >= afterFrom && c.atMs <= afterTo).length;
  const rest = opts.chat.length - after;
  const restSeconds = Math.max(10, (windowMs - (afterTo - afterFrom)) / 1000);
  const ratio = after / 17 / (rest / restSeconds + 0.2);
  const chatPart = clamp((ratio - 1) * 0.8, 0, 2.5);
  score += chatPart;
  if (chatPart >= 1) why.push("чат взорвался");
  const mood = chatMood(opts.chat, plan.peakMs - 2000, plan.peakMs + 12_000);
  if (mood) {
    score += 0.5;
    why.push({ laugh: "чат смеётся", hype: "чат в восторге", fail: "чат про провал", shock: "чат в шоке" }[mood]);
  }

  // The streamer: silence under loud game sound is not a clip. Null captions:
  // speech wasn't recognised, so it can't count for or against.
  if (!opts.captions) return { score: round(clamp(score, 0, 10)), why };
  const words = opts.captions.filter((c) => inClip(c.startMs) && word(c.text));
  if (words.length < 4) {
    score -= 2;
    why.push("стример молчит");
  } else {
    const excited = words.filter((c) => EXCITED.test(word(c.text))).length;
    score += Math.min(1.5, excited * 0.4);
    if (excited >= 2) why.push("эмоции в речи");
  }
  const laughs =
    words.some((c) => LAUGH_WORD.test(word(c.text))) ||
    opts.sounds.some((s) => inClip(s.startMs) && LAUGH_SOUND.test(s.text));
  if (laughs) {
    score += 1;
    why.push("стример смеётся");
  }
  return { score: round(clamp(score, 0, 10)), why };
}

// The model knows what was said, the rules only count signals: when both are
// there, the model weighs more.
export function combine(auto: Judgement, ai: { score: number; why: string } | null): Judgement {
  if (!ai) return auto;
  return { score: round(ai.score * 0.6 + auto.score * 0.4), why: [ai.why ? `нейросеть: ${ai.why}` : "нейросеть", ...auto.why] };
}

// Viewers clipping the moment themselves is the surest sign it was worth it,
// whatever the rules and the model made of it: one such clip is enough to
// lift a moment with nothing else going for it to the default passing score.
// Several viewers agreeing count for more.
const viewerBonus = (clips: number) => (clips <= 0 ? 0 : clips === 1 ? 2 : clips === 2 ? 2.5 : 3);
const viewerWhy = (clips: number) => (clips === 1 ? "зритель сделал клип" : `клипов зрителей: ${clips}`);

// `counted`: how many viewer clips the score already includes.
export function withViewers(judgement: Judgement, clips: number, counted = 0): Judgement {
  if (clips <= counted) return judgement;
  return {
    score: round(clamp(judgement.score + viewerBonus(clips) - viewerBonus(counted), 0, 10)),
    why: [viewerWhy(clips), ...judgement.why.filter((w) => w !== viewerWhy(counted))],
  };
}

export type Candidate = { id: string; score: number };

// Which of the collected moments to keep: the best few scored high enough.
export function pickBest<T extends Candidate>(candidates: T[], best: number, minScore: number) {
  const ranked = [...candidates].sort((a, b) => b.score - a.score);
  const keep = ranked.filter((c, i) => i < best && c.score >= minScore);
  return { keep, drop: ranked.filter((c) => !keep.includes(c)) };
}

export type AiEdit = { startMs: number; endMs: number; score: number; title: string | null; why: string };

// A comma left before a closing brace or bracket, a slip small models make;
// commas inside strings stay.
function withoutTrailingCommas(text: string) {
  let out = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      out += c;
      if (c === "\\" && i + 1 < text.length) out += text[++i];
      else if (c === '"') quoted = false;
    } else if (c === '"') {
      quoted = true;
      out += c;
    } else if (c !== "," || !/^\s*[}\]]/.test(text.slice(i + 1))) out += c;
  }
  return out;
}

// The first JSON object in a reply that parses, whatever text surrounds it
// (a fence, a polite closing with braces of its own).
function jsonObject(text: string): Record<string, unknown> | null {
  for (let from = text.indexOf("{"); from >= 0; from = text.indexOf("{", from + 1)) {
    let depth = 0;
    let quoted = false;
    for (let i = from; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === "\\") i++;
        else if (c === '"') quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        const candidate = text.slice(from, i + 1);
        // A bare comma decimal ("score": 8,5) is not JSON; read it as 8.5.
        const decimals = (s: string) => s.replace(/(:\s*)(\d+),(\d+)(?=\s*[,}])/g, "$1$2.$3");
        const trimmed = withoutTrailingCommas(candidate);
        for (const source of [candidate, decimals(candidate), trimmed, decimals(trimmed)]) {
          try {
            const value: unknown = JSON.parse(source);
            if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
          } catch {
            // Braces of ordinary text: look at the next one.
          }
        }
        break;
      }
    }
  }
  return null;
}

// A number as a model writes it: 8.5, "8,5", with `ratio` also "8/10" and
// "8 из 10", and without it a time as "0:19" (minutes:seconds).
function toNumber(value: unknown, ratio = false): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const time = !ratio && /^\s*(\d{1,3}):([0-5]\d)(?:[.,](\d+))?\s*$/.exec(value);
  if (time) return Number(time[1]) * 60 + Number(`${time[2]}.${time[3] ?? 0}`);
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:(?:\/|из)\s*(\d+(?:[.,]\d+)?))?\s*$/i.exec(value);
  if (!m || (m[2] && !ratio)) return null;
  const a = Number(m[1].replace(",", "."));
  if (!m[2]) return a;
  const b = Number(m[2].replace(",", "."));
  return b > 0 ? (a / b) * 10 : null;
}

// The model as the editor: reads everything said and written in the recorded
// window and decides where the story starts and ends, how good it is and what
// to call it. Null when it is off, failed or answered nonsense.
export async function aiEdit(opts: {
  ai: Config["ai"];
  windowMs: number;
  peakMs: number;
  captions: Caption[];
  chat: ChatLine[];
  minSeconds: number;
  maxSeconds: number;
  wantTitle: boolean;
  log: (msg: string) => void;
}): Promise<AiEdit | null> {
  if (!opts.ai.enabled) return null;
  const sec = (ms: number) => Math.round(ms / 1000);
  const phrases = sentences(opts.captions);
  const said = phrases.map((s) => `[${sec(s.startMs)}-${sec(s.endMs)}] ${s.text}`).join("\n").slice(-5000);
  const perSecond = new Map<number, string[]>();
  for (const c of opts.chat) {
    const s = sec(c.atMs);
    if (s < 0 || s > sec(opts.windowMs) + 15) continue;
    perSecond.set(s, [...(perSecond.get(s) ?? []), c.text.slice(0, 60)]);
  }
  const chat = [...perSecond]
    .sort((a, b) => a[0] - b[0])
    .map(([s, lines]) => `[${s}] ${lines.slice(0, 4).join(" | ")}${lines.length > 4 ? ` (+${lines.length - 4})` : ""}`)
    .join("\n")
    .slice(-3500);
  try {
    const answer = await chatCompletion(
      opts.ai,
      [
        {
          role: "system",
          content:
            "Ты монтажёр TikTok-канала с нарезками стримов. Тебе дают запись куска стрима: речь стримера и чат, у каждой строки время в секундах от начала записи. " +
            "Найди в записи самую интересную законченную историю для вертикального клипа: завязка (что происходит) → событие → реакция стримера и чата. " +
            `Клип должен быть понятен человеку, который не смотрел стрим. Длина от ${opts.minSeconds} до ${opts.maxSeconds} секунд — сколько нужно истории: не обрезай развязку и не тяни, если всё уже сказано. ` +
            "Начало — с начала фразы, где начинается ситуация; конец — после реакции. " +
            "Оцени от 1 до 10, досмотрит ли зритель: 8-10 смешно, эпично, неожиданно или конфликт с понятной развязкой; 5-7 нормально; 1-4 скучно или непонятно без контекста. " +
            (opts.wantTitle
              ? "Придумай заголовок: 3-7 слов, до 34 символов, интригует и говорит, что произошло (не «капец», а суть), без кавычек, хэштегов и эмодзи, по-русски. "
              : "") +
            'Ответь только JSON: {"start": секунда, "end": секунда, "score": число, ' +
            (opts.wantTitle ? '"title": "заголовок", ' : "") +
            '"why": "почему это интересно, до 10 слов"}',
        },
        {
          role: "user",
          content:
            `Длина записи: ${sec(opts.windowMs)} с. Самый сильный всплеск реакции около ${sec(opts.peakMs)} с.\n\n` +
            `Речь стримера:\n${said || "(речь не распознана)"}\n\nЧат:\n${chat || "(чат молчит)"}`,
        },
      ],
      { temperature: 0.3, timeoutMs: 240_000, log: opts.log },
    );
    const p = (answer && jsonObject(answer)) || null;
    if (!p) throw new Error("непонятный ответ");
    const score = toNumber(p.score, true);
    let start = toNumber(p.start);
    let end = toNumber(p.end);
    if (score === null) throw new Error("нет оценки в ответе");
    if (start === null || end === null || start === end) throw new Error("нет границ клипа в ответе");
    // Seconds are asked for; a number that only makes sense as milliseconds is read as such.
    const limit = opts.windowMs / 1000 + 15;
    if (Math.max(start, end) > limit && Math.max(start, end) >= 1000 && Math.max(start, end) / 1000 <= limit) {
      start /= 1000;
      end /= 1000;
    }
    if (start > end) [start, end] = [end, start];
    if (start < 0 || start * 1000 >= opts.windowMs) throw new Error("границы клипа вне записи");
    let startMs = start * 1000;
    let endMs = end * 1000;
    // Snapped to whole phrases, inside the recording, within the length limits.
    const inside = phrases.find((s) => s.startMs <= startMs && s.endMs > startMs);
    const next = phrases.find((s) => s.startMs > startMs && s.startMs - startMs < 2000);
    const atEnd = phrases.find((s) => s.startMs < endMs && s.endMs >= endMs - 500);
    const maxMs = opts.maxSeconds * 1000;
    const wantedEnd = Math.min(atEnd ? atEnd.endMs + 300 : endMs, opts.windowMs);
    const snapped = Math.max(0, inside ? inside.startMs - 200 : next ? next.startMs - 200 : startMs);
    // Snapping back to a long phrase must not push the clip past the maximum:
    // the excess would be cut from the end, and the end is the payoff.
    if (wantedEnd - snapped <= maxMs || wantedEnd - startMs > maxMs) startMs = snapped;
    if (atEnd) endMs = atEnd.endMs + 300;
    startMs = clamp(startMs, 0, opts.windowMs);
    endMs = clamp(endMs, startMs, opts.windowMs);
    const minMs = Math.min(opts.minSeconds, opts.maxSeconds) * 1000;
    if (endMs - startMs > maxMs) endMs = startMs + maxMs;
    if (endMs - startMs < minMs) {
      // More on both sides; what the recording's end or start can't give goes to the other side.
      const missing = minMs - (endMs - startMs);
      startMs -= missing / 2;
      endMs += missing / 2;
      if (endMs > opts.windowMs) {
        startMs -= endMs - opts.windowMs;
        endMs = opts.windowMs;
      }
      if (startMs < 0) {
        endMs = Math.min(opts.windowMs, endMs - startMs);
        startMs = 0;
      }
    }
    const title = typeof p.title === "string" && p.title.trim() ? fit(p.title.replace(/["«»#*]/g, "").trim(), 34) : null;
    return { startMs, endMs, score: clamp(score, 0, 10), title, why: typeof p.why === "string" ? p.why.slice(0, 100) : "" };
  } catch (error) {
    opts.log(`нейросеть не смонтировала момент: ${(error as Error).message.slice(0, 160)}`);
    return null;
  }
}
