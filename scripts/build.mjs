// 静的サイトを dist/ に書き出す: npm run build
//   --offline       外部への通信をしない（Spotify oEmbed を引かず、キャッシュも使わない）
//   --with-example  examples/song.example.json を dist/songs/example-song/ に出す（ローカル確認用、noindex）
//   --no-og         OGP 画像を作らない
//
// 出力: index.html, albums/<id>/, songs/<id>/, og/*.png, assets/, data/, schema/, sitemap.xml, 404.html
import { mkdirSync, rmSync, writeFileSync, readFileSync, cpSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCatalogue, SITE } from "../src/lib/data.mjs";
import { html } from "../src/lib/html.mjs";
import { page, strip } from "../src/templates/layout.mjs";
import { discography, masthead } from "../src/templates/discography.mjs";
import { dossier, dossierMasthead } from "../src/templates/song-dossier.mjs";
import { songCard, albumCard, siteCard } from "../src/templates/og-card.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const args = new Set(process.argv.slice(2));
const OFFLINE = args.has("--offline") || process.env.BUILD_OFFLINE === "1";
const WITH_EXAMPLE = args.has("--with-example");
const NO_OG = args.has("--no-og");
const t0 = Date.now();

const cat = loadCatalogue(root, { withExample: WITH_EXAMPLE });

// ─── ジャケット第1層: Spotify oEmbed の thumbnail_url をビルド時に解決 ───
const COVER_HOST = /^(i\.scdn\.co|[a-z0-9-]+\.spotifycdn\.com)$/;
const CACHE_FILE = join(root, ".cache/oembed.json");
const CACHE_TTL = 7 * 24 * 3600 * 1000;

function allowedCover(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && COVER_HOST.test(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

async function oembed(spotifyId) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  try {
    const target = `https://open.spotify.com/album/${spotifyId}`;
    const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(target)}`, {
      signal: ctrl.signal,
      headers: { "User-Agent": "beatles-vocal-attribution-build (+https://dim7.jp/beatles/)" },
    });
    if (!res.ok) return null;
    const json = await res.json();
    return allowedCover(json.thumbnail_url);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function resolveCovers() {
  const covers = new Map();
  if (OFFLINE) return { covers, note: "offline: Spotify を引かず Cover Art Archive / 代替ジャケットのみ" };
  let cache = {};
  try {
    cache = JSON.parse(readFileSync(CACHE_FILE, "utf8"));
  } catch {}
  const now = Date.now();
  const jobs = cat.albums
    .filter((a) => a.external_ids.spotify_album_id)
    .map((a) => async () => {
      const id = a.external_ids.spotify_album_id;
      const hit = cache[id];
      if (hit && now - hit.at < CACHE_TTL && allowedCover(hit.url)) return covers.set(a.id, hit.url);
      const url = await oembed(id);
      if (url) {
        cache[id] = { url, at: now };
        covers.set(a.id, url);
      }
    });
  // 同時 4 本まで
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await queue.shift()(); }));
  mkdirSync(dirname(CACHE_FILE), { recursive: true });
  writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
  const want = jobs.length;
  return { covers, note: `Spotify oEmbed: ${covers.size}/${want} 解決（残りは Cover Art Archive → 代替ジャケット）` };
}

// ─── 書き出し ────────────────────────────────────────────────
const write = (rel, content) => {
  const p = join(dist, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
};

const { covers, note: coverNote } = await resolveCovers();
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const siteDescription =
  "ビートルズの各パートを誰が歌っているのか。音源分離と機械学習、文献、セッション記録、耳の分析を合わせて確率で検証する公開プロジェクト。 / Which Beatle sings which part, with probabilities and cited evidence.";

// トップ
write(
  "index.html",
  page({
    prefix: "./",
    path: "",
    title: "結局誰が歌ってるの？ — Beatles Vocal Attribution | dim7.jp",
    description: siteDescription,
    ogImage: "og/site.png",
    masthead: masthead(cat.stats),
    strip: strip({ prefix: "./", home: true }),
    body: discography(cat, "./", covers),
    bodyClass: "page-home",
  }),
);

// アルバムのパーマリンク（そのアルバムが開いた状態）
for (const album of cat.albums) {
  const prefix = "../../";
  const charted = album.tracks.filter((tr) => cat.songs.get(tr.song_id).summary).length;
  write(
    `albums/${album.id}/index.html`,
    page({
      prefix,
      path: `albums/${album.id}/`,
      title: `${album.title} (${album.year}) — 誰が歌ってる？ | Beatles Vocal Attribution`,
      description: `${album.title}（${album.catalog_number}）全${album.tracks.length}曲の、各パートを誰が歌っているかの推定と根拠。${charted}曲を解析済み。`,
      ogImage: `og/albums/${album.id}.png`,
      masthead: masthead(cat.stats),
      strip: strip({ prefix, home: true }),
      body: discography(cat, prefix, covers, { openAlbum: album.id }),
      bodyClass: "page-album",
    }),
  );
}

// 曲ページ（インストゥルメンタルを除く全曲。未解析の曲も根拠の入口として出す）
const songPages = [...cat.songs.values()].filter((s) => !s.home.track.is_instrumental);
if (cat.example) songPages.push(cat.example);
for (const song of songPages) {
  const prefix = "../../";
  const albumTitle = song.home?.album.title ?? "Example";
  const description = song.data
    ? `${song.title}（${albumTitle}）の各パートを誰が歌っているか: ${song.summary.parts}パートの確率と根拠。`
    : `${song.title}（${albumTitle}）はまだ未解析です。どのパートを誰が歌っているか、根拠を募集しています。`;
  write(
    `songs/${song.id}/index.html`,
    page({
      prefix,
      path: `songs/${song.id}/`,
      title: `${song.title} — 誰が歌ってる？ | Beatles Vocal Attribution`,
      description,
      ogImage: `og/${song.id}.png`,
      masthead: dossierMasthead(song, prefix),
      strip: strip({ prefix }),
      body: dossier(song, prefix),
      noindex: Boolean(song.isExample),
      bodyClass: "page-song",
    }),
  );
}

// 404（どの深さでも開かれるので絶対パス）
write(
  "404.html",
  page({
    prefix: "/beatles/",
    path: "404.html",
    title: "Not found — Beatles Vocal Attribution",
    description: siteDescription,
    ogImage: "og/site.png",
    noindex: true,
    body: html`<main id="main" class="dossier"><header class="dossier__head"><p class="dossier__kicker mono">404 · NO SUCH TAKE</p><h1 class="dossier__title">This take was never recorded.</h1></header><p><a class="btn" href="/beatles/">← Discography</a></p></main>`,
  }),
);

// 静的ファイルと公開データ
cpSync(join(root, "assets"), join(dist, "assets"), { recursive: true });
mkdirSync(join(dist, "data/songs"), { recursive: true });
for (const f of ["albums.json", "index.json", "LICENSE"]) cpSync(join(root, "data", f), join(dist, "data", f));
for (const f of readdirSync(join(root, "data/songs")).filter((x) => x.endsWith(".json"))) {
  cpSync(join(root, "data/songs", f), join(dist, "data/songs", f));
}
cpSync(join(root, "schema"), join(dist, "schema"), { recursive: true });
write(".nojekyll", "");

const urls = ["", ...cat.albums.map((a) => `albums/${a.id}/`), ...songPages.filter((s) => !s.isExample).map((s) => `songs/${s.id}/`)];
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc></url>`).join("\n")}\n</urlset>\n`,
);
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);

// ─── OGP 画像 ────────────────────────────────────────────────
let ogCount = 0;
if (!NO_OG) {
  const { Resvg } = await import("@resvg/resvg-js");
  // システムフォントの全走査は1枚ごとに重いので、見つかったフォントファイルだけを渡す
  const FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Georgia.ttf",
    "/System/Library/Fonts/Supplemental/Georgia Italic.ttf",
    "/System/Library/Fonts/Supplemental/Georgia Bold Italic.ttf",
    "/System/Library/Fonts/Supplemental/Times New Roman Italic.ttf",
    "/System/Library/Fonts/Menlo.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-BoldItalic.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSerif-BoldItalic.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
  ];
  const fontFiles = FONT_CANDIDATES.filter((f) => existsSync(f));
  const font = fontFiles.length
    ? { fontFiles, loadSystemFonts: false, defaultFontFamily: "Georgia" }
    : { loadSystemFonts: true, defaultFontFamily: "serif" };
  const render = (svg) => new Resvg(svg, { fitTo: { mode: "width", value: 1200 }, font }).render().asPng();
  const png = (rel, svg) => {
    write(rel, render(svg));
    ogCount++;
  };
  png("og/site.png", siteCard(cat.stats));
  for (const album of cat.albums) {
    png(`og/albums/${album.id}.png`, albumCard(album, album.tracks.filter((tr) => cat.songs.get(tr.song_id).summary).length));
  }
  for (const song of songPages) png(`og/${song.id}.png`, songCard(song));
}

console.log(
  [
    `built dist/ in ${((Date.now() - t0) / 1000).toFixed(1)}s`,
    `  pages: 1 index + ${cat.albums.length} albums + ${songPages.length} songs`,
    `  og images: ${ogCount}`,
    `  covers: ${coverNote}`,
  ].join("\n"),
);
