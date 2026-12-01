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

process.on("SIGINT", () => {
  console.log("Останавливаюсь...");
  app.stop();
  setTimeout(() => process.exit(0), 3000).unref();
});
