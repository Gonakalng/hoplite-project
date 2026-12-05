import type { Config } from "./config.ts";

type Message = { role: "system" | "user"; content: string };

// One request at a time: a local model shares one video card.
let queue: Promise<unknown> = Promise.resolve();

// What LM Studio has. A model name typed in the settings rarely matches its
// id exactly ("Qwen2.5 7B" vs "qwen2.5-7b-instruct"), and a request for an
// unknown model fails, so the closest match, or the first model, is used.
let known: { url: string; at: number; ids: string[] } | null = null;

export async function localModels(url: string): Promise<string[]> {
  if (known && known.url === url && Date.now() - known.at < 60_000) return known.ids;
  let response: Response;
  try {
    response = await fetch(`${url}/models`, { signal: AbortSignal.timeout(5000) });
  } catch {
    throw new Error("LM Studio не отвечает: запустите его и включите сервер (вкладка Developer → Start Server)");
  }
  if (!response.ok) throw new Error(`LM Studio ответил ${response.status}`);
  const data = (await response.json()) as { data?: { id?: string }[] };
  // Embedding models can't chat.
  const ids = (data.data ?? []).map((m) => m.id ?? "").filter((id) => id && !/embed/i.test(id));
  known = { url, at: Date.now(), ids };
  return ids;
}

export function pickModel(wanted: string, ids: string[]): string | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]/g, "");
  return ids.find((id) => id === wanted) ?? ids.find((id) => norm(id).includes(norm(wanted))) ?? ids[0] ?? null;
}

// Whether the local model can be used right now, for the panel.
export async function localStatus(ai: Config["ai"]): Promise<{ ok: boolean; model: string | null; error: string | null }> {
  try {
    const model = pickModel(ai.model, await localModels(ai.url));
    if (!model) return { ok: false, model: null, error: "в LM Studio нет ни одной модели: скачайте Qwen2.5 7B Instruct" };
    return { ok: true, model, error: null };
  } catch (error) {
    return { ok: false, model: null, error: (error as Error).message };
  }
}

// Asks a chat model with the OpenAI API: the local one from the settings
// (LM Studio) when it is turned on, else OpenAI when OPENAI_API_KEY is set.
// Null when neither is available.
export function chatCompletion(
  ai: Config["ai"] | undefined,
  messages: Message[],
  opts: { temperature: number; timeoutMs: number },
): Promise<string | null> | null {
  const local = ai?.enabled === true;
  const key = process.env.OPENAI_API_KEY;
  if (!local && !key) return null;
  const url = local ? `${ai.url}/chat/completions` : "https://api.openai.com/v1/chat/completions";
  const name = local ? "локальная нейросеть" : "OpenAI";
  const task = async () => {
    let model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    if (local) {
      const picked = pickModel(ai.model, await localModels(ai.url));
      if (!picked) throw new Error("в LM Studio нет ни одной модели");
      model = picked;
    }
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(local ? {} : { Authorization: `Bearer ${key}` }) },
        signal: AbortSignal.timeout(opts.timeoutMs),
        body: JSON.stringify({ model, temperature: opts.temperature, messages }),
      });
    } catch (error) {
      const cause = (error as Error).name === "TimeoutError" ? "не ответила вовремя" : "недоступна (LM Studio запущен?)";
      throw new Error(local ? `${name} ${cause}` : `${name}: ${(error as Error).message}`);
    }
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 160);
      throw new Error(`${name} ответила ${response.status}${detail ? `: ${detail}` : ""}`);
    }
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    // Reasoning models put their thinking in <think> before the answer.
    return data.choices?.[0]?.message?.content?.replace(/<think>[\s\S]*?<\/think>/g, "").trim() || null;
  };
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}
