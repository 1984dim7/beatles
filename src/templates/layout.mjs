// 全ページ共通の外枠: CSP、OGP、マストヘッド、凡例ストリップ、フッター
import { html, toString, safeUrl } from "../lib/html.mjs";
import { t, both } from "../lib/i18n.mjs";
import { MEMBERS, MEMBER_NAME, MEMBER_INITIAL, REPO, SITE } from "../lib/data.mjs";

// SVG の確率帯は属性で描くので style-src に 'unsafe-inline' は要らない。
// ジャケットは Spotify の CDN と Cover Art Archive（archive.org へリダイレクト）だけ。
export const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' https://i.scdn.co https://*.spotifycdn.com https://coverartarchive.org https://archive.org https://*.archive.org",
  "connect-src https://open.spotify.com",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join("; ");

const FONTS =
  "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&family=IBM+Plex+Mono:wght@400;500&family=Shippori+Mincho:wght@400;600&display=swap";

export function legend() {
  return html`<ul class="legend" aria-label="${both("legendLabel")}">
    ${MEMBERS.map(
      (m) => html`<li class="legend__item"><span class="chip chip--${m}" aria-hidden="true">${MEMBER_INITIAL[m]}</span><span class="legend__name">${MEMBER_NAME[m]}</span></li>`,
    )}
  </ul>`;
}

export function langToggle() {
  return html`<button class="lang-toggle mono" type="button" data-lang-toggle hidden aria-label="Language / 言語">
    <span class="lang-toggle__opt" data-lang-opt="ja">日本語</span><span class="lang-toggle__sep" aria-hidden="true">/</span><span class="lang-toggle__opt" data-lang-opt="en">English</span>
  </button>`;
}

export function page({ prefix, path, title, description, ogImage, masthead, body, strip, noindex = false, bodyClass = "" }) {
  const url = SITE + path;
  return (
    "<!DOCTYPE html>\n" +
    toString(html`<html lang="ja" data-lang="ja">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${title}</title>
<meta name="description" content="${description}">
${noindex ? html`<meta name="robots" content="noindex">` : ""}
<link rel="canonical" href="${url}">
<meta property="og:site_name" content="Beatles Vocal Attribution — dim7.jp">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE + ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F5F1E6">
<link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="${prefix}assets/style.css">
<script type="module" src="${prefix}assets/app.js"></script>
</head>
<body class="${bodyClass}">
<a class="skip-link" href="#main">${t("skipToContent")}</a>
${masthead ?? ""}
${strip ?? ""}
${body}
<footer class="colophon">
  <div class="colophon__inner">
    <p class="colophon__mark mono">BVA · dim7.jp/beatles · 1962–1970</p>
    <p class="colophon__license">${t("license")}</p>
    <ul class="colophon__links">
      <li><a href="${prefix}data/albums.json">${t("openData")}</a></li>
      <li><a href="${safeUrl(`${REPO}/blob/main/METHODOLOGY.md`)}" rel="noopener noreferrer">${t("methodology")}</a></li>
      <li><a href="${safeUrl(`${REPO}/blob/main/CONTRIBUTING.md`)}" rel="noopener noreferrer">${t("contributing")}</a></li>
      <li><a href="${safeUrl(REPO)}" rel="noopener noreferrer">${t("source_code")}</a></li>
    </ul>
  </div>
</footer>
</body>
</html>
`)
  );
}

export function strip({ prefix, yearLinks = true, home = false }) {
  return html`<nav class="strip" aria-label="${both("stripLabel")}">
  <div class="strip__inner">
    ${legend()}
    ${yearLinks
      ? html`<ol class="years mono">
      ${["1963", "1964", "1965", "1966", "1967", "1968", "1969", "1970"].map(
        (y) => html`<li><a href="${home ? "" : prefix}#y${y}">’${y.slice(2)}</a></li>`,
      )}
      <li><a href="${home ? "" : prefix}#era-pm">PM</a></li>
    </ol>`
      : ""}
  </div>
</nav>`;
}
