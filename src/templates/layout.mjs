// Shared page shell: CSP, OGP metadata, sticky site nav, breadcrumb, member legend, and footer.
import { html, toString, safeUrl } from "../lib/html.mjs";
import { MEMBERS, MEMBER_NAME, MEMBER_INITIAL, REPO, SITE, KOFI } from "../lib/data.mjs";

// Probability bands use SVG attributes (x/width %), so style-src does not need 'unsafe-inline'.
// Album sleeves are loaded only from Spotify CDN and Cover Art Archive (redirects to archive.org).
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

// Fraunces carries its SOFT and WONK axes so headings can use font-variation-settings.
const FONTS =
  "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,500..700,0..100,0..1;1,9..144,400..600,0..100,0..1&family=IBM+Plex+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap";

export const BRAND = "Who’s That Beatle?";

// Four record grooves, one per member, outermost John to innermost Ringo, around a cream spindle.
const brandMark = html`<svg class="brand-mark" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" focusable="false">
  <circle class="brand-mark__disc" cx="13" cy="13" r="13"/>
  <circle class="brand-mark__groove brand-mark__groove--john" cx="13" cy="13" r="10.6"/>
  <circle class="brand-mark__groove brand-mark__groove--paul" cx="13" cy="13" r="8.3"/>
  <circle class="brand-mark__groove brand-mark__groove--george" cx="13" cy="13" r="6"/>
  <circle class="brand-mark__groove brand-mark__groove--ringo" cx="13" cy="13" r="3.7"/>
  <circle class="brand-mark__spindle" cx="13" cy="13" r="1.4"/>
</svg>`;

export function legend() {
  return html`<ul class="legend" aria-label="Vocalist legend">
    ${MEMBERS.map(
      (m) =>
        html`<li class="legend__item"><span class="chip chip--${m}" aria-hidden="true">${MEMBER_INITIAL[m]}</span><span class="legend__name">${MEMBER_NAME[m]}</span></li>`,
    )}
  </ul>`;
}

export function siteNav({ prefix, home = false }) {
  const discHref = home ? "#discography" : `${prefix}#discography`;
  return html`<header class="site-nav">
  <div class="site-nav__inner">
    <a class="site-nav__brand" href="${prefix}">${brandMark}<span class="brand-lockup"><span class="brand-lockup__name">${BRAND}</span><span class="brand-lockup__sub mono">dim7.jp</span></span></a>
    <nav class="site-nav__links" aria-label="Primary">
      <a href="${home ? "#charted" : `${prefix}#charted`}">Under review</a>
      <a href="${discHref}">Discography</a>
      <a href="${safeUrl(`${REPO}/blob/main/METHODOLOGY.md`)}" rel="noopener noreferrer">Methodology</a>
      <a href="${safeUrl(`${REPO}/blob/main/CONTRIBUTING.md`)}" rel="noopener noreferrer">Contribute</a>
      <a href="${safeUrl(KOFI)}" rel="noopener noreferrer">Support ↗</a>
    </nav>
  </div>
</header>`;
}

export function breadcrumb(items) {
  return html`<nav class="breadcrumb" aria-label="Breadcrumb">
  <ol class="breadcrumb__list">
    ${items.map((item, i) => {
      const last = i === items.length - 1;
      return html`<li class="breadcrumb__item">${item.href && !last ? html`<a href="${item.href}">${item.label}</a>` : html`<span aria-current="page">${item.label}</span>`}</li>`;
    })}
  </ol>
</nav>`;
}

export function supportBanner() {
  return html`<aside class="support-banner" aria-label="Support this project">
  <div class="support-banner__inner">
    <div class="support-banner__ticket">
      <div class="support-banner__copy">
        <p class="support-banner__kicker mono">Research fund</p>
        <p class="support-banner__title">Independent student research</p>
        <p class="support-banner__body">This student project is ad-free and the data is open. A coffee helps fund the next round of research.</p>
      </div>
      <div class="support-banner__stub">
        <a class="btn support-banner__cta" href="${safeUrl(KOFI)}" rel="noopener noreferrer">Support on Ko-fi</a>
      </div>
    </div>
  </div>
</aside>`;
}

export function page({ prefix, path, title, description, ogImage, body, noindex = false, bodyClass = "", home = false }) {
  const url = SITE + path;
  return (
    "<!DOCTYPE html>\n" +
    toString(html`<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${title}</title>
<meta name="description" content="${description}">
${noindex ? html`<meta name="robots" content="noindex">` : ""}
<link rel="canonical" href="${url}">
<meta property="og:site_name" content="${BRAND} — dim7.jp">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE + ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F3EFE4">
<link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="${prefix}assets/style.css">
<script type="module" src="${prefix}assets/app.js"></script>
</head>
<body class="${bodyClass}">
<a class="skip-link" href="#main">Skip to content</a>
${siteNav({ prefix, home })}
${body}
${supportBanner()}
<footer class="colophon">
  <div class="colophon__inner">
    <div class="colophon__main">
      <p class="colophon__brand">${BRAND} — <a href="https://dim7.jp/">dim7.jp</a></p>
      <p class="colophon__license">Code under MIT; data and evidence text under CC BY 4.0. No cover art is hosted here — sleeves are loaded from Spotify and the Cover Art Archive.</p>
    </div>
    <ul class="colophon__links">
      <li><a href="${prefix}data/albums.json">Open data (JSON)</a></li>
      <li><a href="${safeUrl(`${REPO}/blob/main/METHODOLOGY.md`)}" rel="noopener noreferrer">Methodology</a></li>
      <li><a href="${safeUrl(`${REPO}/blob/main/CONTRIBUTING.md`)}" rel="noopener noreferrer">Contributing</a></li>
      <li><a href="${safeUrl(REPO)}" rel="noopener noreferrer">Source code</a></li>
    </ul>
  </div>
</footer>
</body>
</html>
`)
  );
}
