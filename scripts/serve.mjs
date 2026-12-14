// dist/ を確認するための小さな静的サーバ（依存なし）: npm run dev
// / と /beatles/ の両方で配信する（本番のベースパスと同じ URL でも確かめられるように）
//   --port N           既定 8000（環境変数 PORT でも可）
//   --block-external   外部の画像と通信を CSP で止める（Spotify / Cover Art Archive が落ちたときの代替ジャケット確認用）
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, normalize, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";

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

createServer(async (req, res) => {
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
}).listen(port, () => console.log(`http://localhost:${port}/  (also /beatles/)${BLOCK_EXTERNAL ? "  [external images blocked]" : ""}`));
