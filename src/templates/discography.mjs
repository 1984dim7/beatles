// 第1・第2階層: 時系列のジャケット棚と、裏ジャケ風に展開する曲目
import { html, safeUrl } from "../lib/html.mjs";
import { t, both } from "../lib/i18n.mjs";
import { ERAS, eraOf, monthYear, longDate, catalogueShort, pad2, issueUrl } from "../lib/data.mjs";
import { microBar, stamp } from "./bands.mjs";
import { langToggle } from "./layout.mjs";

const CAA = (mbid) => `https://coverartarchive.org/release-group/${mbid}/front-500`;
const spotifyAlbum = (id) => `https://open.spotify.com/album/${id}`;

// 第3層（タイポグラフィの代替ジャケット）を常に下に敷き、画像は読み込めたときだけ上に重ねる。
// 画像が無い・失敗したときに壊れた画像アイコンは出さない（alt="" と CSS で隠す）。
export function sleeve(album, cover, { eager = false } = {}) {
  const mbid = album.external_ids.musicbrainz_release_group_id;
  const spotify = album.external_ids.spotify_album_id;
  const src = cover ?? (mbid ? CAA(mbid) : null);
  const layer = cover ? "spotify" : mbid ? "caa" : "none";
  return html`<div class="sleeve" data-sleeve>
    <div class="sleeve__type" aria-hidden="true">
      <span class="sleeve__cat mono">${catalogueShort(album)}</span>
      <span class="sleeve__date mono">${monthYear(album.release_date)}</span>
      <span class="sleeve__title">${album.title}</span>
      <span class="sleeve__label mono">${album.label.toUpperCase()}</span>
    </div>
    ${src
      ? html`<img class="sleeve__img" src="${safeUrl(src)}" alt="" width="300" height="300" ${eager ? "" : html`loading="lazy"`} decoding="async" referrerpolicy="no-referrer" data-layer="${layer}" ${spotify ? html`data-spotify="${spotify}"` : ""} ${mbid ? html`data-mbid="${mbid}"` : ""}>`
      : ""}
  </div>`;
}

function trackRow(album, track, songs, prefix) {
  const song = songs.get(track.song_id);
  const no = html`<span class="track__no mono">${pad2(track.track_number)}</span>`;
  if (track.is_instrumental) {
    return html`<li class="track track--instrumental" data-state="instrumental">
      ${no}<span class="track__body"><span class="track__title">${track.title}</span></span>
      <span class="track__state"><span class="track__note mono">${t("instrumental")}</span></span>
    </li>`;
  }
  const href = `${prefix}songs/${track.song_id}/`;
  const origin = track.origin_note ? html`<span class="track__origin">${track.origin_note}</span>` : "";
  if (song.summary) {
    const s = song.summary;
    return html`<li class="track" data-state="${s.status}" data-charted>
      ${no}<span class="track__body"><a class="track__title" href="${href}">${track.title}</a>${origin}</span>
      <span class="track__state">${microBar(s.mean, s.status)}${stamp(s.status)}</span>
    </li>`;
  }
  return html`<li class="track" data-state="uncharted">
    ${no}<span class="track__body"><a class="track__title" href="${href}">${track.title}</a>${origin}</span>
    <span class="track__state"><span class="track__uncharted mono">${t("uncharted")}</span><a class="track__submit mono" href="${safeUrl(issueUrl({ song }))}" rel="noopener noreferrer" aria-label="${track.title}: ${both("submitEvidence")}">+ ${t("submitEvidence")}</a></span>
  </li>`;
}

function groupBySide(album) {
  const groups = [];
  for (const track of album.tracks) {
    const key = `${track.disc}-${track.side ?? "cd"}`;
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, disc: track.disc, side: track.side, tracks: [] }));
    g.tracks.push(track);
  }
  return groups;
}

export function gatefold(album, songs, prefix, { open = false } = {}) {
  const spotify = album.external_ids.spotify_album_id;
  const charted = album.tracks.filter((tr) => songs.get(tr.song_id).summary).length;
  return html`<section class="gatefold" id="tracks-${album.id}" aria-labelledby="gf-title-${album.id}" data-gatefold="${album.id}" ${open ? "" : "hidden"}>
  <header class="gatefold__head">
    <p class="gatefold__ref mono">${album.catalog_number} · ${album.label} · ${longDate(album.release_date)}</p>
    <h3 class="gatefold__title" id="gf-title-${album.id}"><a href="${prefix}albums/${album.id}/">${album.title}</a></h3>
    ${album.note ? html`<p class="gatefold__note">${album.note}</p>` : ""}
    <p class="gatefold__tally mono">${album.tracks.length} ${t("tracks")} · ${charted} ${t("charted")}</p>
    <ul class="gatefold__links">
      ${spotify ? html`<li><a class="btn btn--spotify" href="${safeUrl(spotifyAlbum(spotify))}" rel="noopener noreferrer">${t("listenSpotify")}</a></li>` : ""}
      <li><a class="btn" href="${prefix}albums/${album.id}/">${t("permalink")}</a></li>
      <li><button class="btn btn--close" type="button" data-gatefold-close="${album.id}" hidden>${t("close")} ×</button></li>
    </ul>
  </header>
  <div class="gatefold__sides">
    ${groupBySide(album).map(
      (g) => html`<section class="side">
      <h4 class="side__head mono">${g.side ? html`${t("side")} ${g.side}` : html`${t("cd")}`}${album.side_notes?.[g.side] ? html` <span class="side__note">— ${album.side_notes[g.side]}</span>` : ""}</h4>
      <ol class="tracks">${g.tracks.map((tr) => trackRow(album, tr, songs, prefix))}</ol>
    </section>`,
    )}
  </div>
</section>`;
}

function albumCard(album, songs, prefix, covers, { open, firstOfYear, eager }) {
  const charted = album.tracks.filter((tr) => songs.get(tr.song_id).summary).length;
  const disputed = album.tracks.some((tr) => songs.get(tr.song_id).summary?.status === "disputed");
  return html`<article class="album" id="album-${album.id}" data-album="${album.id}" ${charted ? html`data-charted` : ""} ${disputed ? html`data-disputed` : ""}>
  ${firstOfYear ? html`<span class="year-anchor" id="y${album.year}"></span>` : ""}
  <a class="album__link" href="${prefix}albums/${album.id}/#album-${album.id}" aria-controls="tracks-${album.id}" aria-expanded="${open ? "true" : "false"}" data-album-toggle="${album.id}">
    ${sleeve(album, covers.get(album.id), { eager })}
    <span class="album__meta mono">${catalogueShort(album)} · ${monthYear(album.release_date)}</span>
    <span class="album__title">${album.title}</span>
    <span class="album__count mono">${album.tracks.length} ${t("tracks")} · ${charted} ${t("charted")}</span>
  </a>
</article>`;
}

export function masthead(stats) {
  return html`<header class="masthead">
  <div class="masthead__inner">
    <div class="masthead__top">
      <p class="masthead__ref mono">ARCHIVE REF. BVA / 1962–1970 · <a href="https://dim7.jp/">dim7.jp</a></p>
      ${langToggle()}
    </div>
    <h1 class="masthead__title">${t("siteTitle")}</h1>
    <p class="masthead__sub">Beatles Vocal Attribution</p>
    <p class="masthead__dek">${t("siteDek")}</p>
    <dl class="counter mono">
      <div><dt>${t("releases")}</dt><dd>${stats.releases}</dd></div>
      <div><dt>${t("tracks")}</dt><dd>${stats.tracks}</dd></div>
      <div><dt>${t("charted")}</dt><dd>${stats.charted}<span class="counter__of"> / ${stats.songs}</span></dd></div>
      <div><dt>${t("disputed")}</dt><dd>${stats.disputedParts}</dd></div>
    </dl>
  </div>
</header>`;
}

export function discography({ albums, songs }, prefix, covers, { openAlbum = null } = {}) {
  const seenYears = new Set();
  let index = 0;
  return html`<main id="main" class="catalogue" data-catalogue data-filter="all">
  <div class="catalogue__bar">
    <h2 class="catalogue__heading">${t("discography")}</h2>
    <div class="filter mono" role="group" aria-label="${both("filterLabel")}" data-filter-group hidden>
      <button type="button" data-filter-value="all" aria-pressed="true">${t("filterAll")}</button>
      <button type="button" data-filter-value="charted" aria-pressed="false">${t("filterCharted")}</button>
      <button type="button" data-filter-value="disputed" aria-pressed="false">${t("filterDisputed")}</button>
    </div>
  </div>
  ${ERAS.map((era) => {
    const list = albums.filter((a) => eraOf(a) === era.id);
    return html`<section class="era" id="${era.id}" aria-labelledby="${era.id}-h">
    <h2 class="era__head" id="${era.id}-h"><span class="era__label">${era.label}</span>${era.sub ? html`<span class="era__sub mono">${era.sub}</span>` : ""}</h2>
    <div class="shelf">
      ${list.map((album) => {
        const firstOfYear = era.years && !seenYears.has(album.year);
        seenYears.add(album.year);
        const open = album.id === openAlbum;
        return html`${albumCard(album, songs, prefix, covers, { open, firstOfYear, eager: index++ < 4 })}${gatefold(album, songs, prefix, { open })}`;
      })}
    </div>
  </section>`;
  })}
</main>`;
}
