// Home page: compact hero, Charted & Under Review showcase, and full discography grid.
import { html, safeUrl } from "../lib/html.mjs";
import { ERAS, MEMBERS, MEMBER_INITIAL, MEMBER_NAME, REPO, albumYear, eraOf, evidenceLabel, percent, catalogueShort, positionLabel } from "../lib/data.mjs";
import { microBar, stamp } from "./bands.mjs";
import { legend } from "./layout.mjs";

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

export function discography(cat, prefix, covers) {
  const { albums, songs, stats } = cat;
  const seenYears = new Set();
  let index = 0;
  const hasStatus = (album, test) => album.tracks.some((tr) => test(songs.get(tr.song_id).summary));
  const chartedAlbums = albums.filter((a) => hasStatus(a, Boolean)).length;
  const disputedAlbums = albums.filter((a) => hasStatus(a, (s) => s?.status === "disputed")).length;

  return html`<main id="main" class="home">
  <section class="hero">
    <div class="hero__copy">
      <p class="hero__eyebrow mono">The Beatles &nbsp; / &nbsp; Vocal attribution archive</p>
      <h1 class="hero__title">Who’s That <em>Beatle?</em></h1>
      <p class="hero__dek"><strong>Who sings which part?</strong> Each Beatle starts at 25% per part. Follow the evidence from session logs, interviews, listening notes and models to see how the odds change.</p>
      <dl class="hero__stats" aria-label="Catalogue totals">
        <div class="hero__stat"><dt>Releases</dt><dd>${stats.releases}</dd></div>
        <div class="hero__stat"><dt>Vocal tracks</dt><dd>${stats.songs}</dd></div>
        <div class="hero__stat"><dt>Charted</dt><dd>${stats.charted}</dd></div>
        <div class="hero__stat"><dt>Disputed parts</dt><dd>${stats.disputedParts}</dd></div>
      </dl>
    </div>
    <img class="hero__deck" src="${prefix}assets/recorder.svg" width="520" height="320" alt="">
  </section>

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
