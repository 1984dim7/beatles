import { html } from "../lib/html.mjs";
import { MEMBERS, MEMBER_NAME, albumYear } from "../lib/data.mjs";
import { coloured } from "../lib/names.mjs";
import { card } from "./questions.mjs";
import { sleeve, tracks, trackKey } from "./album-page.mjs";
import { excerpt, key, leadCredits } from "./voice-map.mjs";

function shares(album) {
  const n = leadCredits(album);
  const total = n.reduce((sum,[,k])=>sum+k,0);
  let x = 0;
  return html`<svg class="shares" role="img" aria-label="Lead credits: ${n.map(([m,k])=>MEMBER_NAME[m]+" "+k).join(", ")}">${n.map(([m,k])=>{
    const at = x;
    x += k/total*100;
    return html`<rect class="${m}" x="${at.toFixed(2)}%" width="${(k/total*100).toFixed(2)}%" height="100%"/>`;
  })}</svg>`;
}

// Three questions whose passages can be drawn, each from a different song.
function openQuestions(cat,prefix) {
  const picks=[];
  for (const q of [...cat.questions].sort((a,b)=>!!b.featured-!!a.featured)) {
    const song=cat.songs.get(q.song);
    const unknown=song.score?.lines.some(l=>l.s==="unknown" && l.t>=q.from && l.t<q.to);
    if (unknown && !picks.some(p=>p.song===q.song)) picks.push(q);
  }
  if (!picks.length) return "";
  return html`<section class="block" id="charted"><div class="heading"><h2 id="charted-h">Open questions</h2><a href="${prefix}questions/">All ${cat.questions.length} questions →</a></div>
    <div class="three">${picks.slice(0,3).map(q=>card(cat,q,prefix))}</div></section>`;
}

const passage = (cat,f) => {
  const b=f.body.find(b=>b.type==="score");
  return b ? excerpt(cat.songs.get(b.song),b.from,b.to) : "";
};

// One finding with a wide passage, then titles. Then the next three
// side by side.
export function findingList(cat,prefix,home=false) {
  const entries=cat.findings;
  if (!entries.length) return "";
  if (home) return entries.slice(0,6).map(f=>html`<a class="row pair" href="${prefix}findings/${f.slug}/"><h3>${coloured(f.title)}</h3><p>${f.summary}</p></a>`);
  const drawn=entries.filter(f=>passage(cat,f));
  const lead=drawn[0], trio=drawn.slice(1,4);
  const rest=entries.filter(f=>f!==lead && !trio.includes(f));
  const link=f=>prefix+"findings/"+f.slug+"/";
  return html`${lead ? html`<a class="story" href="${link(lead)}"><div><h3>${coloured(lead.title)}</h3><p>${lead.summary}</p></div>${passage(cat,lead)}</a>` : ""}
    ${trio.length ? html`<div class="trio">${trio.map(f=>html`<a href="${link(f)}"><h3>${coloured(f.title)}</h3>${passage(cat,f)}</a>`)}</div>` : ""}
    ${rest.map(f=>html`<a class="row pair" href="${link(f)}"><h3>${coloured(f.title)}</h3><p>${f.summary}</p></a>`)}`;
}

export function home(cat,prefix,covers) {
  return html`<main id="main">
    <div class="home-head"><h1>Who sings what on Beatles records</h1><div class="keys"><span>Lead credits</span>${MEMBERS.map(key)}</div></div>
    <div class="shelf" id="discography">${cat.albums.map((album,i)=>html`<a id="album-${album.id}" href="${prefix}albums/${album.id}/" aria-label="${album.title}">
      ${sleeve(album,covers.get(album.id),i<8)}${shares(album)}<span class="title">${album.title}</span><small>${albumYear(album)}</small></a>`)}</div>
    ${openQuestions(cat,prefix)}
    ${cat.findings.length ? html`<section class="block"><div class="heading"><h2>Findings</h2><a href="${prefix}findings/">All ${cat.findings.length} findings →</a></div>${findingList(cat,prefix,true)}</section>` : ""}
    </main>`;
}

export function songsPage(cat,prefix,covers) {
  return html`<main id="main"><div class="home-head"><h1>Songs</h1>${trackKey()}</div>
    ${cat.albums.map(album=>html`<article id="album-${album.id}" class="release">
      <a href="${prefix}albums/${album.id}/">${sleeve(album,covers.get(album.id))}
      <div><h2>${album.title}</h2><p class="small">${albumYear(album)}</p></div></a>
      ${tracks(album,cat.songs,prefix)}</article>`)}</main>`;
}
