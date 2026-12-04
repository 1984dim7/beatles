// Shared page shell: CSP, OGP metadata, sticky site nav, breadcrumb, member legend, and footer.
import { html, toString, safeUrl } from "../lib/html.mjs";
import { MEMBERS, MEMBER_NAME, MEMBER_INITIAL, REPO, SITE } from "../lib/data.mjs";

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

const FONTS =
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Inter:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&display=swap";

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
    <a class="site-nav__brand" href="${prefix}">Beatles Vocal Attribution</a>
    <nav class="site-nav__links" aria-label="Primary">
      <a href="${discHref}">Discography</a>
      <a href="${safeUrl(`${REPO}/blob/main/METHODOLOGY.md`)}" rel="noopener noreferrer">Methodology</a>
      <a href="${safeUrl(`${REPO}/blob/main/CONTRIBUTING.md`)}" rel="noopener noreferrer">Contribute</a>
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
<meta property="og:site_name" content="Beatles Vocal Attribution — dim7.jp">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE + ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F8F6F1">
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
<footer class="colophon">
  <div class="colophon__inner">
    <div class="colophon__main">
      <p class="colophon__brand">Beatles Vocal Attribution — <a href="https://dim7.jp/">dim7.jp</a></p>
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
