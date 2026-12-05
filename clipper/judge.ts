// How good a moment is, 0-10, so only the best ones become clips. Chat and
// loudness only say that something happened; what the streamer said says
// whether there is something to watch.
import type { Caption } from "@remotion/captions";
import type { Config } from "./config.ts";
import { chatCompletion } from "./llm.ts";
import { type ChatLine, chatMood, EXCITED, type EditPlan, LAUGH_SOUND, LAUGH_WORD, type Sound } from "./story.ts";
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

// The local model's view on the moment, 1-10. Null when it is off or failed.
export async function aiJudge(opts: {
  ai: Config["ai"];
  plan: EditPlan;
  captions: Caption[];
  chat: ChatLine[];
  auto: Judgement;
  log: (msg: string) => void;
}): Promise<{ score: number; why: string } | null> {
  if (!opts.ai.enabled) return null;
  const { plan } = opts;
  const at = (ms: number) => `[${Math.round((ms - plan.peakMs) / 1000)} с]`;
  const said = sentences(opts.captions.filter((c) => c.startMs >= plan.startMs - 3000 && c.endMs <= plan.endMs + 1000))
    .map((s) => `${at(s.startMs)} ${s.text}`)
    .join("\n")
    .slice(-3000);
  const chat = opts.chat
    .filter((c) => c.atMs >= plan.peakMs - 10_000 && c.atMs <= plan.peakMs + 15_000)
    .map((c) => `${at(c.atMs)} ${c.text}`)
    .slice(-60)
    .join("\n")
    .slice(-2000);
  try {
    const answer = await chatCompletion(
      opts.ai,
      [
        {
          role: "system",
          content:
            "Ты отбираешь моменты со стримов для TikTok и YouTube Shorts. Тебе дают расшифровку речи стримера и сообщения чата (время относительно пика момента, 0 с — пик). " +
            "Оцени от 1 до 10, досмотрит ли этот клип зритель, который не знает стримера. " +
            "8-10: понятная ситуация и яркая развязка — смешно, эпично, неожиданно, конфликт, сильная эмоция. " +
            "5-7: что-то происходит, но без сильной развязки. 1-4: скучно, пусто, непонятно без контекста, просто шум. " +
            'Ответь только JSON: {"score": число, "why": "причина до 8 слов"}',
        },
        {
          role: "user",
          content:
            `Речь стримера:\n${said || "(стример молчит)"}\n\nЧат:\n${chat || "(чат молчит)"}\n\n` +
            `Автоматические признаки: ${opts.auto.why.join(", ") || "нет"}`,
        },
      ],
      { temperature: 0.2, timeoutMs: 180_000 },
    );
    const json = answer?.match(/\{[\s\S]*\}/)?.[0];
    if (!json) throw new Error("непонятный ответ");
    const parsed = JSON.parse(json) as { score?: unknown; why?: unknown };
    const score = Number(parsed.score);
    if (!Number.isFinite(score)) throw new Error("нет оценки в ответе");
    return { score: clamp(score, 0, 10), why: typeof parsed.why === "string" ? parsed.why.slice(0, 80) : "" };
  } catch (error) {
    opts.log(`нейросеть не оценила момент: ${(error as Error).message.slice(0, 120)}`);
    return null;
  }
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
