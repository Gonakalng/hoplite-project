import { randomBytes } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, type ReadStream, statSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import path from "node:path";
import { pipeline } from "node:stream";
import type { ClipperApp } from "./app.ts";
import { CHANNEL_SETTINGS, imagesDir, LANGUAGES, WHISPER_MODELS } from "./config.ts";
import { finishTiktokLogin, tiktokAuthStart } from "./tiktok.ts";
import { finishYoutubeLogin, setEnv, youtubeAuthUrl } from "./youtube.ts";

const panelDir = path.join(import.meta.dirname, "panel");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
};

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage, limit = 1_000_000) {
  // A JSON content type can't be sent by a plain HTML form on another site.
  if (!req.headers["content-type"]?.startsWith("application/json")) {
    throw new HttpError(415, "Нужен JSON");
  }
  // Decoded once at the end: a multi-byte character can be split between chunks.
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, "Слишком большой запрос");
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}") as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Неверный JSON");
  }
}

// Videos are served with Range support so the browser can seek in them.
function sendFile(req: IncomingMessage, res: ServerResponse, file: string, type: string) {
  let size: number;
  try {
    const stat = statSync(file);
    if (!stat.isFile()) throw new Error("not a file");
    size = stat.size;
  } catch {
    throw new HttpError(404, "Файл не найден");
  }
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) {
      res.writeHead(416, { "Content-Range": `bytes */${size}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      "Content-Type": type,
      "Content-Length": end - start + 1,
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Accept-Ranges": "bytes",
    });
    pump(createReadStream(file, { start, end }), res);
    return;
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes" });
  pump(createReadStream(file), res);
}

// Unlike pipe(), closes the file when the browser drops the request and turns
// a read error into a cut-off response instead of an uncaught exception.
const pump = (file: ReadStream, res: ServerResponse) => pipeline(file, res, () => {});

// Pictures for the "image instead of webcam" layout, recognised by their
// first bytes rather than by what the browser says they are.
const IMAGE_KINDS = [
  { ext: ".png", type: "image/png", magic: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: ".jpg", type: "image/jpeg", magic: (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: ".webp", type: "image/webp", magic: (b: Buffer) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP" },
];
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
// Banners may also be short videos.
const VIDEO_KINDS = [
  { ext: ".mov", type: "video/quicktime", magic: (b: Buffer) => b.toString("latin1", 4, 8) === "ftyp" && b.toString("latin1", 8, 10) === "qt" },
  { ext: ".mp4", type: "video/mp4", magic: (b: Buffer) => b.toString("latin1", 4, 8) === "ftyp" },
  { ext: ".webm", type: "video/webm", magic: (b: Buffer) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])) },
];
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;
const MEDIA_KINDS = [...IMAGE_KINDS, ...VIDEO_KINDS];

export function createPanelServer(app: ClipperApp): Server {
  const port = app.config.panelPort;
  const origins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
  const redirectUri = `http://127.0.0.1:${port}/oauth/callback`;
  // Logins in progress: which service, and the PKCE secret TikTok needs back.
  const oauthStates = new Map<string, { provider: "youtube" | "tiktok"; verifier: string }>();
  const previewsDir = path.join(app.workDir, "previews");
  mkdirSync(previewsDir, { recursive: true });
  const previewing = new Map<string, Promise<void>>();

  const fullState = () => ({
    ...app.state(),
    config: app.config,
    options: { models: WHISPER_MODELS, languages: LANGUAGES, channelSettings: CHANNEL_SETTINGS },
  });

  async function handle(req: IncomingMessage, res: ServerResponse) {
    // Another site could show the panel in an invisible frame and get the
    // owner's clicks on its buttons.
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Content-Security-Policy", "frame-ancestors 'none'");
    // Only this computer's browser: the Host check stops other sites from
    // reaching the panel through DNS tricks, the Origin check stops them
    // from sending commands to it.
    if (!origins.has(`http://${req.headers.host}`)) throw new HttpError(403, "Панель открывается только на этом компьютере");
    if (req.method !== "GET" && req.headers.origin && !origins.has(req.headers.origin)) {
      throw new HttpError(403, "Запрос с чужого сайта");
    }
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
    let parts: string[];
    try {
      parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    } catch {
      throw new HttpError(400, "Неверный адрес");
    }
    // Pages from other sites can't make the clipper work (previews start
    // ffmpeg) or read clips. The panel and the OAuth redirect stay open.
    const site = req.headers["sec-fetch-site"];
    if (site && site !== "same-origin" && site !== "none" && (parts[0] === "api" || parts[0] === "clips")) {
      throw new HttpError(403, "Запрос с чужого сайта");
    }
    // /api/channels/<name>/..., /api/clips/<id>/... and /api/images/<file>
    // match their routes with ":" in place of the name.
    const named = parts[0] === "api" && ["channels", "clips", "images"].includes(parts[1]);
    const route = `${req.method} /${parts.map((p, i) => (i === 2 && named ? ":" : p)).join("/")}`;

    if (req.method === "GET" && (url.pathname === "/" || /^\/[\w-]+\.(js|css|svg)$/.test(url.pathname))) {
      const file = path.join(panelDir, url.pathname === "/" ? "index.html" : url.pathname.slice(1));
      if (!existsSync(file)) throw new HttpError(404, "Нет такой страницы");
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)], "Cache-Control": "no-cache" });
      res.end(readFileSync(file));
      return;
    }

    if (req.method === "GET" && parts[0] === "clips" && parts.length === 2) {
      const clip = app.clips.clips.find((c) => c.file === parts[1]);
      if (!clip) throw new HttpError(404, "Нет такого клипа");
      sendFile(req, res, path.join(app.clips.dir, clip.file), "video/mp4");
      return;
    }

    if (req.method === "GET" && url.pathname === "/oauth/callback") {
      const state = url.searchParams.get("state") ?? "";
      const code = url.searchParams.get("code");
      const login = oauthStates.get(state);
      oauthStates.delete(state);
      const label = login?.provider === "tiktok" ? "TikTok" : "YouTube";
      let message = `${label} подключён. Это окно можно закрыть и вернуться в панель.`;
      if (!login) message = "Ссылка устарела, нажмите «Подключить» в панели ещё раз.";
      else if (!code) message = `Вход не удался: ${url.searchParams.get("error_description") ?? url.searchParams.get("error") ?? "нет кода"}`;
      else {
        try {
          if (login.provider === "tiktok") await finishTiktokLogin(code, redirectUri, login.verifier);
          else await finishYoutubeLogin(code, redirectUri);
          app.log(null, `${label} подключён`);
          app.changed();
        } catch (error) {
          message = (error as Error).message;
        }
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><meta charset="utf-8"><title>${label}</title><body style="font:18px system-ui;background:#0f1115;color:#eee;display:grid;place-items:center;height:100vh"><p>${message.replace(/</g, "&lt;")}</p></body>`);
      return;
    }

    switch (route) {
      case "GET /api/state":
        send(res, 200, { ...fullState(), logs: app.logs });
        return;

      case "GET /api/events": {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
        let last = "";
        const push = () => {
          const json = JSON.stringify(fullState());
          if (json !== last) res.write(`event: state\ndata: ${json}\n\n`);
          last = json;
        };
        let pending: ReturnType<typeof setTimeout> | null = null;
        const unsubscribe = app.subscribe((event) => {
          if (event.type === "log") res.write(`event: log\ndata: ${JSON.stringify(event.line)}\n\n`);
          else pending ??= setTimeout(() => ((pending = null), push()), 200);
        });
        // Chat and loudness numbers change every second without events.
        const timer = setInterval(push, 2000);
        req.on("close", () => {
          unsubscribe();
          clearInterval(timer);
          if (pending) clearTimeout(pending);
        });
        return;
      }

      case "PUT /api/settings":
        app.updateSettings(await readJson(req));
        send(res, 200, { ok: true });
        return;

      case "POST /api/bench":
        try {
          app.startBench();
        } catch (error) {
          throw new HttpError(409, (error as Error).message);
        }
        send(res, 200, { ok: true });
        return;

      case "POST /api/channels": {
        const body = await readJson(req);
        try {
          send(res, 200, { name: app.addChannel(String(body.url ?? "")) });
        } catch (error) {
          throw new HttpError(400, (error as Error).message);
        }
        return;
      }

      case "DELETE /api/channels/:":
        app.removeChannel(parts[2]);
        send(res, 200, { ok: true });
        return;

      case "POST /api/channels/:/clip":
        send(res, 200, { started: app.clipNow(parts[2]) });
        return;

      case "PUT /api/channels/:/settings":
        try {
          app.updateChannelSettings(parts[2], await readJson(req));
        } catch (error) {
          if (error instanceof HttpError) throw error;
          throw new HttpError(400, (error as Error).message);
        }
        send(res, 200, { ok: true });
        return;

      case "POST /api/images": {
        const body = await readJson(req, Math.ceil(MAX_VIDEO_BYTES * 1.4));
        const data = Buffer.from(String(body.data ?? "").replace(/^data:[^,]*,/, ""), "base64");
        const kind = MEDIA_KINDS.find((k) => k.magic(data));
        if (!kind) throw new HttpError(400, "Нужна картинка PNG, JPG, WEBP или видео MP4, WEBM, MOV");
        const video = VIDEO_KINDS.includes(kind);
        if (!video && data.length > MAX_IMAGE_BYTES) throw new HttpError(413, "Картинка больше 8 МБ");
        if (video && data.length > MAX_VIDEO_BYTES) throw new HttpError(413, "Видео больше 40 МБ");
        const dir = imagesDir(app.config);
        mkdirSync(dir, { recursive: true });
        const file = `${video ? "video" : "image"}-${Date.now()}-${randomBytes(3).toString("hex")}${kind.ext}`;
        writeFileSync(path.join(dir, file), data);
        send(res, 200, { file });
        return;
      }

      case "GET /api/images/:": {
        const file = parts[2];
        const kind = MEDIA_KINDS.find((k) => file.endsWith(k.ext));
        const full = path.join(imagesDir(app.config), file);
        if (!/^[\w-][\w.-]*$/.test(file) || !kind || !existsSync(full)) throw new HttpError(404, "Нет такой картинки");
        sendFile(req, res, full, kind.type);
        return;
      }

      case "GET /api/channels/:/preview.jpg": {
        const name = parts[2];
        const out = path.join(previewsDir, `${name.replace(/[^\w.-]/g, "_")}.jpg`);
        let job = previewing.get(name);
        if (!job) {
          job = app.preview(name, out).finally(() => previewing.delete(name));
          previewing.set(name, job);
        }
        try {
          await job;
        } catch (error) {
          throw new HttpError(409, (error as Error).message);
        }
        res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" });
        res.end(readFileSync(out));
        return;
      }

      case "POST /api/clips/:/publish": {
        const body = await readJson(req);
        app.publish(parts[2], body.platform === "tiktok" ? "tiktok" : "youtube", true);
        send(res, 200, { ok: true });
        return;
      }

      case "POST /api/channels/:/pause":
      case "POST /api/channels/:/resume":
        try {
          app.setPaused(parts[2], parts[3] === "pause");
        } catch (error) {
          throw new HttpError(400, (error as Error).message);
        }
        send(res, 200, { ok: true });
        return;

      case "DELETE /api/clips/:":
        app.deleteClip(parts[2]);
        send(res, 200, { ok: true });
        return;

      case "POST /api/youtube/connect": {
        const body = await readJson(req);
        const clientId = String(body.clientId ?? "").trim();
        const clientSecret = String(body.clientSecret ?? "").trim();
        if (clientId) setEnv("YOUTUBE_CLIENT_ID", clientId);
        if (clientSecret) setEnv("YOUTUBE_CLIENT_SECRET", clientSecret);
        if (!process.env.YOUTUBE_CLIENT_ID || !process.env.YOUTUBE_CLIENT_SECRET) {
          throw new HttpError(400, "Нужны Client ID и Client Secret");
        }
        const state = randomBytes(16).toString("hex");
        oauthStates.set(state, { provider: "youtube", verifier: "" });
        send(res, 200, { authUrl: youtubeAuthUrl(process.env.YOUTUBE_CLIENT_ID, redirectUri, state) });
        return;
      }

      case "POST /api/youtube/disconnect":
        setEnv("YOUTUBE_REFRESH_TOKEN", null);
        app.log(null, "YouTube отключён");
        app.changed();
        send(res, 200, { ok: true });
        return;

      case "POST /api/tiktok/connect": {
        const body = await readJson(req);
        const clientKey = String(body.clientKey ?? "").trim();
        const clientSecret = String(body.clientSecret ?? "").trim();
        if (clientKey) setEnv("TIKTOK_CLIENT_KEY", clientKey);
        if (clientSecret) setEnv("TIKTOK_CLIENT_SECRET", clientSecret);
        if (!process.env.TIKTOK_CLIENT_KEY || !process.env.TIKTOK_CLIENT_SECRET) {
          throw new HttpError(400, "Нужны Client Key и Client Secret");
        }
        const state = randomBytes(16).toString("hex");
        const { url: authUrl, verifier } = tiktokAuthStart(process.env.TIKTOK_CLIENT_KEY, redirectUri, state);
        oauthStates.set(state, { provider: "tiktok", verifier });
        send(res, 200, { authUrl });
        return;
      }

      case "POST /api/tiktok/disconnect":
        setEnv("TIKTOK_REFRESH_TOKEN", null);
        app.log(null, "TikTok отключён");
        app.changed();
        send(res, 200, { ok: true });
        return;
    }
    throw new HttpError(404, "Нет такой страницы");
  }

  return createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) app.log(null, `Ошибка панели: ${(error as Error).message}`);
      if (!res.headersSent) send(res, status, { error: (error as Error).message });
      else res.end();
    });
  });
}

export function startPanel(app: ClipperApp) {
  const port = app.config.panelPort;
  const server = createPanelServer(app);
  return new Promise<string>((resolve, reject) => {
    server.once("error", (error: NodeJS.ErrnoException) =>
      reject(
        error.code === "EADDRINUSE"
          ? new Error(`Порт ${port} занят: программа уже запущена? Закройте её или поменяйте panelPort в clipper.config.json`)
          : error,
      ),
    );
    // Only this computer: the panel controls the clipper and its YouTube channel.
    server.listen(port, "127.0.0.1", () => resolve(`http://127.0.0.1:${port}`));
  });
}
