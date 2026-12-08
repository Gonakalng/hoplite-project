import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { type Privacy, root } from "./config.ts";

const envFile = path.join(root, ".env");

// Keys live in .env, next to the ElevenLabs key, never in the config file.
export function setEnv(key: string, value: string | null) {
  const text = existsSync(envFile) ? readFileSync(envFile, "utf8") : "";
  if (value === null) {
    writeFileSync(envFile, envWith(text, key, null));
    delete process.env[key];
    return;
  }
  // A line break in a pasted secret would start a second line in the file.
  value = value.replace(/[\r\n]/g, "");
  writeFileSync(envFile, envWith(text, key, value));
  process.env[key] = value;
}

// The text of .env with `key` set to `value` (or removed), the rest untouched.
// Function replacers: "$&" or "$$" in a value is not a replacement pattern.
export function envWith(text: string, key: string, value: string | null) {
  const re = new RegExp(`^${key}=.*(\\r?\\n)?`, "m");
  if (value === null) return text.replace(re, () => "");
  const line = `${key}=${value}`;
  if (re.test(text)) return text.replace(new RegExp(`^${key}=.*$`, "m"), () => line);
  return `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`;
}

// Google's consent page for a Desktop-app OAuth client; Google sends the
// browser back to `redirectUri` (the panel) with a one-time code.
export function youtubeAuthUrl(clientId: string, redirectUri: string, state: string) {
  return (
    "https://accounts.google.com/o/oauth2/v2/auth?" +
    new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "https://www.googleapis.com/auth/youtube.upload",
      access_type: "offline",
      prompt: "consent",
      state,
    })
  );
}

export async function finishYoutubeLogin(code: string, redirectUri: string) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code,
      client_id: process.env.YOUTUBE_CLIENT_ID ?? "",
      client_secret: process.env.YOUTUBE_CLIENT_SECRET ?? "",
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const json = (await res.json()) as { refresh_token?: string; error_description?: string };
  if (!json.refresh_token) {
    throw new Error(`Google не выдал ключ: ${json.error_description ?? res.status}`);
  }
  setEnv("YOUTUBE_REFRESH_TOKEN", json.refresh_token);
}

export function youtubeCredentials() {
  const clientId = process.env.YOUTUBE_CLIENT_ID;
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET;
  const refreshToken = process.env.YOUTUBE_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) return null;
  return { clientId, clientSecret, refreshToken };
}

async function accessToken(creds: NonNullable<ReturnType<typeof youtubeCredentials>>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      refresh_token: creds.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const json = (await res.json()) as { access_token?: string; error_description?: string };
  if (!json.access_token) {
    throw new Error(`Google не выдал токен: ${json.error_description ?? res.status}`);
  }
  return json.access_token;
}

export type YoutubeMeta = { title: string; description: string; tags: string[]; privacy: Privacy };

// Returns the new video's id.
export async function uploadToYoutube(file: string, meta: YoutubeMeta) {
  return (await uploadToYoutubeDetailed(file, meta)).id;
}

// Resumable upload, the API's recommended way to send video files. YouTube
// makes videos from unverified API projects private whatever was asked, so
// `privacyStatus` is what was really applied (when the answer says).
export async function uploadToYoutubeDetailed(
  file: string,
  meta: YoutubeMeta,
): Promise<{ id: string; privacyStatus?: string }> {
  const creds = youtubeCredentials();
  if (!creds) throw new Error("YouTube не подключён: подключите его в панели, в настройках публикации");
  const token = await accessToken(creds);
  const video = await readFile(file);
  const start = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": "video/mp4",
        "X-Upload-Content-Length": String(video.length),
      },
      body: JSON.stringify({
        snippet: {
          // YouTube rejects titles over 100 characters.
          title: meta.title.slice(0, 100),
          description: meta.description,
          tags: meta.tags,
          categoryId: "20", // Gaming
        },
        status: { privacyStatus: meta.privacy, selfDeclaredMadeForKids: false },
      }),
    },
  );
  const location = start.headers.get("location");
  if (!start.ok || !location) {
    throw new Error(`YouTube не принял загрузку: ${start.status} ${await start.text()}`);
  }
  const upload = await fetch(location, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "video/mp4" },
    body: video,
  });
  const json = (await upload.json()) as { id?: string; status?: { privacyStatus?: string }; error?: { message: string } };
  if (!json.id) throw new Error(`Загрузка на YouTube не удалась: ${json.error?.message ?? upload.status}`);
  return { id: json.id, privacyStatus: json.status?.privacyStatus };
}
