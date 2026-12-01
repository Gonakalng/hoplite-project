// One-time YouTube sign-in. Opens Google's consent page, catches the redirect
// on localhost and saves a refresh token to .env so the clipper can upload.
//
// Needs an OAuth client of type "Desktop app" from Google Cloud Console with
// YouTube Data API v3 enabled; see the README.

import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { root } from "./config.ts";

const envFile = path.join(root, ".env");

function setEnv(key: string, value: string) {
  const text = existsSync(envFile) ? readFileSync(envFile, "utf8") : "";
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  if (re.test(text)) writeFileSync(envFile, text.replace(re, line));
  else appendFileSync(envFile, `${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`);
  process.env[key] = value;
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
for (const key of ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"]) {
  if (!process.env[key]) setEnv(key, (await rl.question(`${key}: `)).trim());
}
rl.close();

const clientId = process.env.YOUTUBE_CLIENT_ID!;
const clientSecret = process.env.YOUTUBE_CLIENT_SECRET!;

const server = createServer();
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address() as { port: number };
const redirectUri = `http://127.0.0.1:${port}`;

const authUrl =
  "https://accounts.google.com/o/oauth2/v2/auth?" +
  new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/youtube.upload",
    access_type: "offline",
    prompt: "consent",
  });

console.log("\nОткройте ссылку, войдите в аккаунт канала и разрешите загрузку видео:\n");
console.log(authUrl + "\n");

const code = await new Promise<string>((resolve, reject) => {
  server.on("request", (req, res) => {
    const params = new URL(req.url ?? "/", redirectUri).searchParams;
    const value = params.get("code");
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(value ? "Готово, окно можно закрыть." : "Вход не удался, попробуйте снова.");
    if (value) resolve(value);
    else if (params.get("error")) reject(new Error(params.get("error")!));
  });
});
server.close();

const res = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  body: new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  }),
});
const json = (await res.json()) as { refresh_token?: string; error_description?: string };
if (!json.refresh_token) {
  throw new Error(`Google не выдал refresh token: ${json.error_description ?? res.status}`);
}
setEnv("YOUTUBE_REFRESH_TOKEN", json.refresh_token);
console.log("YouTube подключён, ключ сохранён в .env");
