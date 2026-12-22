// Dedicated album page: breadcrumb, 2-column header, side-by-side tracklists, and chronological album pager.
import { html, safeUrl } from "../lib/html.mjs";
import { MEMBER_INITIAL, ranked, adjacentAlbums, albumYear, creditLabel, longDate, pad2 } from "../lib/data.mjs";
import { microBar, stamp } from "./bands.mjs";
import { sleeve } from "./discography.mjs";
import { mapStrip } from "./voice-map.mjs";
import { breadcrumb, legend } from "./layout.mjs";

const spotifyAlbum = (id) => `https://open.spotify.com/album/${id}`;

function groupBySide(album) {
  const groups = [];
  for (const track of album.tracks) {
    const key = `${track.disc}-${track.side ?? "cd"}-${track.group ?? ""}`;
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, disc: track.disc, side: track.side, group: track.group, tracks: [] }));
    g.tracks.push(track);
  }
  return groups;
}

function sideHeading(album, g) {
  if (g.group) return g.group;
  if (!g.side) return "CD";
  const hasMultipleDiscs = album.tracks.some((t) => t.disc > 1);
  return hasMultipleDiscs ? `Disc ${g.disc} · Side ${g.side}` : `Side ${g.side}`;
}

// `number` overrides the per-side track number (the shelf numbers the whole release in one run).
export function trackRow(track, songs, prefix, number = track.track_number, { strip = false } = {}) {
  const song = songs.get(track.song_id);
  const map = strip ? mapStrip(song.map) : "";
  const no = html`<span class="track__no mono">${pad2(number)}</span>`;
  if (track.is_instrumental) {
    return html`<li class="track track--instrumental">
      <div class="track__row">
        ${no}
        <span class="track__body"><span class="track__title">${track.title}</span></span>
        <span class="track__state"><span class="track__muted">Instrumental</span></span>
      </div>
    </li>`;
  }
  const href = `${prefix}songs/${track.song_id}/`;
  const creditText = [creditLabel(track.credited_lead), track.writers].filter(Boolean).join(" · ");
  const credit = creditText ? html`<span class="track__credit">${creditText}</span>` : "";
  const origin = html`${credit}${track.origin_note ? html`<span class="track__origin">${track.origin_note}</span>` : ""}`;
  if (song.summary) {
    const s = song.summary;
    const order = ranked(s.mean);
    const initials = order.filter(m => s.mean[m] >= s.mean[order[0]] * 0.8).map(m => MEMBER_INITIAL[m]).join("+");
    return html`<li class="track" data-state="${s.status}">
      <a class="track__row track__row--link" href="${href}">
        ${no}
        <span class="track__body"><span class="track__title">${track.title}</span>${origin}${map}</span>
        <span class="track__state"><span class="track__mean"><span class="mono">${s.status === "open" ? "?" : initials}</span>${microBar(s.mean, s.status)}</span>${stamp(s.status)}</span>
      </a>
    </li>`;
  }
  return html`<li class="track" data-state="uncharted">
    <a class="track__row track__row--link" href="${href}">
      ${no}
      <span class="track__body"><span class="track__title">${track.title}</span>${origin}${map}</span>
      <span class="track__state"><span class="track__uncharted">Uncharted</span></span>
    </a>
  </li>`;
}

export function albumPage(album, { albums, songs }, prefix, cover) {
  const spotify = album.external_ids.spotify_album_id;
  const vocalTracks = album.tracks.filter((tr) => !tr.is_instrumental);
  const charted = vocalTracks.filter((tr) => songs.get(tr.song_id).summary).length;
  const { prev, next } = adjacentAlbums(albums, album.id);
  const groups = groupBySide(album);

  return html`<main id="main" class="album-page">
  <div class="page-top">
    ${breadcrumb([
      { label: "Home", href: prefix },
      { label: "Discography", href: `${prefix}#discography` },
      { label: album.title },
    ])}
    <a class="back-link" href="${prefix}#discography">← All releases</a>
  </div>

  <header class="album-hero">
    <div class="album-hero__cover">
      ${sleeve(album, cover, { eager: true })}
    </div>
    <div class="album-hero__info">
      <h1 class="album-hero__title">${album.title}</h1>
      <p class="album-hero__meta mono">${album.release_date ? `${longDate(album.release_date)} · ${album.label} · ${album.catalog_number}` : album.era_label}</p>
      ${album.note ? html`<p class="album-hero__note">${album.note}</p>` : ""}
      ${album.sources
        ? html`<p class="album-hero__sources">Drawn from ${album.sources.map(
            (s, i) =>
              html`${i ? (i === album.sources.length - 1 ? ", and " : ", ") : ""}<a href="${safeUrl(`https://musicbrainz.org/release-group/${s.musicbrainz_release_group_id}`)}" rel="noopener noreferrer">${s.title}</a> <span class="mono">(${s.year})</span>`,
          )}.</p>`
        : ""}
      <p class="album-hero__progress mono">${charted} of ${vocalTracks.length} vocal tracks charted · ${album.tracks.length} total tracks</p>
      ${spotify
        ? html`<div class="album-hero__actions"><a class="btn" href="${safeUrl(spotifyAlbum(spotify))}" rel="noopener noreferrer" data-umami-event="beatles-spotify">Listen on Spotify</a></div>`
        : ""}
    </div>
  </header>

  <section class="tracklist-section" aria-labelledby="tracklist-h">
    <div class="section-bar">
      <h2 class="section-bar__title" id="tracklist-h">Tracks</h2>
      ${charted > 0 ? legend() : ""}
    </div>
    ${charted ? html`<p class="tracklist-note">Bars show the average across parts. Initials mark the strongest estimates, including those within 20% of the highest. Credits below each title are for reference.</p>` : ""}
    <div class="album-sides">
      ${groups.map(
        (g) => html`<section class="side">
        <h3 class="side__head"><span class="side__name">${sideHeading(album, g)}</span><span class="side__count mono">· ${g.tracks.length} ${g.tracks.length === 1 ? "track" : "tracks"}</span>${album.side_notes?.[g.side] ? html`<span class="side__note">${album.side_notes[g.side]}</span>` : ""}</h3>
        <ol class="tracks surface-card">${g.tracks.map((tr) => trackRow(tr, songs, prefix, tr.track_number, { strip: true }))}</ol>
      </section>`,
      )}
    </div>
  </section>

  <nav class="pager" aria-label="Adjacent releases">
    <div class="pager__prev">
      ${prev ? html`<a class="pager__link" href="${prefix}albums/${prev.id}/">← ${prev.title} <span class="pager__meta mono">(${albumYear(prev)})</span></a>` : ""}
    </div>
    <div class="pager__center">
      <a class="pager__hub" href="${prefix}#discography">All releases</a>
    </div>
    <div class="pager__next">
      ${next ? html`<a class="pager__link" href="${prefix}albums/${next.id}/">${next.title} <span class="pager__meta mono">(${albumYear(next)})</span> →</a>` : ""}
    </div>
  </nav>
</main>`;
}
