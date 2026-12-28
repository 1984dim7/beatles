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
import { protectTitles } from "../src/lib/names.mjs";
import { questionsPage } from "../src/templates/questions.mjs";
import { methodPage, findingPage, findingsPage } from "../src/templates/research.mjs";
import { page, hash, stylesheet } from "../src/templates/layout.mjs";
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
protectTitles([...cat.songs.values(), ...cat.albums].map((item) => item.title));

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

// Score maps are runtime assets, separate from the open-data export.
function optional(path, fallback) {
  const file = join(root, "data", path);
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;
}
const summaries = optional("scores/index.json", {});
const videos = optional("playback.json", {});
const scoreSchema = join(root,"schema/scores.schema.json");
if (existsSync(scoreSchema)) {
  const schema = JSON.parse(readFileSync(scoreSchema,"utf8"));
  cat.threshold = schema.definitions?.entry?.if?.properties?.checked?.exclusiveMaximum;
}
cat.questions = optional("questions.json", []);
// Strongest first; a finding not listed here (a new one) goes on top.
const order = ["mr-moonlight-low-voice","this-boy-bridge-three-parts","spoil-the-party-low-part","love-me-do-paul-solo","tell-me-why-middle-voice",
  "help-shouts-and-chorus","ticket-to-ride-verse-upper","because-three-parts","little-help-two-backing-lines","lose-that-girl-backing",
  "eight-days-a-week-one-pitch","words-of-love-shared-overtones","yellow-submarine-answering-voice","voice-model-confuses-george-with-john"];
const notes = join(root, "data/findings");
cat.findings = existsSync(notes) ? readdirSync(notes).filter(f=>f.endsWith(".json"))
  .map(f=>optional("findings/"+f)).sort((a,b)=>order.indexOf(a.slug)-order.indexOf(b.slug) || b.date.localeCompare(a.date)) : [];
for (const song of cat.songs.values()) {
  song.questions = cat.questions.filter(q=>q.song===song.id);
  song.findings = cat.findings.filter(f=>f.songs.includes(song.id));
  song.score = optional("scores/"+song.id+".json", null);
  if (song.score) {
    const bytes = JSON.stringify(song.score);
    const path = "assets/maps/"+song.id+".json";
    write(path, bytes);
    song.scoreUrl = path+"?v="+hash(bytes);
    song.stats = summaries[song.id];
    song.playback = videos[song.id];
  }
}

const siteDescription = "Which Beatle sings which part? Follow each vocal line, compare the published accounts and hear the recording.";
const sections = [
  ["method/", "How we know", methodPage(cat), siteDescription],
  ["questions/", "Open questions", questionsPage(cat,"../"), "Compare the evidence for disputed vocal parts and add your own reading."],
  ["findings/", "Findings", findingsPage(cat), "What we heard while mapping the Beatles’ vocal harmonies."],
  ...cat.findings.map(f=>["findings/"+f.slug+"/",f.title,findingPage(f,cat),f.summary]),
];
for (const [path,title,body,description] of sections) {
  write(path+"index.html",page({prefix:"../".repeat(path.split("/").length-1),path,
    title:title+" — Who’s That Beatle?",description,body}));
}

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
      description: `${album.title}${album.catalog_number ? ` (${album.catalog_number})` : ""} — vocal credits and cited evidence across ${album.tracks.length} tracks (${charted} charted).`,
      ogImage: `og/albums/${album.id}.png`,
      body: albumPage(album, cat, prefix, covers.get(album.id)),
      bodyClass: "page-album",
    }),
  );
}

// Song pages (all non-instrumental tracks; uncharted songs invite evidence)
const songPages = [...cat.songs.values()].filter((s) => !s.home.track.is_instrumental);
write("assets/search.json", JSON.stringify(songPages.map(s=>[s.id,s.title]).sort((a,b)=>a[1].localeCompare(b[1],"en"))));
if (cat.example) songPages.push(cat.example);
for (const song of songPages) {
  const prefix = "../../";
  const albumTitle = song.home?.album.title ?? song.data?.album ?? "Example";
  const description = song.score ? `${song.title} (${albumTitle}) — follow the vocal lines by pitch and time and compare the evidence for each singer.` : song.data
    ? `${song.title} (${albumTitle}): vocal credits and cited evidence across ${song.summary.parts} ${song.summary.parts === 1 ? "part" : "parts"}.`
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
    body: html`<main id="main"><h1>Page not found</h1><a class="button" href="/beatles/#discography">Browse songs</a></main>`,
    bodyClass: "page-404",
  }),
);

// Static assets & open data
cpSync(join(root, "assets"), join(dist, "assets"), { recursive: true });
write("assets/style.css",stylesheet);
mkdirSync(join(dist, "data/songs"), { recursive: true });
for (const f of ["albums.json", "index.json", "voicemap.json", "LICENSE"]) if (existsSync(join(root, "data", f))) cpSync(join(root, "data", f), join(dist, "data", f));
for (const f of readdirSync(join(root, "data/songs")).filter((x) => x.endsWith(".json"))) {
  cpSync(join(root, "data/songs", f), join(dist, "data/songs", f));
}
cpSync(join(root, "schema"), join(dist, "schema"), { recursive: true });
write(".nojekyll", "");

const urls = ["", ...sections.map(([path])=>path), ...cat.albums.map((a) => `albums/${a.id}/`), ...songPages.filter((s) => !s.isExample).map((s) => `songs/${s.id}/`)];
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
    `  pages: 1 index + ${cat.albums.length} albums + ${songPages.length} songs + ${sections.length} research pages`,
    `  og images: ${ogCount}`,
    `  covers: ${coverNote}`,
  ].join("\n"),
);
