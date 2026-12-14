// 1200×630 OGP cards in the Choirprint palette (SVG rendered via resvg to PNG): matte black,
// square corners, hairline rules, the four singers and one recording red.
// resvg draws with the build machine's local fonts, so every family lists safe fallbacks and the
// layout leaves room for a wider fallback face.
import { esc } from "../lib/html.mjs";
import { MEMBERS, MEMBER_INITIAL, MEMBER_NAME, percent, monthYear, catalogueShort, positionLabel } from "../lib/data.mjs";

const C = {
  bg: "#000000",
  surface: "#0b0c0e",
  subtle: "#111317",
  ink: "#f1f2f2",
  ink2: "#b4b6b8",
  muted: "#8d9093",
  border: "#242629",
  borderStrong: "#45484c",
  red: "#fb3a32",
  john: "#E85D4A",
  paul: "#5FA8DC",
  george: "#39B38D",
  ringo: "#E5A93B",
};
const SANS = "IBM Plex Sans, Helvetica Neue, Liberation Sans, Arial, DejaVu Sans, sans-serif";
const SERIF = SANS;
const MONO = SANS;
const LABEL_INK = { john: "#000000", paul: "#000000", george: "#000000", ringo: "#000000" };

const CHAR_EM = 0.56;
function wrap(title, maxChars) {
  const lines = [""];
  for (const w of title.split(" ")) {
    const cur = lines[lines.length - 1];
    if (cur && (cur + " " + w).length > maxChars) lines.push(w);
    else lines[lines.length - 1] = (cur + " " + w).trim();
  }
  return lines;
}
function fitTitle(rawTitle) {
  const title = rawTitle.replace(/[^\u0000-\u024F\u2000-\u206F]/g, "").replace(/\s+/g, " ").trim();
  for (const size of [84, 72, 62, 54, 46]) {
    const lines = wrap(title, Math.floor(1020 / (size * CHAR_EM)));
    if (lines.length <= (size >= 68 ? 1 : 2)) return { size, lines };
  }
  return { size: 42, lines: wrap(title, Math.floor(1020 / (42 * CHAR_EM))).slice(0, 2) };
}

function bandSvg(p, x, y, w, h) {
  let cx = x;
  let out = "";
  for (const m of MEMBERS) {
    const sw = p[m] * w;
    if (sw <= 0) continue;
    out += `<rect x="${cx.toFixed(1)}" y="${y}" width="${sw.toFixed(1)}" height="${h}" fill="${C[m]}"/>`;
    if (sw >= 110) {
      out += `<text x="${(cx + sw / 2).toFixed(1)}" y="${y + h / 2 + 7}" text-anchor="middle" font-family="${MONO}" font-size="20" font-weight="700" fill="${LABEL_INK[m]}">${MEMBER_INITIAL[m]} ${percent(p[m])}</text>`;
    }
    cx += sw;
  }
  return out;
}

function hatchBand(x, y, w, h) {
  return `<defs><pattern id="h" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)"><rect width="12" height="12" fill="${C.bg}"/><line x1="0" y1="0" x2="0" y2="12" stroke="${C.borderStrong}" stroke-width="2"/></pattern></defs>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#h)" stroke="${C.borderStrong}" stroke-width="1"/>
  <rect x="${x + w / 2 - 220}" y="${y + h / 2 - 18}" width="440" height="36" fill="${C.surface}" stroke="${C.border}"/>
  <text x="${x + w / 2}" y="${y + h / 2 + 7}" text-anchor="middle" font-family="${SANS}" font-size="20" font-weight="500" fill="${C.ink2}">Unverified prior (25% × 4)</text>`;
}

function frame(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="glow" cx="50%" cy="38%" r="70%">
      <stop offset="0" stop-color="#2a5ca8" stop-opacity="0.28"/>
      <stop offset="0.6" stop-color="#0e1c38" stop-opacity="0.08"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f1f2f2" stop-opacity="0.12"/>
      <stop offset="0.42" stop-color="#4e78b8" stop-opacity="0.7"/>
      <stop offset="0.5" stop-color="#e4ecf8" stop-opacity="0.9"/>
      <stop offset="0.58" stop-color="#4e78b8" stop-opacity="0.4"/>
      <stop offset="1" stop-color="#f1f2f2" stop-opacity="0.12"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="${C.bg}"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect x="36.5" y="36.5" width="1127" height="557" fill="${C.surface}" fill-opacity="0.6" stroke="url(#sheen)"/>
  <line x1="36" y1="104" x2="1164" y2="104" stroke="${C.border}"/>
  <g transform="translate(70 59)">
    <rect width="11" height="11" fill="${C.john}"/><rect x="13" width="11" height="11" fill="${C.paul}"/>
    <rect y="13" width="11" height="11" fill="${C.george}"/><rect x="13" y="13" width="11" height="11" fill="${C.ringo}"/>
  </g>
  <text x="108" y="79" font-family="${SANS}" font-size="22" font-weight="600" fill="${C.ink}">Who’s That Beatle?</text>
  <text x="1128" y="78" text-anchor="end" font-family="${SANS}" font-size="15" font-weight="500" letter-spacing="1.5" fill="${C.muted}">DIM7.JP/BEATLES</text>

  ${inner}
  <line x1="36" y1="530" x2="1164" y2="530" stroke="${C.border}"/>
  ${MEMBERS.map((m, i) => `<rect x="${108 + i * 140}" y="560" width="24" height="4" fill="${C[m]}"/><text x="${108 + i * 140 + 34}" y="568" font-family="${SANS}" font-size="18" font-weight="500" fill="${C.ink}">${MEMBER_NAME[m]}</text>`).join("")}
  <rect x="${1128 - 300}" y="557" width="8" height="8" fill="${C.red}"/>
  <text x="1128" y="567" text-anchor="end" font-family="${SANS}" font-size="14" font-weight="600" letter-spacing="2" fill="${C.muted}">VOCAL ATTRIBUTION ARCHIVE</text>
</svg>`;
}

// Shorten at a word boundary so labels never stop mid-word.
const clip = (text, max) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max / 2 ? cut.lastIndexOf(" ") : cut.length).trimEnd()}…`;
};

export function songCard(song) {
  const home = song.home;
  const { size, lines } = fitTitle(song.title);
  const titleY = lines.length === 1 ? 248 : 212;
  const meta = home
    ? [home.album.title, catalogueShort(home.album), positionLabel(home.track), home.track.year].filter(Boolean).join(" · ")
    : "Song Analysis";
  let body = `<text x="108" y="152" font-family="${SANS}" font-size="19" fill="${C.muted}">${esc(meta)}</text>`;
  body += lines
    .map((l, i) => `<text x="106" y="${titleY + i * size * 1.1}" font-family="${SERIF}" font-weight="500" font-size="${size}" fill="${C.ink}">${esc(l)}</text>`)
    .join("");
  const top = 338;
  if (song.data) {
    const focus = song.summary.focus;
    const sections = [focus.section, ...song.data.sections.filter(s => s !== focus.section)].slice(0, 3);
    sections.forEach((s, i) => {
      const part = s === focus.section ? focus.part : s.parts.find((x) => x.status !== "open") ?? s.parts[0];
      const y = top + i * 58;
      body += `<text x="108" y="${y + 23}" font-family="${SANS}" font-size="17" font-weight="500" fill="${C.ink}">${esc(clip(s.name, 18))}</text>`;
      body += `<text x="108" y="${y + 43}" font-family="${SANS}" font-size="14" fill="${C.muted}">${esc(clip(part.role, 21))}</text>`;
      if (part.status === "open") {
        body += `<rect x="300" y="${y + 6}" width="828" height="40" fill="${C.subtle}" stroke="${C.borderStrong}" stroke-width="1"/><text x="714" y="${y + 32}" text-anchor="middle" font-family="${SANS}" font-size="16" fill="${C.muted}">Unverified prior</text>`;
      } else {
        body += bandSvg(part.probabilities, 300, y + 6, 828, 40);
        body += `<rect x="300" y="${y + 6}" width="828" height="40" fill="none" stroke="${C.borderStrong}" stroke-width="1"/>`;
      }
    });
  } else {
    body += hatchBand(108, top + 16, 1020, 84);
    body += `<text x="108" y="${top + 142}" font-family="${SANS}" font-size="20" fill="${C.ink2}">Uncharted — evidence wanted</text>`;
  }
  return frame(body);
}

export function albumCard(album, chartedCount) {
  const { size, lines } = fitTitle(album.title);
  const titleY = lines.length === 1 ? 266 : 228;
  const meta = album.release_date
    ? `${album.catalog_number} · ${album.label} · ${monthYear(album.release_date)}`
    : `${album.era_label} · Anthology, BBC sessions & later singles`;
  let body = `<text x="108" y="152" font-family="${SANS}" font-size="19" fill="${C.muted}">${esc(meta)}</text>`;
  body += lines
    .map((l, i) => `<text x="106" y="${titleY + i * size * 1.1}" font-family="${SERIF}" font-weight="500" font-size="${size}" fill="${C.ink}">${esc(l)}</text>`)
    .join("");
  body += `<text x="108" y="408" font-family="${SANS}" font-size="22" fill="${C.ink}">${album.tracks.length} tracks · ${chartedCount} charted</text>`;
  body += `<text x="108" y="454" font-family="${SANS}" font-size="20" fill="${C.ink2}">Vocal attribution probabilities and cited evidence</text>`;
  return frame(body);
}

export function siteCard(stats) {
  let body = `<text x="106" y="250" font-family="${SERIF}" font-weight="500" font-size="84" fill="${C.ink}">Who’s That Beatle?</text>`;
  body += `<text x="108" y="316" font-family="${SANS}" font-size="24" fill="${C.ink2}">Which Beatle sings which part — probabilities and cited evidence</text>`;
  body += `<text x="108" y="372" font-family="${SANS}" font-size="20" fill="${C.muted}">${stats.releases} releases · ${stats.songs} vocal tracks · ${stats.charted} charted · ${stats.disputedParts} disputed parts</text>`;
  body += `<text x="108" y="411" font-family="${MONO}" font-size="14" font-weight="600" letter-spacing="2" fill="${C.muted}">STARTING PROBABILITIES</text>`;
  body += bandSvg({ john: 0.25, paul: 0.25, george: 0.25, ringo: 0.25 }, 108, 422, 1020, 52);
  body += `<rect x="108" y="422" width="1020" height="52" fill="none" stroke="${C.borderStrong}" stroke-width="1"/>`;
  return frame(body);
}
