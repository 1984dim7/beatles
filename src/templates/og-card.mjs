// 1200×630 OGP cards in the Abbey Vellum palette (SVG rendered via resvg to PNG).
// resvg draws with the build machine's local fonts, so every family lists safe fallbacks and the
// layout leaves room for a wider fallback face.
import { esc } from "../lib/html.mjs";
import { MEMBERS, MEMBER_INITIAL, MEMBER_NAME, percent, monthYear, catalogueShort, positionLabel } from "../lib/data.mjs";

const C = {
  bg: "#F3EFE4",
  surface: "#FFFCF4",
  subtle: "#EAE5D9",
  ink: "#1B1917",
  ink2: "#4A453E",
  muted: "#5E594F",
  border: "#DCD6CA",
  borderStrong: "#BDB5A7",
  console: "#1C1A17",
  john: "#B23A29",
  paul: "#1D4E78",
  george: "#246452",
  ringo: "#C78C25",
};
const SERIF = "Fraunces, Newsreader, Georgia, Liberation Serif, DejaVu Serif, serif";
const SANS = "Plus Jakarta Sans, Inter, -apple-system, Helvetica Neue, Liberation Sans, DejaVu Sans, sans-serif";
const MONO = "IBM Plex Mono, ui-monospace, Menlo, DejaVu Sans Mono, monospace";
const LABEL_INK = { john: "#FFFFFF", paul: "#FFFFFF", george: "#FFFFFF", ringo: C.ink };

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
      out += `<text x="${(cx + sw / 2).toFixed(1)}" y="${y + h / 2 + 7}" text-anchor="middle" font-family="${MONO}" font-size="20" font-weight="600" fill="${LABEL_INK[m]}">${MEMBER_INITIAL[m]} ${percent(p[m])}</text>`;
    }
    cx += sw;
  }
  return out;
}

function hatchBand(x, y, w, h) {
  return `<defs><pattern id="h" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)"><rect width="12" height="12" fill="${C.bg}"/><line x1="0" y1="0" x2="0" y2="12" stroke="${C.borderStrong}" stroke-width="2"/></pattern></defs>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#h)" stroke="${C.borderStrong}" stroke-width="1"/>
  <rect x="${x + w / 2 - 220}" y="${y + h / 2 - 18}" width="440" height="36" rx="4" fill="${C.surface}"/>
  <text x="${x + w / 2}" y="${y + h / 2 + 7}" text-anchor="middle" font-family="${SANS}" font-size="20" font-weight="500" fill="${C.ink2}">Unverified prior (25% × 4)</text>`;
}

function frame(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${C.bg}"/>
  <rect x="36" y="36" width="1128" height="558" fill="${C.surface}" stroke="${C.borderStrong}"/>
  <rect x="36" y="36" width="36" height="558" fill="${C.ink}"/>
  <path d="M78 36V594M81 36V594" stroke="${C.borderStrong}"/>
  <path d="M108 101H1128M108 105H1128" stroke="${C.ink}"/>
  <g transform="translate(128 69)">
    <circle r="19" fill="${C.ink}"/>
    ${[6,9,12,15].map(r => `<circle r="${r}" fill="none" stroke="${C.surface}" stroke-width=".7"/>`).join("")}
    <circle r="2" fill="${C.surface}"/>
  </g>
  <text x="164" y="78" font-family="${SERIF}" font-size="24" font-weight="600" fill="${C.ink}">Who’s That Beatle?</text>
  <text x="1128" y="80" text-anchor="end" font-family="${MONO}" font-size="17" fill="${C.muted}">dim7.jp/beatles</text>

  ${inner}
  <line x1="108" y1="530" x2="1128" y2="530" stroke="${C.border}" stroke-width="1" stroke-dasharray="4 4"/>
  ${MEMBERS.map((m, i) => `<rect x="${108 + i * 140}" y="550" width="24" height="24" rx="3" fill="${C[m]}"/><text x="${108 + i * 140 + 12}" y="567" text-anchor="middle" font-family="${MONO}" font-size="14" font-weight="600" fill="${LABEL_INK[m]}">${MEMBER_INITIAL[m]}</text><text x="${108 + i * 140 + 34}" y="568" font-family="${SANS}" font-size="18" fill="${C.ink2}">${MEMBER_NAME[m]}</text>`).join("")}
  <text x="1128" y="568" text-anchor="end" font-family="${MONO}" font-size="15" fill="${C.muted}">VOCAL ATTRIBUTION ARCHIVE</text>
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
    .map((l, i) => `<text x="106" y="${titleY + i * size * 1.1}" font-family="${SERIF}" font-weight="600" font-size="${size}" fill="${C.ink}">${esc(l)}</text>`)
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
    .map((l, i) => `<text x="106" y="${titleY + i * size * 1.1}" font-family="${SERIF}" font-weight="600" font-size="${size}" fill="${C.ink}">${esc(l)}</text>`)
    .join("");
  body += `<text x="108" y="408" font-family="${SANS}" font-size="22" fill="${C.ink}">${album.tracks.length} tracks · ${chartedCount} charted</text>`;
  body += `<text x="108" y="454" font-family="${SANS}" font-size="20" fill="${C.ink2}">Vocal attribution probabilities and cited evidence</text>`;
  return frame(body);
}

export function siteCard(stats) {
  let body = `<text x="106" y="250" font-family="${SERIF}" font-weight="600" font-size="84" fill="${C.ink}">Who’s That Beatle?</text>`;
  body += `<text x="108" y="316" font-family="${SANS}" font-size="24" fill="${C.ink2}">Which Beatle sings which part — probabilities and cited evidence</text>`;
  body += `<text x="108" y="372" font-family="${SANS}" font-size="20" fill="${C.muted}">${stats.releases} releases · ${stats.songs} vocal tracks · ${stats.charted} charted · ${stats.disputedParts} disputed parts</text>`;
  body += `<text x="108" y="411" font-family="${MONO}" font-size="15" fill="${C.muted}">STARTING PROBABILITIES</text>`;
  body += bandSvg({ john: 0.25, paul: 0.25, george: 0.25, ringo: 0.25 }, 108, 422, 1020, 52);
  body += `<rect x="108" y="422" width="1020" height="52" fill="none" stroke="${C.borderStrong}" stroke-width="1"/>`;
  return frame(body);
}
