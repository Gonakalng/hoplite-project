import { randomBytes } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import path from "node:path";
import type { ClipperApp } from "./app.ts";
import { LANGUAGES, WHISPER_MODELS } from "./config.ts";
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

async function readJson(req: IncomingMessage) {
  // A JSON content type can't be sent by a plain HTML form on another site.
  if (!req.headers["content-type"]?.startsWith("application/json")) {
    throw new HttpError(415, "Нужен JSON");
  }
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new HttpError(413, "Слишком большой запрос");
  }
  try {
    return JSON.parse(raw || "{}") as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Неверный JSON");
  }
}

// Videos are served with Range support so the browser can seek in them.
function sendFile(req: IncomingMessage, res: ServerResponse, file: string, type: string) {
  const { size } = statSync(file);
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
    createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes" });
  createReadStream(file).pipe(res);
}

export function startPanel(app: ClipperApp) {
  const port = app.config.panelPort;
  const origins = new Set([`http://127.0.0.1:${port}`, `http://localhost:${port}`]);
  const redirectUri = `http://127.0.0.1:${port}/oauth/callback`;
  const oauthStates = new Set<string>();
  const previewsDir = path.join(app.workDir, "previews");
  mkdirSync(previewsDir, { recursive: true });
  const previewing = new Map<string, Promise<void>>();

  const fullState = () => ({
    ...app.state(),
    config: app.config,
    options: { models: WHISPER_MODELS, languages: LANGUAGES },
  });

  async function handle(req: IncomingMessage, res: ServerResponse) {
    // Only this computer's browser: the Host check stops other sites from
    // reaching the panel through DNS tricks, the Origin check stops them
    // from sending commands to it.
    if (!origins.has(`http://${req.headers.host}`)) throw new HttpError(403, "Панель открывается только на этом компьютере");
    if (req.method !== "GET" && req.headers.origin && !origins.has(req.headers.origin)) {
      throw new HttpError(403, "Запрос с чужого сайта");
    }
    const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
    const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
    const route = `${req.method} /${parts.map((p, i) => (i === 2 && parts[0] === "api" ? ":" : p)).join("/")}`;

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
      let message = "YouTube подключён. Это окно можно закрыть и вернуться в панель.";
      if (!oauthStates.delete(state)) message = "Ссылка устарела, нажмите «Подключить» в панели ещё раз.";
      else if (!code) message = `Вход не удался: ${url.searchParams.get("error") ?? "нет кода"}`;
      else {
        try {
          await finishYoutubeLogin(code, redirectUri);
          app.log(null, "YouTube подключён");
          app.changed();
        } catch (error) {
          message = (error as Error).message;
        }
      }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><meta charset="utf-8"><title>YouTube</title><body style="font:18px system-ui;background:#0f1115;color:#eee;display:grid;place-items:center;height:100vh"><p>${message.replace(/</g, "&lt;")}</p></body>`);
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

      case "POST /api/clips/:/publish":
        app.publish(parts[2], true);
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
        oauthStates.add(state);
        send(res, 200, { authUrl: youtubeAuthUrl(process.env.YOUTUBE_CLIENT_ID, redirectUri, state) });
        return;
      }

      case "POST /api/youtube/disconnect":
        setEnv("YOUTUBE_REFRESH_TOKEN", null);
        app.log(null, "YouTube отключён");
        app.changed();
        send(res, 200, { ok: true });
        return;
    }
    throw new HttpError(404, "Нет такой страницы");
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error: unknown) => {
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 500) app.log(null, `Ошибка панели: ${(error as Error).message}`);
      if (!res.headersSent) send(res, status, { error: (error as Error).message });
      else res.end();
    });
  });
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
