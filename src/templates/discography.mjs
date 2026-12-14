// Home page: compact hero, Charted & Under Review showcase, and full discography grid.
import { html, safeUrl } from "../lib/html.mjs";
import { ERAS, MEMBERS, MEMBER_INITIAL, MEMBER_NAME, REPO, albumYear, eraOf, evidenceLabel, percent, catalogueShort, positionLabel, pad2 } from "../lib/data.mjs";
import { microBar, stamp } from "./bands.mjs";
import { legend } from "./layout.mjs";
import { trackRow } from "./album-page.mjs";

const CAA = (mbid) => `https://coverartarchive.org/release-group/${mbid}/front-500`;
const YEARS = ["1963", "1964", "1965", "1966", "1967", "1968", "1969", "1970"];
const STATUS_ORDER = { disputed: 0, leaning: 1, consensus: 2, open: 3 };

// Fallback underneath is a tape-box face built only from the album's own data (label, catalogue
// number, year, track count): it states nothing the catalogue does not. The cover fades in on top.

export function sleeve(album, cover, { eager = false } = {}) {
  const mbid = album.external_ids.musicbrainz_release_group_id;
  const spotify = album.external_ids.spotify_album_id;
  const src = cover ?? (mbid ? CAA(mbid) : null);
  const layer = cover ? "spotify" : mbid ? "caa" : "none";
  const house = album.label ?? "The Beatles";
  return html`<div class="sleeve" data-sleeve data-era="${eraOf(album)}">
    <div class="sleeve__type" aria-hidden="true">
      <span class="sleeve__studio">${house}</span>
      <span class="sleeve__year">${albumYear(album)}</span>
      <span class="sleeve__label"><span class="sleeve__title">${album.title}</span></span>
      <span class="sleeve__format">${album.catalog_number ?? `${album.tracks.length} tracks`}</span>
    </div>
    ${src
      ? html`<img class="sleeve__img" src="${safeUrl(src)}" alt="" width="300" height="300" ${eager ? "" : html`loading="lazy"`} decoding="async" referrerpolicy="no-referrer" data-layer="${layer}" ${spotify ? html`data-spotify="${spotify}"` : ""} ${mbid ? html`data-mbid="${mbid}"` : ""}>`
      : ""}
  </div>`;
}

function chartedCard(song, prefix) {
  const s = song.summary;
  const home = song.home;
  const { section, part } = s.focus;
  const where = section.name.toLowerCase().includes(part.role.toLowerCase())
    ? section.name : `${section.name} · ${part.role}`;
  return html`<article class="charted-card surface-card">
  <a class="charted-card__link" href="${prefix}songs/${song.id}/#part-${section.id}-${part.id}">
    <div class="charted-card__top">
      <span class="charted-card__meta mono">${catalogueShort(home.album) || home.track.year} / ${positionLabel(home.track)}</span>
      ${stamp(part.status)}
    </div>
    <h3 class="charted-card__title">${song.title}</h3>
    <p class="charted-card__focus">${where}</p>
    <div class="charted-card__band">${microBar(part.probabilities, part.status)}</div>
    <div class="charted-card__values mono">${MEMBERS.map(m => html`<span><b aria-hidden="true">${MEMBER_INITIAL[m]}</b><span class="vh">${MEMBER_NAME[m]}</span> ${percent(part.probabilities[m])}</span>`)}</div>
    <div class="charted-card__foot">${evidenceLabel(part.evidence?.length ?? 0)}<span aria-hidden="true">→</span></div>
  </a>
</article>`;
}

function chartedSection(cat, prefix) {
  const chartedSongs = [...cat.songs.values()]
    .filter((s) => s.data && s.summary)
    .sort((a, b) => {
      const d = (STATUS_ORDER[a.summary.status] ?? 9) - (STATUS_ORDER[b.summary.status] ?? 9);
      if (d !== 0) return d;
      return (a.home?.album.release_date ?? "9999").localeCompare(b.home?.album.release_date ?? "9999");
    });

  // Open questions get cards; settled songs are listed compactly underneath.
  const underReview = chartedSongs.filter((s) => s.summary.status !== "consensus");
  const settled = chartedSongs
    .filter((s) => s.summary.status === "consensus")
    .sort((a, b) => a.title.localeCompare(b.title, "en"));

  return html`<section class="home-section" id="charted" aria-labelledby="charted-h">
  <div class="section-bar">
    <h2 class="section-bar__title" id="charted-h">Charted &amp; Under Review</h2>
    ${chartedSongs.length ? legend() : ""}
  </div>
  ${chartedSongs.length
    ? html`${underReview.length ? html`<div class="charted-grid">${underReview.slice(0, 3).map((s) => chartedCard(s, prefix))}</div>` : ""}
      ${underReview.length > 3 ? html`<details class="index-fold">
        <summary>More under review <span class="mono">${underReview.length - 3} songs</span></summary>
        <div class="charted-grid">${underReview.slice(3).map((s) => chartedCard(s, prefix))}</div>
      </details>` : ""}
      ${settled.length
        ? html`<details class="index-fold">
          <summary>Consensus <span class="mono">${settled.length} songs</span></summary>
          <ul class="settled__list">${settled.map(
            (s) => html`<li><a href="${prefix}songs/${s.id}/">${s.title}</a> <span class="settled__meta mono">${s.home?.track.year ?? ""}</span></li>`,
          )}</ul>
        </details>`
        : ""}`
    : html`<div class="empty-card surface-card">
      <h3 class="empty-card__title">First analyses in progress</h3>
      <p class="empty-card__body">Every vocal part begins from a uniform 25% prior across John, Paul, George, and Ringo. Model output, documentary citations, studio logs, and close listening notes move the distribution as evidence is reviewed.</p>
      <div class="empty-card__actions">
        <a class="btn btn--submit" href="${safeUrl(`${REPO}/issues/new?template=evidence.yml`)}" rel="noopener noreferrer">Submit evidence on GitHub</a>
        <a class="btn" href="${safeUrl(`${REPO}/blob/main/METHODOLOGY.md`)}" rel="noopener noreferrer">Read the methodology</a>
      </div>
    </div>`}
</section>`;
}

function albumCard(album, songs, prefix, covers, { firstOfYear, eager }) {
  const charted = album.tracks.filter((tr) => songs.get(tr.song_id).summary).length;
  const disputed = album.tracks.some((tr) => songs.get(tr.song_id).summary?.status === "disputed");
  return html`<article class="album" id="album-${album.id}" data-album="${album.id}" ${charted ? html`data-charted` : ""} ${disputed ? html`data-disputed` : ""}>
  ${firstOfYear ? html`<span class="year-anchor" id="y${album.year}"></span>` : ""}
  <a class="album__link" href="${prefix}albums/${album.id}/">
    ${sleeve(album, covers.get(album.id), { eager })}
    <span class="album__title">${album.title}</span>
    <span class="album__meta mono">${albumYear(album)} · ${album.tracks.length} tracks${charted ? ` · ${charted} charted` : ""}</span>
  </a>
</article>`;
}

// Drag shelf: every release stands as a spine; the one at the centre opens to its sleeve.
// The markup is complete without JS (a sideways-scrolling row of sleeves that link to each album);
// app.js adds the drag physics, the scrubber and the tracklist of the centred album.
function spineShelf(cat, prefix, covers) {
  const { albums, songs } = cat;
  const n = albums.length;
  const counts = (album) => {
    const sums = album.tracks.map((tr) => songs.get(tr.song_id).summary).filter(Boolean);
    return { charted: sums.length, disputed: sums.filter((s) => s.status === "disputed").length };
  };
  const first = albums[0];
  const metaOf = (a) => [a.label, albumYear(a)].filter(Boolean).join(" · ");
  const footOf = (a) => [a.catalog_number, `${a.tracks.length} tracks`].filter(Boolean).join(" · ");
  return html`<section class="spines" id="shelf" aria-labelledby="shelf-h" data-spines>
  <div class="spines__rail mono">
    <div class="spines__rail-left">
      <span class="spines__bracket">[ Full catalogue · ${n} titles ]</span>
      <span data-spines-meta>${metaOf(first)}</span>
      <span class="spines__hint" data-js-only hidden>Drag the shelf or scroll sideways</span>
    </div>
    <div class="spines__controls" data-js-only hidden>
      <span data-spines-index>01 / ${n}</span>
      <button class="spines__arrow" type="button" data-spines-step="-1" aria-label="Previous release">←</button>
      <button class="spines__arrow" type="button" data-spines-step="1" aria-label="Next release">→</button>
    </div>
  </div>
  <div class="spines__marquee" data-js-only hidden>
    <button class="spines__neighbour spines__neighbour--prev" type="button" data-spines-step="-1" data-spines-prev tabindex="-1"></button>
    <div class="spines__active" data-spines-active>
      <h2 class="spines__title" id="shelf-h" data-spines-title>${first.title}</h2>
      <span class="spines__year mono" data-spines-year>(${albumYear(first)})</span>
    </div>
    <button class="spines__neighbour spines__neighbour--next" type="button" data-spines-step="1" data-spines-next tabindex="-1"></button>
  </div>
  <div class="spines__viewport" data-spines-viewport>
    <ol class="spines__track" aria-label="Releases">
      ${albums.map((album, i) => {
        const c = counts(album);
        return html`<li class="lp" data-index="${i}" data-era="${eraOf(album)}" data-title="${album.title}" data-year="${albumYear(album)}" data-meta="${metaOf(album)}" data-foot="${footOf(album)}">
        <a class="lp__link" href="${prefix}albums/${album.id}/" aria-label="${album.title} (${albumYear(album)})">
          <span class="lp__spine" aria-hidden="true">
            <span class="lp__spine-year mono">${albumYear(album)}</span>
            <span class="lp__spine-title">${album.title}</span>
            <span class="lp__spine-foot">${c.disputed ? html`<span class="lp__dot"></span>` : ""}<span class="lp__mark mono">${pad2(i + 1)}</span></span>
          </span>
          <span class="lp__cover sheen-frame">
            ${sleeve(album, covers.get(album.id), { eager: i < 3 })}
            <span class="lp__strip mono">${c.disputed ? html`<span class="lp__strip-dispute">${c.disputed} disputed</span>` : html`<span>${c.charted ? `${c.charted} charted` : "Uncharted"}</span>`}<span>${pad2(i + 1)} / ${n}</span></span>
          </span>
        </a>
      </li>`;
      })}
    </ol>
    <div class="spines__tick" aria-hidden="true"></div>
  </div>
  <div class="spines__scrubber" data-js-only hidden>
    ${albums.map((album, i) => html`<button class="spines__scrub" type="button" data-spines-go="${i}" aria-label="Go to ${album.title}"></button>`)}
  </div>
  <div class="spines__foot mono" data-js-only hidden>
    <p class="spines__now"><span class="spines__now-mark" aria-hidden="true">[▶]</span><span data-spines-now>${first.title}</span><span class="spines__now-meta" data-spines-foot>${footOf(first)}</span></p>
    <div class="spines__actions">
      <button class="spines__btn" type="button" data-spines-toggle aria-expanded="true" aria-controls="shelf-tracks">Tracklist</button>
      <a class="spines__btn spines__btn--accent" href="${prefix}albums/${first.id}/" data-spines-open>Open release →</a>
    </div>
  </div>
</section>
<section class="spines-tracks" id="shelf-tracks" aria-label="Tracks on the centred release" data-js-only hidden>
  ${albums.map((album, i) => {
    const c = counts(album);
    return html`<div class="spines-tracks__panel" data-spines-panel="${i}" ${i === 0 ? "" : "hidden"}>
    <div class="spines-tracks__head">
      <h3 class="spines-tracks__title">${album.title} <span class="mono">(${albumYear(album)}) — ${album.tracks.length} tracks</span></h3>
      <span class="spines-tracks__sub mono">${c.charted ? `${c.charted} charted · bars show the mean across parts` : "No part charted yet"}</span>
    </div>
    <ol class="tracks spines-tracks__list">${album.tracks.map((tr, k) => trackRow(tr, songs, prefix, k + 1))}</ol>
  </div>`;
  })}
</section>`;
}

export function discography(cat, prefix, covers) {
  const { albums, songs, stats } = cat;
  const seenYears = new Set();
  let index = 0;
  const hasStatus = (album, test) => album.tracks.some((tr) => test(songs.get(tr.song_id).summary));
  const chartedAlbums = albums.filter((a) => hasStatus(a, Boolean)).length;
  const disputedAlbums = albums.filter((a) => hasStatus(a, (s) => s?.status === "disputed")).length;

  return html`<main id="main" class="home">
  <section class="hero">
    <div class="hero__top">
      <div>
        <p class="hero__kicker mono">Vocal attribution archive</p>
        <h1 class="hero__title">Who’s That Beatle?</h1>
      </div>
      <p class="hero__dek">Which Beatle sings which part? Each one starts at 25% per part. Interviews, session logs, close listening and models move the odds, and every step is shown.</p>
    </div>
    <div class="hero__strip sheen-frame">
      <ul class="hero__key mono" aria-label="Singer colours">
        ${MEMBERS.map((m) => html`<li><span class="hero__key-bar hero__key-bar--${m}" aria-hidden="true"></span>${MEMBER_NAME[m]}</li>`)}
      </ul>
      <dl class="hero__stats mono" aria-label="Catalogue totals">
        <div class="hero__stat"><dt>Releases</dt><dd>${stats.releases}</dd></div>
        <div class="hero__stat"><dt>Vocal tracks</dt><dd>${stats.songs}</dd></div>
        <div class="hero__stat"><dt>Charted</dt><dd>${stats.charted}</dd></div>
        <div class="hero__stat"><dt>Disputed parts</dt><dd>${stats.disputedParts}</dd></div>
      </dl>
    </div>
  </section>

  ${spineShelf(cat, prefix, covers)}

  ${chartedSection(cat, prefix)}

  <section class="home-section catalogue" id="discography" aria-labelledby="discography-h" data-catalogue data-filter="all">
    <div class="catalogue__bar">
      <h2 class="section-bar__title" id="discography-h">Discography</h2>
      <div class="catalogue__controls">
        <div class="filter surface-well" role="group" aria-label="Filter releases" data-filter-group hidden>
          <button type="button" data-filter-value="all" aria-pressed="true">All</button>
          <button type="button" data-filter-value="charted" aria-pressed="false">Charted <span class="filter__n mono">${chartedAlbums}</span></button>
          <button type="button" data-filter-value="disputed" aria-pressed="false">Disputed <span class="filter__n mono">${disputedAlbums}</span></button>
        </div>
        <ol class="years mono" aria-label="Jump to year">
          ${YEARS.map((y) => html`<li><a href="#y${y}">${y}</a></li>`)}
          <li><a href="#era-pm">Past Masters</a></li>
          <li><a href="#era-other">Other</a></li>
        </ol>
      </div>
    </div>

    ${ERAS.map((era) => {
      const list = albums.filter((a) => eraOf(a) === era.id);
      return html`<section class="era" id="${era.id}" aria-labelledby="${era.id}-h">
      <h3 class="era__head" id="${era.id}-h"><span class="era__label">${era.label}</span>${era.sub ? html`<span class="era__sub">${era.sub}</span>` : ""}</h3>
      <div class="shelf">
        ${list.map((album) => {
          const firstOfYear = era.years && !seenYears.has(album.year);
          seenYears.add(album.year);
          return albumCard(album, songs, prefix, covers, { firstOfYear, eager: index++ < 4 });
        })}
      </div>
    </section>`;
    })}
  </section>
</main>`;
}
