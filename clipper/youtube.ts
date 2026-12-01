import { readFile } from "node:fs/promises";
import type { Privacy } from "./config.ts";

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

// Resumable upload, the API's recommended way to send video files.
// Returns the new video's id.
export async function uploadToYoutube(
  file: string,
  meta: { title: string; description: string; tags: string[]; privacy: Privacy },
) {
  const creds = youtubeCredentials();
  if (!creds) throw new Error("Нет ключей YouTube в .env, запустите pnpm clipper:youtube-login");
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
  const json = (await upload.json()) as { id?: string; error?: { message: string } };
  if (!json.id) throw new Error(`Загрузка на YouTube не удалась: ${json.error?.message ?? upload.status}`);
  return json.id;
}
