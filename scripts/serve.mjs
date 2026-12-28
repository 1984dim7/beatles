// dist/ を確認するための小さな静的サーバ（依存なし）: npm run dev
// / と /beatles/ の両方で配信する（本番のベースパスと同じ URL でも確かめられるように）
//   --port N           既定 8000（環境変数 PORT でも可）
// WTB_API_BASE=. でビルドすると、ローカルの /api/ を利用する。
//   --block-external   外部の画像と通信を CSP で止める（Spotify / Cover Art Archive が落ちたときの代替ジャケット確認用）
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, normalize, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Readable } from "node:stream";
import { createApi } from "../worker/src/api.mjs";
import { normalizeCatalog } from "../worker/src/catalog.mjs";
import { localStore } from "../worker/src/local.mjs";

const questionsFile = new URL("../data/questions.json", import.meta.url);
const fixtureFile = new URL("../worker/questions.fixture.json", import.meta.url);
const questions = await readFile(questionsFile, "utf8").catch((error) => {
  if (error.code !== "ENOENT") throw error;
  return readFile(fixtureFile, "utf8");
});
const api = createApi(normalizeCatalog(JSON.parse(questions)));
const store = localStore(fileURLToPath(new URL("../.cache/votes.json", import.meta.url)));

const dist = fileURLToPath(new URL("../dist", import.meta.url));
const argv = process.argv.slice(2);
const portArg = argv.indexOf("--port");
const port = Number(portArg >= 0 ? argv[portArg + 1] : process.env.PORT ?? 8000);
const BLOCK_EXTERNAL = argv.includes("--block-external");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".xml": "application/xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

async function resolve(urlPath) {
  let p = decodeURIComponent(urlPath.split("?")[0]);
  if (p.startsWith("/beatles/") || p === "/beatles") p = p.slice("/beatles".length) || "/";
  const full = normalize(join(dist, p));
  if (full !== dist && !full.startsWith(dist + sep)) return null;
  try {
    const st = await stat(full);
    if (st.isDirectory()) {
      if (!urlPath.split("?")[0].endsWith("/")) return { redirect: urlPath.split("?")[0] + "/" };
      return (await stat(join(full, "index.html")).catch(() => null)) ? join(full, "index.html") : null;
    }
    return full;
  } catch {
    return null;
  }
}

async function serveApi(req, res, path) {
  try {
    const host = req.headers.host ?? "";
    if (!/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(host)) {
      res.writeHead(403, { "Cache-Control": "no-store" });
      res.end();
      return;
    }
    const origin = `http://${host}`;
    const hasBody = !["GET", "HEAD", "OPTIONS"].includes(req.method);
    const request = new Request(origin + path, {
      method: req.method,
      headers: req.headers,
      ...(hasBody ? { body: Readable.toWeb(req), duplex: "half" } : {}),
    });
    const response = await api(request, store, {
      ADMIN_TOKEN: process.env.ADMIN_TOKEN,
      IP_SALT: req.method === "POST" ? await store.salt() : undefined,
    }, { allowedOrigin: origin, ip: req.socket.remoteAddress });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  } catch {
    res.writeHead(500, { "Content-Type": TYPES[".json"], "Cache-Control": "no-store" });
    res.end(JSON.stringify({ error: "Internal server error." }));
  }
}

const server = createServer(async (req, res) => {
  const path = req.url ?? "/";
  if (path.startsWith("/api/") || path.startsWith("/beatles/api/")) {
    await serveApi(req, res, path.replace(/^\/beatles/, ""));
    return;
  }
  const file = await resolve(req.url ?? "/");
  if (file?.redirect) {
    res.writeHead(301, { Location: file.redirect });
    res.end();
    return;
  }
  if (!file) {
    res.writeHead(404, { "Content-Type": TYPES[".html"] });
    res.end(await readFile(join(dist, "404.html")).catch(() => "Not found"));
    return;
  }
  res.writeHead(200, {
    "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    ...(BLOCK_EXTERNAL ? { "Content-Security-Policy": "img-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'" } : {}),
  });
  // Keep the restrictive header as a guard. Avoid issuing known external requests in this preview.
  const content = await readFile(file);
  res.end(BLOCK_EXTERNAL && file.endsWith(".html")
    ? content.toString().replace(/<link [^>]*href="https:\/\/fonts\.[^>]*>|<img class="sleeve__img"[^>]*>/g, "")
    : content);
});
server.listen(port, "127.0.0.1", () => console.log(`http://localhost:${server.address().port}/  (also /beatles/)${BLOCK_EXTERNAL ? "  [external images blocked]" : ""}`));
