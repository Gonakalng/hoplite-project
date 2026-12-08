import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { BUILTIN_URL, builtinStatus, withBuiltin } from "./builtin-llm.ts";
import type { Config } from "./config.ts";
import { run } from "./tools.ts";

type Message = { role: "system" | "user"; content: string };

// One request at a time: a local model shares one video card. A request that
// waits longer than its own timeout, or finds this many already waiting, is
// given up on, so a stuck model can't hold every channel's clips back.
let queue: Promise<unknown> = Promise.resolve();
let inLine = 0;
export const MAX_WAITING = 5;

// A message cut mid-emoji ends in half a surrogate pair, which the model
// server rejects as broken JSON.
const wellFormed = (text: string) => (text as string & { toWellFormed(): string }).toWellFormed();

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
    throw new Error("LM Studio не отвечает: откройте LM Studio, слева вкладка Developer, вверху включите переключатель сервера (Start server)");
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
  if (ai.engine === "builtin") return builtinStatus(ai.model);
  try {
    let ids: string[];
    try {
      ids = await localModels(ai.url);
    } catch (error) {
      // Installed but the server is off: switch it on the way the app's own
      // command line does, then ask again.
      if (!(await startLmStudioServer())) throw error;
      await new Promise((r) => setTimeout(r, 3000));
      ids = await localModels(ai.url);
    }
    const model = pickModel(ai.model, ids);
    if (!model) return { ok: false, model: null, error: "в LM Studio нет ни одной модели: скачайте Qwen2.5 7B Instruct (вкладка поиска моделей)" };
    return { ok: true, model, error: null };
  } catch (error) {
    return { ok: false, model: null, error: (error as Error).message };
  }
}

let lastStartTry = 0;
let startingLm: Promise<boolean> | null = null;
function startLmStudioServer() {
  // A caller asking while a start is under way waits for it.
  if (startingLm) return startingLm;
  if (Date.now() - lastStartTry < 5 * 60_000) return Promise.resolve(false);
  lastStartTry = Date.now();
  const exe = process.platform === "win32" ? "lms.exe" : "lms";
  const candidates = [path.join(os.homedir(), ".lmstudio", "bin", exe), path.join(os.homedir(), ".cache", "lm-studio", "bin", exe), "lms"];
  startingLm = (async () => {
    for (const cmd of candidates) {
      if (cmd !== "lms" && !existsSync(cmd)) continue;
      // Not spawnSync: it would freeze the whole clipper for up to a minute.
      const result = await run(cmd, ["server", "start"], { allowFailure: true, timeoutMs: 60_000 }).catch(() => null);
      if (result?.code === 0) return true;
    }
    return false;
  })().finally(() => {
    startingLm = null;
  });
  return startingLm;
}

// Asks a chat model with the OpenAI API: the local one from the settings
// (LM Studio) when it is turned on, else OpenAI when OPENAI_API_KEY is set.
// Null when neither is available.
export function chatCompletion(
  ai: Config["ai"] | undefined,
  messages: Message[],
  opts: { temperature: number; timeoutMs: number; log?: (m: string) => void },
): Promise<string | null> | null {
  const local = ai?.enabled === true;
  const builtin = local && ai.engine === "builtin";
  const key = process.env.OPENAI_API_KEY;
  if (!local && !key) return null;
  const base = builtin ? BUILTIN_URL : local ? ai.url : "https://api.openai.com/v1";
  const url = `${base}/chat/completions`;
  const name = local ? "локальная нейросеть" : "OpenAI";
  const ask = async (model: string) => {
    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(local ? {} : { Authorization: `Bearer ${key}` }) },
        signal: AbortSignal.timeout(opts.timeoutMs),
        body: JSON.stringify({ model, temperature: opts.temperature, messages: messages.map((m) => ({ ...m, content: wellFormed(m.content) })) }),
      });
    } catch (error) {
      const cause = (error as Error).name === "TimeoutError" ? "не ответила вовремя" : builtin ? "не отвечает" : "недоступна (LM Studio запущен?)";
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
  const task = async () => {
    // The built-in server counts its idle minutes from the end of the request.
    if (builtin) return withBuiltin(ai.model, opts.log ?? console.log, ask);
    let model = process.env.OPENAI_MODEL || "gpt-4o-mini";
    if (local) {
      const picked = pickModel(ai.model, await localModels(ai.url));
      if (!picked) throw new Error("в LM Studio нет ни одной модели");
      model = picked;
    }
    return ask(model);
  };
  // The one being served plus MAX_WAITING behind it.
  if (inLine > MAX_WAITING) {
    opts.log?.(`Нейросеть занята: уже ждут ${MAX_WAITING} запросов, этот момент оценён без неё`);
    return Promise.reject(new Error(`${name} занята: в очереди уже ${MAX_WAITING} запросов`));
  }
  const previous = queue;
  const queuedAt = Date.now();
  let gaveUp = false;
  inLine++;
  const result = new Promise<string | null>((resolve, reject) => {
    const timer = setTimeout(() => {
      gaveUp = true;
      inLine--;
      opts.log?.(`Нейросеть занята: запрос ждал очереди ${Math.round((Date.now() - queuedAt) / 1000)} с и пропущен, момент оценён без неё`);
      reject(new Error(`${name} занята: запрос не дождался очереди`));
    }, opts.timeoutMs);
    void previous.then(() => {
      clearTimeout(timer);
      if (gaveUp) return;
      task().then(
        (answer) => {
          inLine--;
          resolve(answer);
        },
        (error) => {
          inLine--;
          reject(error);
        },
      );
    });
  });
  // The next request starts once this one is done or was given up on.
  queue = previous.then(() => (gaveUp ? undefined : result.then(() => undefined, () => undefined)));
  return result;
}
