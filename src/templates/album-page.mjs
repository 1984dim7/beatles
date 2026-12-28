import { html, safeUrl } from "../lib/html.mjs";
import { MEMBER_NAME, MEMBERS, adjacentAlbums, albumYear, catalogueShort, clock, longDate, pad2, percent } from "../lib/data.mjs";
import { key, strip, initial } from "./voice-map.mjs";

export function sleeve(album,cover,eager=false) {
  const {musicbrainz_release_group_id:mbid,spotify_album_id:spotify}=album.external_ids;
  const src=cover ?? (mbid ? "https://coverartarchive.org/release-group/"+mbid+"/front-500" : null);
  return html`<div class="sleeve ${album.era_label ? "era" : ""}" data-sleeve>
    <div aria-hidden="true"><span>${album.label ?? "The Beatles"}</span><b>${albumYear(album)}</b><span>${catalogueShort(album) || album.tracks.length+" tracks"}</span></div>
    ${src ? html`<img class="sleeve__img" src="${safeUrl(src)}" alt="" width="300" height="300" ${eager?"":html`loading="lazy"`} decoding="async" referrerpolicy="no-referrer" data-layer="${cover ? "spotify":"caa"}" data-spotify="${spotify}" data-mbid="${mbid}">` : ""}
  </div>`;
}

export function trackKey() {
  return html`<div class="keys">Credited lead ${MEMBERS.map(key)}</div>`;
}

function row(track,songs,prefix) {
  const lead=track.credited_lead?.lead ?? [];
  const song=songs.get(track.song_id);
  const title=html`<span class="num">${pad2(track.track_number)}</span><span>${track.title}</span>`;
  if (track.is_instrumental) return html`<li class="track instrumental">${title}<small>Instrumental</small></li>`;
  return html`<li><a class="track" href="${prefix}songs/${song.id}/">${title}
    <span class="lead" aria-label="${lead.map(m=>MEMBER_NAME[m]).join(", ")}">${lead.map(m=>html`<b class="name ${m}">${initial(m)}</b>`)}</span>${strip(song)}</a></li>`;
}

const sides={A:"Side one",B:"Side two",C:"Side three",D:"Side four"};
export function tracks(album,songs,prefix) {
  const groups = new Map();
  for (const t of album.tracks) {
    const group = sides[t.side] ?? t.group ?? "Tracks";
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group).push(t);
  }
  return html`<div class="sides">${[...groups].map(([group,list])=>html`<section class="side ${list[0].side ? "" : "double"}">
    <h3>${group}</h3><ol>${list.map(t=>row(t,songs,prefix))}</ol></section>`)}</div>`;
}

function totals(album,songs,threshold) {
  const tracks=album.tracks.map(t=>songs.get(t.song_id).stats).filter(s=>s?.seconds);
  if (!tracks.length) {
    const leads = MEMBERS.map(m=>[m,album.tracks.filter(t=>t.credited_lead?.lead.includes(m)).length]).filter(([,n])=>n);
    return leads.length ? html`<section class="block grid facts"><div><h2>Lead credits</h2><p>Includes shared leads.</p></div>
      <table><tbody>${leads.map(([m,n])=>html`<tr><th>${key(m)}</th><td>${n} ${n===1?"track":"tracks"}</td></tr>`)}</tbody></table></section>` : "";
  }
  const times=Object.entries(tracks.reduce((sum,t)=>{
    for (const [m,n] of Object.entries(t.seconds)) if (n>0) sum[m]=(sum[m]??0)+n;
    return sum;
  },{})).sort((a,b)=>b[1]-a[1]);
  return html`<section class="block grid facts"><div><h2>Time singing</h2><p>Checked lines from ${tracks.length} ${tracks.length===1?"track":"tracks"}${threshold ? " with at least "+percent(threshold)+" checked by ear" : ""}.</p></div>
    <table><tbody>${times.map(([m,n])=>html`<tr><th>${key(m)}</th><td><svg width="100%" height="8" aria-hidden="true"><rect width="${n/times[0][1]*100}%" height="8" class="${m}"/></svg></td><td>${clock(Math.round(n))}</td></tr>`)}</tbody></table></section>`;
}

export function albumPage(album,{albums,songs,threshold},prefix,cover) {
  const {prev,next}=adjacentAlbums(albums,album.id);
  const spotify=album.external_ids.spotify_album_id;
  return html`<main id="main"><header class="album-head grid">
    ${sleeve(album,cover,true)}<div><h1>${album.title}</h1>
    <p class="meta">${album.release_date ? [longDate(album.release_date),album.label,album.catalog_number].filter(Boolean).map(v=>html`<span class="${v===album.catalog_number?"catalogue-no":""}">${v}</span>`) : album.era_label}</p>
    ${spotify ? html`<a href="https://open.spotify.com/album/${spotify}" data-umami-event="beatles-spotify">Listen on Spotify</a>` : ""}</div>
    </header><div class="heading" id="tracklist-h">${trackKey()}</div>
    ${tracks(album,songs,prefix)}
    ${totals(album,songs,threshold)}
    ${album.note ? html`<p class="album-note">${album.note}</p>` : ""}
    ${album.sources ? html`<p class="links">${album.sources.map(s=>html`<a href="https://musicbrainz.org/release-group/${s.musicbrainz_release_group_id}">${s.title} (${s.year})</a>`)}</p>` : ""}
    <nav class="pager" aria-label="Adjacent releases"><span>${prev ? html`<a href="../${prev.id}/">← ${prev.title}</a>` : ""}</span>${next ? html`<a href="../${next.id}/">${next.title} →</a>` : ""}</nav>
    </main>`;
}
