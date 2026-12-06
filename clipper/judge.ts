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

export type Candidate = { id: string; score: number };

// Which of the collected moments to keep: the best few scored high enough.
export function pickBest<T extends Candidate>(candidates: T[], best: number, minScore: number) {
  const ranked = [...candidates].sort((a, b) => b.score - a.score);
  const keep = ranked.filter((c, i) => i < best && c.score >= minScore);
  return { keep, drop: ranked.filter((c) => !keep.includes(c)) };
}

export type AiEdit = { startMs: number; endMs: number; score: number; title: string | null; why: string };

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
    const json = answer?.match(/\{[\s\S]*\}/)?.[0];
    if (!json) throw new Error("непонятный ответ");
    const p = JSON.parse(json) as { start?: unknown; end?: unknown; score?: unknown; title?: unknown; why?: unknown };
    const score = Number(p.score);
    let startMs = Number(p.start) * 1000;
    let endMs = Number(p.end) * 1000;
    if (!Number.isFinite(score)) throw new Error("нет оценки в ответе");
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) throw new Error("нет границ клипа в ответе");
    // Snapped to whole phrases, inside the recording, within the length limits.
    const inside = phrases.find((s) => s.startMs <= startMs && s.endMs > startMs);
    const next = phrases.find((s) => s.startMs > startMs && s.startMs - startMs < 2000);
    if (inside) startMs = inside.startMs - 200;
    else if (next) startMs = next.startMs - 200;
    const atEnd = phrases.find((s) => s.startMs < endMs && s.endMs >= endMs - 500);
    if (atEnd) endMs = atEnd.endMs + 300;
    startMs = clamp(startMs, 0, opts.windowMs);
    endMs = clamp(endMs, startMs, opts.windowMs);
    if (endMs - startMs > opts.maxSeconds * 1000) endMs = startMs + opts.maxSeconds * 1000;
    if (endMs - startMs < opts.minSeconds * 1000) {
      const missing = opts.minSeconds * 1000 - (endMs - startMs);
      startMs = Math.max(0, startMs - missing / 2);
      endMs = Math.min(opts.windowMs, startMs + opts.minSeconds * 1000);
    }
    const title = typeof p.title === "string" && p.title.trim() ? fit(p.title.replace(/["«»#*]/g, "").trim(), 34) : null;
    return { startMs, endMs, score: clamp(score, 0, 10), title, why: typeof p.why === "string" ? p.why.slice(0, 100) : "" };
  } catch (error) {
    opts.log(`нейросеть не смонтировала момент: ${(error as Error).message.slice(0, 160)}`);
    return null;
  }
}
