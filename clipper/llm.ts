import type { Config } from "./config.ts";

type Message = { role: "system" | "user"; content: string };

// One request at a time: a local model shares one video card.
let queue: Promise<unknown> = Promise.resolve();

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
  const model = local ? ai.model : process.env.OPENAI_MODEL || "gpt-4o-mini";
  const name = local ? "локальная нейросеть" : "OpenAI";
  const task = async () => {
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
    if (!response.ok) throw new Error(`${name} ответила ${response.status}`);
    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    // Reasoning models put their thinking in <think> before the answer.
    return data.choices?.[0]?.message?.content?.replace(/<think>[\s\S]*?<\/think>/g, "").trim() || null;
  };
  const result = queue.then(task);
  queue = result.catch(() => undefined);
  return result;
}
