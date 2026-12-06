// 1200×630 Modern Editorial OGP cards (SVG rendered via resvg to PNG)
import { esc } from "../lib/html.mjs";
import { MEMBERS, MEMBER_INITIAL, MEMBER_NAME, percent, monthYear, catalogueShort, positionLabel } from "../lib/data.mjs";

const C = {
  bg: "#F8F6F1",
  surface: "#FFFFFF",
  subtle: "#EFECE4",
  ink: "#141413",
  ink2: "#4A4843",
  muted: "#737068",
  border: "#E2DDD3",
  borderStrong: "#C5BEB0",
  john: "#B23A29",
  paul: "#1D4E78",
  george: "#2B6E5D",
  ringo: "#D4962A",
};
const SERIF = "Newsreader, Georgia, Liberation Serif, DejaVu Serif, serif";
const SANS = "Inter, -apple-system, Helvetica Neue, Liberation Sans, DejaVu Sans, sans-serif";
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
    const lines = wrap(title, Math.floor(1056 / (size * CHAR_EM)));
    if (lines.length <= (size >= 68 ? 1 : 2)) return { size, lines };
  }
  return { size: 42, lines: wrap(title, Math.floor(1056 / (42 * CHAR_EM))).slice(0, 2) };
}

function bandSvg(p, x, y, w, h) {
  let cx = x;
  let out = "";
  for (const m of MEMBERS) {
    const sw = p[m] * w;
    if (sw <= 0) continue;
    out += `<rect x="${cx.toFixed(1)}" y="${y}" width="${sw.toFixed(1)}" height="${h}" fill="${C[m]}"/>`;
    if (sw >= 110) {
      out += `<text x="${(cx + sw / 2).toFixed(1)}" y="${y + h / 2 + 7}" text-anchor="middle" font-family="${SANS}" font-size="20" font-weight="500" fill="${LABEL_INK[m]}">${MEMBER_INITIAL[m]} ${percent(p[m])}</text>`;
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
  <rect x="36" y="36" width="1128" height="558" fill="${C.surface}" stroke="${C.border}" stroke-width="1"/>
  <text x="72" y="80" font-family="${SANS}" font-size="20" font-weight="500" fill="${C.ink2}">Beatles Vocal Attribution</text>
  <text x="1128" y="80" text-anchor="end" font-family="${SANS}" font-size="18" fill="${C.muted}">dim7.jp/beatles</text>
  <line x1="72" y1="102" x2="1128" y2="102" stroke="${C.border}" stroke-width="1"/>
  ${inner}
  <line x1="72" y1="530" x2="1128" y2="530" stroke="${C.border}" stroke-width="1"/>
  ${MEMBERS.map((m, i) => `<rect x="${72 + i * 145}" y="550" width="24" height="24" rx="3" fill="${C[m]}"/><text x="${72 + i * 145 + 12}" y="567" text-anchor="middle" font-family="${SANS}" font-size="14" font-weight="500" fill="${LABEL_INK[m]}">${MEMBER_INITIAL[m]}</text><text x="${72 + i * 145 + 34}" y="568" font-family="${SANS}" font-size="18" fill="${C.ink2}">${MEMBER_NAME[m]}</text>`).join("")}
  <text x="1128" y="568" text-anchor="end" font-family="${SERIF}" font-size="24" font-weight="500" fill="${C.ink}">Who’s Singing?</text>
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
  let body = `<text x="72" y="152" font-family="${SANS}" font-size="19" fill="${C.muted}">${esc(meta)}</text>`;
  body += lines
    .map((l, i) => `<text x="70" y="${titleY + i * size * 1.1}" font-family="${SERIF}" font-weight="600" font-size="${size}" fill="${C.ink}">${esc(l)}</text>`)
    .join("");
  const top = 338;
  if (song.data) {
    const sections = song.data.sections.slice(0, 3);
    sections.forEach((s, i) => {
      const part = s.parts.find((x) => x.status !== "open") ?? s.parts[0];
      const y = top + i * 58;
      body += `<text x="72" y="${y + 23}" font-family="${SANS}" font-size="17" font-weight="500" fill="${C.ink}">${esc(clip(s.name, 22))}</text>`;
      body += `<text x="72" y="${y + 43}" font-family="${SANS}" font-size="14" fill="${C.muted}">${esc(clip(part.role, 26))}</text>`;
      if (part.status === "open") {
        body += `<rect x="300" y="${y + 6}" width="828" height="40" fill="${C.subtle}" stroke="${C.borderStrong}" stroke-width="1"/><text x="714" y="${y + 32}" text-anchor="middle" font-family="${SANS}" font-size="16" fill="${C.muted}">Unverified prior</text>`;
      } else {
        body += bandSvg(part.probabilities, 300, y + 6, 828, 40);
        body += `<rect x="300" y="${y + 6}" width="828" height="40" fill="none" stroke="${C.borderStrong}" stroke-width="1"/>`;
      }
    });
  } else {
    body += hatchBand(72, top + 16, 1056, 84);
    body += `<text x="72" y="${top + 142}" font-family="${SANS}" font-size="20" fill="${C.ink2}">Uncharted — evidence wanted</text>`;
  }
  return frame(body);
}

export function albumCard(album, chartedCount) {
  const { size, lines } = fitTitle(album.title);
  const titleY = lines.length === 1 ? 266 : 228;
  const meta = album.release_date
    ? `${album.catalog_number} · ${album.label} · ${monthYear(album.release_date)}`
    : `${album.era_label} · Anthology, BBC sessions & later singles`;
  let body = `<text x="72" y="152" font-family="${SANS}" font-size="19" fill="${C.muted}">${esc(meta)}</text>`;
  body += lines
    .map((l, i) => `<text x="70" y="${titleY + i * size * 1.1}" font-family="${SERIF}" font-weight="600" font-size="${size}" fill="${C.ink}">${esc(l)}</text>`)
    .join("");
  body += `<text x="72" y="408" font-family="${SANS}" font-size="22" fill="${C.ink}">${album.tracks.length} tracks · ${chartedCount} charted</text>`;
  body += `<text x="72" y="454" font-family="${SANS}" font-size="20" fill="${C.ink2}">Vocal attribution probabilities and cited evidence</text>`;
  return frame(body);
}

export function siteCard(stats) {
  let body = `<text x="70" y="250" font-family="${SERIF}" font-weight="600" font-size="88" fill="${C.ink}">Who’s Singing?</text>`;
  body += `<text x="72" y="316" font-family="${SANS}" font-size="24" fill="${C.ink2}">Beatles Vocal Attribution — probabilities and cited evidence</text>`;
  body += `<text x="72" y="372" font-family="${SANS}" font-size="20" fill="${C.muted}">${stats.releases} releases · ${stats.songs} vocal tracks · ${stats.charted} charted</text>`;
  body += bandSvg({ john: 0.25, paul: 0.25, george: 0.25, ringo: 0.25 }, 72, 422, 1056, 52);
  body += `<rect x="72" y="422" width="1056" height="52" fill="none" stroke="${C.borderStrong}" stroke-width="1"/>`;
  return frame(body);
}
