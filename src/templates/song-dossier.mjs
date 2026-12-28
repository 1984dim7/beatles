import { html, safeUrl } from "../lib/html.mjs";
import { adjacentTracks, clock, creditLabel, longDate, MEMBER_NAME, ranked, sectionTime, sentenceCase } from "../lib/data.mjs";
import { songMap, key, note } from "./voice-map.mjs";
import { coloured, marked } from "../lib/names.mjs";
import { source, published, claimsFor, answerList, ballot, evidenceLink, anchor, shortQuestion } from "./questions.mjs";

const duration = v => v < 1 ? "<1 s" : clock(Math.round(v));
const seek = t => html`<a href="#vmap-h" data-seek="${t}">${clock(t)}</a>`;

// Use the middle of a sustained overlap, not a rounded section boundary.
function overlap(score, count) {
  const events = [];
  for (const l of score.lines) {
    if (!l.c) continue;
    events.push([l.t,1],[l.t+l.p.length*score.step,-1]);
  }
  let voices=0, start=0, longest=0, at;
  for (const [time,change] of events.sort((a,b)=>a[0]-b[0])) {
    voices+=change;
    if (change===1 && voices===count) start=time;
    if (change===-1 && voices===count-1 && time-start>longest) {
      longest=time-start;
      at=(start+time)/2;
    }
  }
  return longest>=.2 ? at : null;
}

function facts(song) {
  const stats = song.stats;
  if (!stats?.seconds || !song.score) return "";
  const people = Object.keys(stats.seconds).filter(m=>stats.seconds[m]>0).sort((a,b)=>stats.seconds[b]-stats.seconds[a]);
  if (!people.length) return "";
  const ranges = Object.values(stats.range);
  // An unnamed line hides who was on top of it, so the column would mislead.
  const sung = l=>l.p.length, total = song.score.lines.reduce((n,l)=>n+sung(l),0);
  const unnamed = song.score.lines.filter(l=>l.s==="unknown").reduce((n,l)=>n+sung(l),0);
  const onTop = stats.together >= 1 && unnamed < total*.03;
  const at = overlap(song.score,stats.three>=1 ? 3 : 2);
  return html`<section class="grid facts">
    <div><h2>Checked lines</h2>
      ${stats.together >= 1 ? html`<p>Parts overlap for ${duration(stats.together)}${stats.three >= 1 ? ", including "+duration(stats.three)+" with at least three lines" : ""}.${at!=null ? html` See ${seek(at)}.` : ""}</p>` : ""}</div>
    <table><thead><tr><th>Voice</th><th>Sung</th>${onTop ? html`<th>On top</th>` : ""}${ranges.length ? html`<th>Range</th><th>High at</th>` : ""}</tr></thead>
      <tbody>${people.map(m=>{
        const r = stats.range[m];
        return html`<tr><th>${key(m)}</th><td>${duration(stats.seconds[m])}</td>
          ${onTop ? html`<td>${stats.top[m] ? duration(stats.top[m]) : "–"}</td>` : ""}
          ${ranges.length ? html`<td>${r ? note(r.low)+"–"+note(r.high) : "–"}</td><td>${r ? seek(r.high_at) : "–"}</td>` : ""}</tr>`;
      })}</tbody></table></section>`;
}

// Only the exceptions get a word. A sourced, agreed part needs none.
function attribution(part) {
  const ev = part.evidence ?? [];
  if (!ev.some(e=>e.kind!=="model")) return ["Unknown",ev.length?"Voice model only":""];
  const members = ranked(part.probabilities);
  const top = members.filter(m=>part.probabilities[m]>=.8*part.probabilities[members[0]]);
  const shared = part.vocal_mode==="multi-singer-unison";
  const label = top.map(m=>MEMBER_NAME[m]).join(shared ? " and " : " / ");
  const certainty = part.status==="open" ? "Open" : part.status==="consensus" ? "" :
    ev.every(e=>e.kind==="listening") ? "Our ear" : top.length > 1 && !shared ? "Unsettled" : "";
  return [label,certainty];
}

function partRow(song,sid,part,i) {
  const pid=part.id ?? String(i+1), id="part-"+sid+"-"+pid;
  const q=song.questions?.find(q=>anchor(q)===id);
  const [who,certainty]=attribution(part);
  const count=part.evidence?.length ?? 0;
  const disputed=part.accounts || (q && claimsFor(song,q).length);
  const flag=disputed ? "Sources disagree" : q ? "Open" : "";
  const row=html`<span>${sentenceCase(part.role)}</span><b>${disputed ? "" : coloured(who)}</b><span class="${flag ? "flag" : "how"}">${flag || certainty}</span><span class="count">${count ? count+(count===1 ? " source" : " sources") : ""}</span>`;
  return html`<article id="${id}" class="part">
    ${count ? html`<details><summary class="part-row">${row}</summary><div class="evidence">${part.evidence.map(e=>html`<p>${e.summary}<cite>${source(e)}</cite></p>`)}</div></details>` : html`<div class="part-row">${row}</div>`}
    ${q ? html`<h3>${marked(shortQuestion(q,song),q.mark)}</h3>${ballot(song,q,true)}`
      : part.accounts ? html`<h3>${coloured(part.question)}</h3>${answerList(published(part))}` : ""}</article>`;
}

function parts(song) {
  const sections = song.data?.sections ?? [];
  const others = (song.questions ?? []).filter(q=>!sections.some(s=>s.id===q.section && s.parts.some(p=>p.id===q.part)));
  if (!sections.length && !others.length) return html`<section class="block" id="uncharted-h"><h2>Vocal credits</h2><p>No sources for individual parts yet.</p><p class="submit">${evidenceLink(song)}</p></section>`;
  return html`<section class="block"><div class="heading"><h2>Who sings what</h2></div>
    ${sections.map((s,i)=>{
      const sid=s.id??String(i+1);
      return html`<section class="grid section" id="sec-${sid}">
        <div><h3 id="sec-${sid}-h"><a href="#sec-${sid}">${s.name}</a></h3><span class="small">${sectionTime(s)}</span></div>
        <div>${s.parts.map((p,j)=>partRow(song,sid,p,j))}</div>
      </section>`;
    })}
    ${others.map(q=>html`<article class="grid section" id="${anchor(q)}"><div><h3>${sentenceCase(q.section.replaceAll("-"," "))}</h3><span class="small">${q.from!=null && song.score ? seek(q.from) : ""}</span></div>
      <div class="part"><h3>${marked(shortQuestion(q,song),q.mark)}</h3>${ballot(song,q,true)}</div></article>`)}
    <p class="submit">${evidenceLink(song)}</p>
  </section>`;
}

export function dossier(song,prefix) {
  const {home,data,score}=song, track=home?.track;
  const {prev,next}=adjacentTracks(home?.album,song.id);
  const trackId=data?.external_links?.spotify_track_id;
  const albumId=home?.album.external_ids.spotify_album_id;
  const spotify=trackId?"track/"+trackId:albumId?"album/"+albumId:null;
  const reel=data?.external_links?.instagram_reel_url;
  const story=data?.notes?.split(/(?<=[^A-Z]\.)\s+(?=[A-Z])/).filter(s=>! /^(Compiled (from|on) |Times are approximate|Section times have not been measured|Pollack works by ear)/.test(s)).join(" ");
  const recorded=[data?.studio,data?.recording_dates?.map(longDate).join(", ")].filter(Boolean).join(", ");
  const notes=[story,recorded && "Recorded: "+recorded+".",track?.credited_lead?.note,track?.origin_note].filter(Boolean).join(" ");
  return html`<main id="main">
    ${song.isExample ? html`<p>Format example for local review</p>` : ""}
    <h1>${song.title}</h1>
    <p class="meta">${home ? html`<span><a href="${prefix}albums/${home.album.id}/">${home.album.title}</a>, ${track.year}</span>
      ${track.writers ? html`<span class="writers">${track.writers}</span>` : ""}${track.credited_lead ? html`<span class="credit">Credited lead: ${creditLabel(track.credited_lead)}</span>` : ""}` : ""}
      ${spotify ? html`<span><a href="https://open.spotify.com/${spotify}" data-umami-event="beatles-spotify">Listen on Spotify</a></span>` : ""}
      ${reel ? html`<span><a href="${safeUrl(reel)}" data-umami-event="beatles-reel">Watch on Instagram</a></span>` : ""}</p>
    ${songMap(song,prefix)}
    ${score || song.map || notes ? html`<p class="song-notes" id="provenance-h">${notes}</p>` : ""}
    ${facts(song)}${parts(song)}
    ${song.findings?.length ? html`<section class="block"><div class="heading"><h2>Findings</h2></div>
      ${song.findings.map(f=>html`<a class="row" href="${prefix}findings/${f.slug}/"><h3>${coloured(f.title)}</h3></a>`)}
    </section>` : ""}
    <nav class="pager" aria-label="Adjacent tracks"><span>${prev ? html`<a href="${prefix}songs/${prev.song_id}/">← ${prev.title}</a>` : ""}</span>${next ? html`<a href="${prefix}songs/${next.song_id}/">${next.title} →</a>` : ""}</nav>
  </main>`;
}
