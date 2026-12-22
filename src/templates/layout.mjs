// Shared page shell: CSP, OGP metadata, sticky site nav, breadcrumb, member legend, and footer.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { html, toString, safeUrl } from "../lib/html.mjs";
import { MEMBERS, MEMBER_NAME, MEMBER_INITIAL, REPO, SITE, KOFI } from "../lib/data.mjs";

// Probability bands use SVG attributes (x/width %), so style-src does not need 'unsafe-inline'.
// Album sleeves are loaded only from Spotify CDN and Cover Art Archive (redirects to archive.org).
export const CSP = [
  "default-src 'none'",
  "script-src 'self' https://cloud.umami.is",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' https://i.scdn.co https://*.spotifycdn.com https://coverartarchive.org https://archive.org https://*.archive.org",
  "connect-src https://open.spotify.com https://gateway.umami.is",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
].join("; ");

const FONTS =
  "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400&display=swap";

// GitHub Pages lets browsers keep files for ten minutes. A URL that changes with the content keeps a
// new page from being drawn with the previous release's CSS or script.
const versioned = (name) => {
  const bytes = readFileSync(new URL(`../../assets/${name}`, import.meta.url));
  return `assets/${name}?v=${createHash("sha256").update(bytes).digest("hex").slice(0, 10)}`;
};
const STYLE = versioned("style.css");
const SCRIPT = versioned("app.js");

// Umami Cloud, cookieless. The same website as the rest of dim7.jp: filter by the path /beatles to see
// this site alone. data-domains keeps local previews out of the numbers.
const UMAMI_ID = "86235923-9d3f-4165-990f-37a9259ba37f";

export const BRAND = "Who’s That Beatle?";

// One square per member, John to Ringo, in reading order.
const brandMark = html`<span class="brand-mark" aria-hidden="true"><span class="brand-mark__john"></span><span class="brand-mark__paul"></span><span class="brand-mark__george"></span><span class="brand-mark__ringo"></span></span>`;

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
      <a href="${safeUrl(KOFI)}" rel="noopener noreferrer" data-umami-event="beatles-support">Support ↗</a>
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
        <a class="btn support-banner__cta" href="${safeUrl(KOFI)}" rel="noopener noreferrer" data-umami-event="beatles-support">Support on Ko-fi</a>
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
<meta name="theme-color" content="#000000">
<link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="${prefix}${STYLE}">
<script type="module" src="${prefix}${SCRIPT}"></script>
<script defer src="https://cloud.umami.is/script.js" data-website-id="${UMAMI_ID}" data-domains="dim7.jp"></script>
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
      <p class="colophon__license">Visits are counted with Umami, without cookies or advertising trackers.</p>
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
