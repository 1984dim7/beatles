// Build the static site into dist/: npm run build
//   --offline       Skip network requests (do not query Spotify oEmbed or read cover cache)
//   --with-example  Emit examples/song.example.json at dist/songs/example-song/ (local preview, noindex)
//   --no-og         Skip OGP PNG generation
//
// Output: index.html, albums/<id>/, songs/<id>/, og/*.png, assets/, data/, schema/, sitemap.xml, 404.html
import { mkdirSync, rmSync, writeFileSync, readFileSync, cpSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadCatalogue, albumYear, SITE } from "../src/lib/data.mjs";
import { html } from "../src/lib/html.mjs";
import { page } from "../src/templates/layout.mjs";
import { discography } from "../src/templates/discography.mjs";
import { albumPage } from "../src/templates/album-page.mjs";
import { dossier } from "../src/templates/song-dossier.mjs";
import { songCard, albumCard, siteCard } from "../src/templates/og-card.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const args = new Set(process.argv.slice(2));
const OFFLINE = args.has("--offline") || process.env.BUILD_OFFLINE === "1";
const WITH_EXAMPLE = args.has("--with-example");
const NO_OG = args.has("--no-og");
const t0 = Date.now();

const cat = loadCatalogue(root, { withExample: WITH_EXAMPLE });

// ─── Cover layer 1: resolve Spotify oEmbed thumbnail_url at build time ───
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
  if (OFFLINE) return { covers, note: "offline: skipped Spotify oEmbed (Cover Art Archive / typographic sleeve)" };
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
  const queue = [...jobs];
  await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await queue.shift()(); }));
  mkdirSync(dirname(CACHE_FILE), { recursive: true });
  writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2));
  const want = jobs.length;
  return { covers, note: `Spotify oEmbed: ${covers.size}/${want} resolved (fallback: Cover Art Archive → typographic sleeve)` };
}

// ─── Emit pages ──────────────────────────────────────────────────
const write = (rel, content) => {
  const p = join(dist, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
};

const { covers, note: coverNote } = await resolveCovers();
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const siteDescription =
  "Which Beatle sings which part? Model output, documentary sources, session records, and close listening—laid side by side and published as probabilities.";

// Home
write(
  "index.html",
  page({
    prefix: "./",
    path: "",
    title: "Who’s That Beatle? — Beatles Vocal Attribution | dim7.jp",
    description: siteDescription,
    ogImage: "og/site.png",
    body: discography(cat, "./", covers),
    bodyClass: "page-home",
    home: true,
  }),
);

// Dedicated album pages
for (const album of cat.albums) {
  const prefix = "../../";
  const charted = album.tracks.filter((tr) => !tr.is_instrumental && cat.songs.get(tr.song_id).summary).length;
  write(
    `albums/${album.id}/index.html`,
    page({
      prefix,
      path: `albums/${album.id}/`,
      title: `${album.title} (${albumYear(album)}) — Who’s That Beatle?`,
      description: `${album.title}${album.catalog_number ? ` (${album.catalog_number})` : ""} — vocal attribution probabilities and cited evidence across ${album.tracks.length} tracks (${charted} charted).`,
      ogImage: `og/albums/${album.id}.png`,
      body: albumPage(album, cat, prefix, covers.get(album.id)),
      bodyClass: "page-album",
    }),
  );
}

// Song pages (all non-instrumental tracks; uncharted songs invite evidence)
const songPages = [...cat.songs.values()].filter((s) => !s.home.track.is_instrumental);
if (cat.example) songPages.push(cat.example);
for (const song of songPages) {
  const prefix = "../../";
  const albumTitle = song.home?.album.title ?? song.data?.album ?? "Example";
  const description = song.data
    ? `${song.title} (${albumTitle}): vocal attribution probabilities and cited evidence across ${song.summary.parts} ${song.summary.parts === 1 ? "part" : "parts"}.`
    : `${song.title} (${albumTitle}) is currently uncharted. Submit documentary, session, or listening evidence to attribute each vocal part.`;
  write(
    `songs/${song.id}/index.html`,
    page({
      prefix,
      path: `songs/${song.id}/`,
      title: `${song.title} — Who’s That Beatle?`,
      description,
      ogImage: `og/${song.id}.png`,
      body: dossier(song, prefix),
      noindex: Boolean(song.isExample),
      bodyClass: "page-song",
    }),
  );
}

// 404 (served from any depth, so use absolute base /beatles/)
write(
  "404.html",
  page({
    prefix: "/beatles/",
    path: "404.html",
    title: "Page not found — Who’s That Beatle?",
    description: siteDescription,
    ogImage: "og/site.png",
    noindex: true,
    body: html`<main id="main" class="not-found"><p class="not-found__code mono">404</p><h1 class="not-found__title">Page not found</h1><p class="not-found__body">The requested release or song page could not be found.</p><p class="not-found__cta"><a class="btn" href="/beatles/">← Back to home</a></p></main>`,
    bodyClass: "page-404",
  }),
);

// Static assets & open data
cpSync(join(root, "assets"), join(dist, "assets"), { recursive: true });
mkdirSync(join(dist, "data/songs"), { recursive: true });
for (const f of ["albums.json", "index.json", "voicemap.json", "LICENSE"]) cpSync(join(root, "data", f), join(dist, "data", f));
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

// ─── OGP PNG cards ───────────────────────────────────────────────
let ogCount = 0;
if (!NO_OG) {
  const { Resvg } = await import("@resvg/resvg-js");
  const FONT_CANDIDATES = [
    "/System/Library/Fonts/Supplemental/Georgia.ttf",
    "/System/Library/Fonts/Supplemental/Georgia Bold.ttf",
    "/System/Library/Fonts/HelveticaNeue.ttc",
    "/System/Library/Fonts/Menlo.ttc",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf",
  ];
  const fontFiles = FONT_CANDIDATES.filter((f) => existsSync(f));
  const font = fontFiles.length
    ? { fontFiles, loadSystemFonts: false, defaultFontFamily: fontFiles.some((f) => f.includes("HelveticaNeue")) ? "Helvetica Neue" : "Liberation Sans" }
    : { loadSystemFonts: true, defaultFontFamily: "sans-serif" };
  const render = (svg) => new Resvg(svg, { fitTo: { mode: "width", value: 1200 }, font }).render().asPng();
  const png = (rel, svg) => {
    write(rel, render(svg));
    ogCount++;
  };
  png("og/site.png", siteCard(cat.stats));
  for (const album of cat.albums) {
    png(
      `og/albums/${album.id}.png`,
      albumCard(album, album.tracks.filter((tr) => !tr.is_instrumental && cat.songs.get(tr.song_id).summary).length),
    );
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
