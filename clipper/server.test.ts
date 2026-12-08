import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { get, request, type IncomingHttpHeaders, type Server } from "node:http";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, mock, test } from "node:test";
import type { ClipperApp } from "./app.ts";
import { createPanelServer } from "./server.ts";
import { uploadToYoutube, uploadToYoutubeDetailed } from "./youtube.ts";

const dir = mkdtempSync(path.join(tmpdir(), "clipper-server-"));
const clipsDir = path.join(dir, "clips");
mkdirSync(path.join(clipsDir, "folder.mp4"), { recursive: true });
writeFileSync(path.join(clipsDir, "big.mp4"), Buffer.alloc(20 * 1024 * 1024, 1));

const calls = { preview: 0, settings: [] as unknown[] };
let server: Server;
let port = 0;

before(async () => {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, "127.0.0.1", resolve));
  port = (probe.address() as { port: number }).port;
  await new Promise((resolve) => probe.close(resolve));
  const app = {
    config: { panelPort: port },
    workDir: dir,
    clips: {
      dir: clipsDir,
      clips: ["big.mp4", "folder.mp4", "gone.mp4"].map((file) => ({ file })),
    },
    logs: [],
    state: () => ({}),
    log() {},
    preview: async () => {
      calls.preview++;
      throw new Error("no stream");
    },
    updateSettings: (body: unknown) => calls.settings.push(body),
  };
  server = createPanelServer(app as unknown as ClipperApp);
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
});

after(() => {
  server.closeAllConnections();
  server.close();
});

function fetchStatus(urlPath: string, headers: IncomingHttpHeaders = {}) {
  return new Promise<{ status: number; body: string; headers: IncomingHttpHeaders }>((resolve, reject) => {
    get({ host: "127.0.0.1", port, path: urlPath, headers, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve({ status: res.statusCode!, body: Buffer.concat(chunks).toString(), headers: res.headers }));
    }).on("error", reject);
  });
}

const openFiles = () => readdirSync("/proc/self/fd").length;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("browsers cancelling range requests don't leave clip files open", { skip: process.platform !== "linux" }, async () => {
  const before = openFiles();
  await Promise.all(
    Array.from({ length: 20 }, () =>
      new Promise<void>((resolve) => {
        const req = get({ host: "127.0.0.1", port, path: "/clips/big.mp4", headers: { Range: "bytes=1000-" }, agent: false }, (res) => {
          assert.equal(res.statusCode, 206);
          res.once("data", () => {
            req.destroy();
            resolve();
          });
        });
        req.on("error", () => {});
      }),
    ),
  );
  for (let i = 0; i < 50 && openFiles() > before; i++) await sleep(100);
  assert.ok(openFiles() <= before, `open files grew from ${before} to ${openFiles()}`);
});

test("a clip that is a folder or has been deleted is a 404 and the server keeps running", async () => {
  assert.equal((await fetchStatus("/clips/folder.mp4")).status, 404);
  assert.equal((await fetchStatus("/clips/gone.mp4")).status, 404);
  assert.equal((await fetchStatus("/clips/unknown.mp4")).status, 404);
});

test("a malformed escape in the address is a 400", async () => {
  assert.equal((await fetchStatus("/clips/%E0%A4%A")).status, 400);
});

test("other sites can't use the API or the clips, the panel and OAuth redirect stay open", async () => {
  for (const site of ["cross-site", "same-site"]) {
    const headers = { "Sec-Fetch-Site": site };
    assert.equal((await fetchStatus("/api/channels/x/preview.jpg", headers)).status, 403);
    assert.equal((await fetchStatus("/api/state", headers)).status, 403);
    assert.equal((await fetchStatus("/clips/folder.mp4", headers)).status, 403);
    assert.equal((await fetchStatus("/", headers)).status, 200);
    assert.equal((await fetchStatus("/oauth/callback?state=x", headers)).status, 200);
  }
  assert.equal(calls.preview, 0);
  for (const headers of [{}, { "Sec-Fetch-Site": "same-origin" }, { "Sec-Fetch-Site": "none" }]) {
    assert.equal((await fetchStatus("/api/state", headers)).status, 200);
    assert.equal((await fetchStatus("/clips/folder.mp4", headers)).status, 404);
  }
  assert.equal((await fetchStatus("/api/channels/x/preview.jpg")).status, 409);
  assert.equal(calls.preview, 1);
});

test("no answer of the panel can be shown inside another site's frame", async () => {
  const pages = ["/", "/panel.js", "/oauth/callback?state=x", "/api/state", "/clips/folder.mp4", "/missing"];
  for (const page of pages) {
    const { headers } = await fetchStatus(page);
    assert.equal(headers["x-frame-options"], "DENY", page);
    assert.equal(headers["content-security-policy"], "frame-ancestors 'none'", page);
  }
  const part = await fetchStatus("/clips/big.mp4", { Range: "bytes=0-9" });
  assert.equal(part.status, 206);
  assert.equal(part.headers["x-frame-options"], "DENY");
  const foreign = await fetchStatus("/", { Host: "evil.example" });
  assert.equal(foreign.status, 403);
  assert.equal(foreign.headers["x-frame-options"], "DENY");
});

test("YouTube's upload answer tells which privacy was applied, and the plain upload still returns the id", async () => {
  const file = path.join(dir, "upload.mp4");
  writeFileSync(file, "video");
  const keys = ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN"] as const;
  const saved = keys.map((key) => process.env[key]);
  for (const key of keys) process.env[key] = "x";
  let uploaded: { id: string; status?: { privacyStatus: string } } = { id: "vid1", status: { privacyStatus: "private" } };
  mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("https://oauth2.googleapis.com/")) return Response.json({ access_token: "token" });
    if (init?.method === "PUT") return Response.json(uploaded);
    return new Response("", { headers: { location: "https://upload.example/session" } });
  });
  try {
    const meta = { title: "t", description: "d", tags: [], privacy: "public" as const };
    assert.deepEqual(await uploadToYoutubeDetailed(file, meta), { id: "vid1", privacyStatus: "private" });
    assert.equal(await uploadToYoutube(file, meta), "vid1");
    uploaded = { id: "vid2" };
    assert.deepEqual(await uploadToYoutubeDetailed(file, meta), { id: "vid2", privacyStatus: undefined });
  } finally {
    mock.restoreAll();
    keys.forEach((key, i) => (saved[i] === undefined ? delete process.env[key] : (process.env[key] = saved[i])));
  }
});

test("a JSON body keeps a character that arrives split between chunks", async () => {
  const bytes = Buffer.from(JSON.stringify({ title: "Привет, мир" }));
  const split = bytes.indexOf(Buffer.from("П")) + 1;
  await new Promise<void>((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port, path: "/api/settings", method: "PUT", headers: { "Content-Type": "application/json" }, agent: false },
      (res) => {
        res.resume();
        res.on("end", () => (res.statusCode === 200 ? resolve() : reject(new Error(`status ${res.statusCode}`))));
      },
    );
    req.on("error", reject);
    req.write(bytes.subarray(0, split));
    setTimeout(() => req.end(bytes.subarray(split)), 50);
  });
  assert.deepEqual(calls.settings.at(-1), { title: "Привет, мир" });
});
