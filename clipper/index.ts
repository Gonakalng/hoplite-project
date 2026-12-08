// Watches live streams, cuts highlight clips as they happen and posts them.
// Run with `pnpm clipper`; everything is controlled from the panel it opens
// in the browser.

import { spawn } from "node:child_process";
import { ClipperApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { startPanel } from "./server.ts";

function openBrowser(url: string) {
  const [cmd, args] =
    process.platform === "win32"
      ? ["cmd", ["/c", "start", "", url]]
      : process.platform === "darwin"
        ? ["open", [url]]
        : ["xdg-open", [url]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

// A mistake in the settings file is explained in plain words; a stack trace
// on top of it would only hide the explanation.
function settings() {
  try {
    return loadConfig();
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}

const app = new ClipperApp(settings());
const url = await startPanel(app);
console.log(`Панель управления: ${url}`);
if (!process.env.CLIPPER_NO_BROWSER) openBrowser(url);
void app.start();

// The first Ctrl+C lets the clips being cut finish (up to a minute); the
// second one exits at once. A closed console window (SIGHUP) gets only a few
// seconds: Windows ends the process about 10 s after it.
let stopping = false;
function shutdown(signal: NodeJS.Signals) {
  if (stopping) process.exit(0);
  stopping = true;
  const hangup = signal === "SIGHUP";
  console.log(
    hangup
      ? "Окно закрыто: быстро останавливаю запись."
      : "Останавливаюсь: доделываю клипы, это может занять до минуты. Ещё раз Ctrl+C — выйти сразу.",
  );
  const cap = new Promise((resolve) => setTimeout(resolve, hangup ? 5_000 : 60_000));
  void Promise.race([app.stop(), cap]).finally(() => process.exit(0));
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP", "SIGBREAK"] as const) {
  process.on(signal, () => shutdown(signal));
}

// A stray error in a timer must not end a program that records for hours:
// it goes to the log and the work continues. The same error repeating every
// half second is written once a minute, so it does not push the rest out.
const reported = new Map<string, number>();
function survive(error: unknown) {
  const stack = error instanceof Error ? (error.stack ?? error.message) : String(error);
  const message = error instanceof Error ? error.message : String(error);
  const now = Date.now();
  if (now - (reported.get(message) ?? 0) < 60_000) return;
  if (reported.size > 100) reported.clear();
  reported.set(message, now);
  console.error(stack);
  try {
    app.log(null, `Внутренняя ошибка: ${message}. Программа продолжает работать.`);
  } catch {
    // The log itself failed; the stack is already in the console.
  }
}
process.on("unhandledRejection", survive);
process.on("uncaughtException", survive);
