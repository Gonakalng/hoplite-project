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

const app = new ClipperApp(loadConfig());
const url = await startPanel(app);
console.log(`Панель управления: ${url}`);
if (!process.env.CLIPPER_NO_BROWSER) openBrowser(url);
void app.start();

// The first Ctrl+C lets the clips being cut finish (up to a minute); the
// second one exits at once.
let stopping = false;
process.on("SIGINT", () => {
  if (stopping) process.exit(0);
  stopping = true;
  console.log("Останавливаюсь: доделываю клипы, это может занять до минуты. Ещё раз Ctrl+C — выйти сразу.");
  const cap = new Promise((resolve) => setTimeout(resolve, 60_000));
  void Promise.race([app.stop(), cap]).finally(() => process.exit(0));
});
