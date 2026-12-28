import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { html, toString } from "../lib/html.mjs";
import { REPO, SITE, KOFI } from "../lib/data.mjs";

export const BRAND = "Who’s That Beatle?";
const UMAMI_ID = "86235923-9d3f-4165-990f-37a9259ba37f";
export const hash = bytes => createHash("sha256").update(bytes).digest("hex").slice(0,10);
const asset = name => new URL("../../assets/"+name,import.meta.url);
const versioned = name => "assets/"+name+"?v="+hash(readFileSync(asset(name)));
export const font = versioned("fonts/archivo.woff2");
export const stylesheet = readFileSync(asset("style.css"),"utf8").replace("fonts/archivo.woff2",font.slice("assets/".length));
const css = "assets/style.css?v="+hash(stylesheet);
const js = versioned("app.js");
const icon = versioned("favicon.svg");
const voteModule = existsSync(asset("votes.js")) ? versioned("votes.js") : null;
export const apiBase = voteModule && process.env.WTB_API_BASE?.trim() || "";
const apiOrigin = apiBase && apiBase !== "." ? new URL(apiBase).origin : "";
export const CSP = [
  "default-src 'none'",
  "script-src 'self' https://cloud.umami.is https://www.youtube.com",
  "frame-src https://www.youtube.com",
  "style-src 'self'", "font-src 'self'",
  "img-src 'self' https://i.scdn.co https://*.spotifycdn.com https://coverartarchive.org https://archive.org https://*.archive.org",
  "connect-src 'self' https://open.spotify.com https://gateway.umami.is" + (apiOrigin ? " "+apiOrigin : ""),
  "base-uri 'none'", "form-action 'none'", "object-src 'none'",
].join("; ");

function mast(prefix, path) {
  const nav = [["#discography","Songs"],["questions/","Open questions"],["findings/","Findings"],["method/","How we know"]];
  return html`<header class="mast">
    <a href="${prefix}" class="brand"><img width="32" height="30" alt="" src="${prefix}${icon}">${BRAND}</a>
    <nav aria-label="Main">${nav.map(([url,label])=>html`<a href="${prefix}${url}" ${path===url ? html`aria-current="page"` : ""}>${label}</a>`)}</nav>
    <div class="search enhance" role="search" data-search="${prefix}">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M12 12l6 6"/></svg>
      <input type="search" role="combobox" aria-label="Search songs" aria-expanded="false" aria-controls="matches" aria-autocomplete="list" autocomplete="off" placeholder="Search">
      <ul id="matches" role="listbox" aria-label="Songs" hidden></ul>
    </div>
  </header>`;
}

export function page({prefix,path,title,description,ogImage="og/site.png",body,noindex=false,bodyClass=""}) {
  const url = SITE + path;
  return "<!DOCTYPE html>\n"+toString(html`<html lang="en">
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
<meta property="og:image" content="${SITE+ogImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ffffff">
<link rel="icon" href="${prefix}${icon}" type="image/svg+xml">
<link rel="preload" href="${prefix}${font}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${prefix}${css}">
<script type="module" src="${prefix}${js}"></script>
<script defer src="https://cloud.umami.is/script.js" data-website-id="${UMAMI_ID}" data-domains="dim7.jp"></script>
</head>
<body class="${bodyClass}" ${apiBase ? html`data-api="${apiBase}" data-votes="${prefix}${voteModule}"` : ""}>
<a class="skip-link" href="#main">Skip to content</a>
${mast(prefix,path)}
${body}
<footer class="foot"><a href="https://dim7.jp/">dim7.jp</a><a href="${prefix}method/#licences">Licences</a><a href="${REPO}">Source code</a><a href="${KOFI}" data-umami-event="beatles-support">Support on Ko-fi</a></footer>
</body></html>`);
}
