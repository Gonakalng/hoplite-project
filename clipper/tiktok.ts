// Posting clips to TikTok through the official Content Posting API.
// Needs an app from developers.tiktok.com with Login Kit (desktop) and the
// Content Posting API (Direct Post) and the video.publish scope.
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { TiktokPrivacy } from "./config.ts";
import { setEnv } from "./youtube.ts";

const API = "https://open.tiktokapis.com/v2";

// PKCE for desktop apps; TikTok wants the challenge as hex, not base64url.
export function tiktokAuthStart(clientKey: string, redirectUri: string, state: string) {
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("hex");
  const url =
    "https://www.tiktok.com/v2/auth/authorize/?" +
    new URLSearchParams({
      client_key: clientKey,
      response_type: "code",
      scope: "user.info.basic,video.publish",
      redirect_uri: redirectUri,
      state,
      code_challenge: challenge,
      code_challenge_method: "S256",
    });
  return { url, verifier };
}

type TokenResponse = { access_token?: string; refresh_token?: string; error?: string; error_description?: string };

async function token(params: Record<string, string>) {
  const res = await fetch(`${API}/oauth/token/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: process.env.TIKTOK_CLIENT_KEY ?? "",
      client_secret: process.env.TIKTOK_CLIENT_SECRET ?? "",
      ...params,
    }),
  });
  const json = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!json.access_token || !json.refresh_token) {
    throw new Error(`TikTok не выдал ключ: ${json.error_description || json.error || res.status}`);
  }
  // Refresh tokens are rotated: the old one stops working.
  setEnv("TIKTOK_REFRESH_TOKEN", json.refresh_token);
  return json.access_token;
}

export async function finishTiktokLogin(code: string, redirectUri: string, verifier: string) {
  await token({ code, grant_type: "authorization_code", redirect_uri: redirectUri, code_verifier: verifier });
}

export const tiktokConnected = () =>
  Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET && process.env.TIKTOK_REFRESH_TOKEN);

async function call<T>(accessToken: string, endpoint: string, body: unknown) {
  const res = await fetch(`${API}${endpoint}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json; charset=UTF-8" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: { code?: string; message?: string } };
  if (!res.ok || (json.error?.code && json.error.code !== "ok")) {
    throw new Error(explain(json.error?.code, json.error?.message ?? String(res.status)));
  }
  return json.data as T;
}

function explain(code: string | undefined, message: string) {
  switch (code) {
    case "unaudited_client_can_only_post_to_private_accounts":
      return "приложение TikTok ещё не прошло проверку: пока можно публиковать только приватно («Только я»)";
    case "spam_risk_too_many_posts":
      return "TikTok ограничил число публикаций за сутки, попробуйте позже";
    case "access_token_invalid":
    case "scope_not_authorized":
      return "TikTok не дал доступ к публикации: подключите TikTok в панели ещё раз";
    default:
      return `${code ?? "ошибка"}: ${message}`;
  }
}

// Up to 10 MB goes in one piece (chunk_size may not exceed the file); larger
// files in 10 MB pieces, the last one taking the remainder (TikTok allows
// 5–64 MB, the last up to 128 MB).
export function tiktokChunks(size: number) {
  const chunk = Math.min(size, 10 * 1024 * 1024);
  const count = Math.max(1, Math.floor(size / chunk));
  return { chunk, count };
}

// Returns the publish id once TikTok has accepted the video.
export async function uploadToTiktok(
  file: string,
  meta: { title: string; privacy: TiktokPrivacy; durationSeconds: number },
) {
  if (!tiktokConnected()) throw new Error("TikTok не подключён: подключите его в панели, в настройках публикации");
  const accessToken = await token({ grant_type: "refresh_token", refresh_token: process.env.TIKTOK_REFRESH_TOKEN! });

  const creator = await call<{ privacy_level_options: string[]; max_video_post_duration_sec: number }>(
    accessToken,
    "/post/publish/creator_info/query/",
    {},
  );
  if (!creator.privacy_level_options.includes(meta.privacy)) {
    throw new Error(`TikTok не разрешает доступ «${meta.privacy}» для этого аккаунта`);
  }
  if (meta.durationSeconds > creator.max_video_post_duration_sec) {
    throw new Error(`клип длиннее, чем TikTok разрешает этому аккаунту (${creator.max_video_post_duration_sec} с)`);
  }

  const video = await readFile(file);
  const { chunk, count } = tiktokChunks(video.length);
  const init = await call<{ publish_id: string; upload_url: string }>(accessToken, "/post/publish/video/init/", {
    post_info: {
      title: meta.title.slice(0, 2200),
      privacy_level: meta.privacy,
      disable_duet: false,
      disable_comment: false,
      disable_stitch: false,
    },
    source_info: { source: "FILE_UPLOAD", video_size: video.length, chunk_size: chunk, total_chunk_count: count },
  });

  for (let i = 0; i < count; i++) {
    const start = i * chunk;
    const end = i === count - 1 ? video.length : start + chunk;
    const res = await fetch(init.upload_url, {
      method: "PUT",
      headers: {
        "Content-Type": "video/mp4",
        "Content-Range": `bytes ${start}-${end - 1}/${video.length}`,
      },
      body: video.subarray(start, end),
    });
    if (!res.ok) throw new Error(`TikTok не принял видео: ${res.status} ${await res.text()}`);
  }

  // TikTok processes the video after upload; wait for the verdict.
  for (let attempt = 0; attempt < 60; attempt++) {
    await new Promise((r) => setTimeout(r, 5000));
    const status = await call<{ status: string; fail_reason?: string }>(accessToken, "/post/publish/status/fetch/", {
      publish_id: init.publish_id,
    });
    if (status.status === "PUBLISH_COMPLETE") return init.publish_id;
    if (status.status === "FAILED") throw new Error(`TikTok не опубликовал видео: ${status.fail_reason ?? "без причины"}`);
  }
  // Still processing after 5 minutes: it usually finishes on TikTok's side.
  return init.publish_id;
}
