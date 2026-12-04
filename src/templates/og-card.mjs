// 1200×630 のセッションシート風 OGP カード（SVG → resvg で PNG 化）
// 日本語フォントの有無に左右されないよう、カード内の文字は英数字だけにする。
import { esc } from "../lib/html.mjs";
import { MEMBERS, MEMBER_INITIAL, percent, monthYear, catalogueShort, positionLabel } from "../lib/data.mjs";

const C = {
  paper: "#F5F1E6",
  vellum: "#EBE4D3",
  ink: "#181614",
  ink2: "#433E37",
  muted: "#696258",
  hair: "#CFC7B4",
  john: "#B23A29",
  paul: "#1D4E78",
  george: "#2B6E5D",
  ringo: "#D4962A",
};
const SERIF = "Cormorant Garamond, EB Garamond, Georgia, Times New Roman, Liberation Serif, DejaVu Serif, serif";
const MONO = "IBM Plex Mono, Menlo, DejaVu Sans Mono, Liberation Mono, monospace";
const LABEL_INK = { john: C.paper, paul: C.paper, george: C.paper, ringo: C.ink };

// 太字イタリックのセリフ体の平均字幅（em）。CI の DejaVu Serif が一番広いので、それに合わせる
const CHAR_EM = 0.6;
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
  // カードのフォントは欧文だけなので、それ以外の文字（見本の日本語など）は落とす
  const title = rawTitle.replace(/[^\u0000-\u024F\u2000-\u206F]/g, "").replace(/\s+/g, " ").trim();
  // 大きい字から試し、1行（小さめの字なら2行）に収まる最大の大きさを使う
  for (const size of [92, 80, 70, 60, 52, 46]) {
    const lines = wrap(title, Math.floor(1060 / (size * CHAR_EM)));
    if (lines.length <= (size >= 70 ? 1 : 2)) return { size, lines };
  }
  return { size: 42, lines: wrap(title, Math.floor(1060 / (42 * CHAR_EM))).slice(0, 2) };
}

function bandSvg(p, x, y, w, h) {
  let cx = x;
  let out = "";
  for (const m of MEMBERS) {
    const sw = p[m] * w;
    if (sw <= 0) continue;
    out += `<rect x="${cx.toFixed(1)}" y="${y}" width="${sw.toFixed(1)}" height="${h}" fill="${C[m]}"/>`;
    if (sw >= 110) {
      out += `<text x="${(cx + sw / 2).toFixed(1)}" y="${y + h / 2 + 8}" text-anchor="middle" font-family="${MONO}" font-size="22" font-weight="500" fill="${LABEL_INK[m]}">${MEMBER_INITIAL[m]} ${percent(p[m])}</text>`;
    }
    cx += sw;
  }
  return out;
}

function hatchBand(x, y, w, h) {
  return `<defs><pattern id="h" patternUnits="userSpaceOnUse" width="12" height="12" patternTransform="rotate(45)"><rect width="12" height="12" fill="${C.paper}"/><line x1="0" y1="0" x2="0" y2="12" stroke="${C.muted}" stroke-width="3"/></pattern></defs>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#h)" stroke="${C.ink}" stroke-width="1.5"/>
  <rect x="${x + w / 2 - 250}" y="${y + h / 2 - 20}" width="500" height="40" fill="${C.paper}"/>
  <text x="${x + w / 2}" y="${y + h / 2 + 8}" text-anchor="middle" font-family="${MONO}" font-size="22" fill="${C.ink2}" letter-spacing="2">UNVERIFIED PRIOR (25% × 4)</text>`;
}

function frame(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${C.paper}"/>
  <rect x="24" y="24" width="1152" height="582" fill="none" stroke="${C.ink}" stroke-width="4"/>
  <rect x="34" y="34" width="1132" height="562" fill="none" stroke="${C.ink}" stroke-width="1.2"/>
  <rect x="34" y="34" width="1132" height="56" fill="${C.vellum}"/>
  <line x1="34" y1="90" x2="1166" y2="90" stroke="${C.ink}" stroke-width="1.2"/>
  <text x="64" y="70" font-family="${MONO}" font-size="20" fill="${C.ink}" letter-spacing="3">EMI STUDIOS · RECORDING SHEET</text>
  <text x="1136" y="70" text-anchor="end" font-family="${MONO}" font-size="20" fill="${C.ink2}" letter-spacing="2">DIM7.JP/BEATLES</text>
  ${inner}
  <line x1="34" y1="540" x2="1166" y2="540" stroke="${C.hair}" stroke-width="1.5"/>
  ${MEMBERS.map((m, i) => `<rect x="${64 + i * 150}" y="556" width="26" height="26" fill="${C[m]}"/><text x="${64 + i * 150 + 13}" y="575" text-anchor="middle" font-family="${MONO}" font-size="16" font-weight="500" fill="${LABEL_INK[m]}">${MEMBER_INITIAL[m]}</text><text x="${64 + i * 150 + 36}" y="575" font-family="${MONO}" font-size="18" fill="${C.ink2}">${m[0].toUpperCase() + m.slice(1)}</text>`).join("")}
  <text x="1136" y="575" text-anchor="end" font-family="${SERIF}" font-style="italic" font-size="26" fill="${C.ink}">Who’s actually singing?</text>
</svg>`;
}

export function songCard(song) {
  const home = song.home;
  const { size, lines } = fitTitle(song.title);
  const titleY = lines.length === 1 ? 250 : 210;
  const meta = home
    ? `${home.album.title.toUpperCase()} · ${catalogueShort(home.album)} · ${positionLabel(home.track).toUpperCase()} · ${home.track.year}`
    : "";
  let body = `<text x="64" y="140" font-family="${MONO}" font-size="20" fill="${C.muted}" letter-spacing="2">${esc(meta)}</text>`;
  body += lines
    .map((l, i) => `<text x="62" y="${titleY + i * size * 1.05}" font-family="${SERIF}" font-style="italic" font-weight="600" font-size="${size}" fill="${C.ink}">${esc(l)}</text>`)
    .join("");
  const top = 340;
  if (song.data) {
    const sections = song.data.sections.slice(0, 3);
    sections.forEach((s, i) => {
      const part = s.parts.find((x) => x.status !== "open") ?? s.parts[0];
      const y = top + i * 62;
      body += `<text x="64" y="${y + 26}" font-family="${MONO}" font-size="18" fill="${C.ink2}">${esc(s.name.toUpperCase().slice(0, 16))}</text>`;
      body += `<text x="64" y="${y + 48}" font-family="${MONO}" font-size="15" fill="${C.muted}">${esc(part.role.toUpperCase().slice(0, 18))}</text>`;
      if (part.status === "open") {
        body += `<rect x="290" y="${y + 6}" width="846" height="44" fill="${C.vellum}" stroke="${C.ink}" stroke-width="1"/><text x="713" y="${y + 35}" text-anchor="middle" font-family="${MONO}" font-size="18" fill="${C.muted}">UNVERIFIED PRIOR</text>`;
      } else {
        body += bandSvg(part.probabilities, 290, y + 6, 846, 44);
        body += `<rect x="290" y="${y + 6}" width="846" height="44" fill="none" stroke="${C.ink}" stroke-width="1"/>`;
      }
    });
  } else {
    body += hatchBand(64, top + 20, 1072, 90);
    body += `<text x="64" y="${top + 160}" font-family="${MONO}" font-size="20" fill="${C.ink2}" letter-spacing="2">UNCHARTED — EVIDENCE WANTED</text>`;
  }
  return frame(body);
}

export function albumCard(album, chartedCount) {
  const { size, lines } = fitTitle(album.title);
  const titleY = lines.length === 1 ? 270 : 230;
  let body = `<text x="64" y="140" font-family="${MONO}" font-size="20" fill="${C.muted}" letter-spacing="2">${esc(`${album.catalog_number} · ${album.label.toUpperCase()} · ${monthYear(album.release_date)}`)}</text>`;
  body += lines
    .map((l, i) => `<text x="62" y="${titleY + i * size * 1.05}" font-family="${SERIF}" font-style="italic" font-weight="600" font-size="${size}" fill="${C.ink}">${esc(l)}</text>`)
    .join("");
  body += `<text x="64" y="420" font-family="${MONO}" font-size="24" fill="${C.ink2}" letter-spacing="2">${album.tracks.length} TRACKS · ${chartedCount} CHARTED</text>`;
  body += `<text x="64" y="470" font-family="${MONO}" font-size="18" fill="${C.muted}" letter-spacing="2">WHICH BEATLE SINGS WHICH PART — PROBABILITIES WITH CITED EVIDENCE</text>`;
  return frame(body);
}

export function siteCard(stats) {
  let body = `<text x="62" y="250" font-family="${SERIF}" font-style="italic" font-weight="600" font-size="96" fill="${C.ink}">Who’s Actually Singing?</text>`;
  body += `<text x="64" y="320" font-family="${MONO}" font-size="24" fill="${C.ink2}" letter-spacing="3">BEATLES VOCAL ATTRIBUTION · 1962–1970</text>`;
  body += `<text x="64" y="380" font-family="${MONO}" font-size="20" fill="${C.muted}" letter-spacing="2">${stats.releases} RELEASES · ${stats.tracks} TRACKS · ${stats.charted} CHARTED</text>`;
  body += bandSvg({ john: 0.25, paul: 0.25, george: 0.25, ringo: 0.25 }, 64, 430, 1072, 56);
  body += `<rect x="64" y="430" width="1072" height="56" fill="none" stroke="${C.ink}" stroke-width="1.2"/>`;
  return frame(body);
}
