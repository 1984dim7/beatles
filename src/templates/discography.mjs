import { html } from "../lib/html.mjs";
import { albumYear, eraOf } from "../lib/data.mjs";
import { coloured, marked } from "../lib/names.mjs";
import { ballot, choices, questionURL, shortQuestion } from "./questions.mjs";
import { sleeve, tracks, trackKey } from "./album-page.mjs";
import { excerpt } from "./voice-map.mjs";

// The page opens on one question: its words, the passage, and the answers.
function lead(cat,q,prefix) {
  const song=cat.songs.get(q.song);
  const link=html`<a href="${prefix}songs/${song.id}/?t=${q.from}#vmap-h">Full song →</a>`;
  return html`<section class="band front">
    <h1>${marked(q.question,q.mark)}</h1>
    ${excerpt(song,q.from,q.to,{link})}
    ${ballot(song,q)}
  </section>`;
}

function questionRows(cat,q,prefix) {
  const others=cat.questions.filter(item=>item!==q).slice(0,6);
  if (!others.length) return "";
  return html`<section class="block" id="charted"><div class="heading"><h2 id="charted-h">Open questions</h2><a href="${prefix}questions/">All ${cat.questions.length} questions →</a></div>
    ${others.map(item=>{
      const song=cat.songs.get(item.song);
      return html`<a class="question-row" href="${questionURL(prefix,item)}"><h3>${song.title}</h3><span>${marked(shortQuestion(item,song),item.mark)}</span><span>${choices(item)}</span></a>`;
    })}
  </section>`;
}

const passage = (cat,f) => {
  const b=f.body.find(b=>b.type==="score");
  return b ? excerpt(cat.songs.get(b.song),b.from,b.to) : "";
};

// One finding with a wide passage, then titles. The index also shows the next
// three passages side by side.
export function findingList(cat,prefix,home=false) {
  let entries=cat.findings;
  if (!entries.length) return "";
  if (home) entries=entries.filter(f=>!f.songs.includes(cat.questions.find(q=>q.featured)?.song)).slice(0,6);
  const drawn=entries.filter(f=>passage(cat,f));
  const lead=drawn[0], trio=home ? [] : drawn.slice(1,4);
  const rest=entries.filter(f=>f!==lead && !trio.includes(f));
  const link=f=>prefix+"findings/"+f.slug+"/";
  return html`${lead ? html`<a class="story" href="${link(lead)}"><div><h3>${coloured(lead.title)}</h3><p>${lead.summary}</p></div>${passage(cat,lead)}</a>` : ""}
    ${trio.length ? html`<div class="trio">${trio.map(f=>html`<a href="${link(f)}"><h3>${coloured(f.title)}</h3>${passage(cat,f)}</a>`)}</div>` : ""}
    ${rest.map(f=>html`<a class="row pair" href="${link(f)}"><h3>${coloured(f.title)}</h3><p>${f.summary}</p></a>`)}`;
}

export function discography(cat,prefix,covers) {
  const feature=cat.questions.find(q=>q.featured) ?? cat.questions[0];
  const seen=new Set();
  return html`<main id="main">
    ${feature ? lead(cat,feature,prefix) : ""}
    ${questionRows(cat,feature,prefix)}
    ${cat.findings.length ? html`<section class="block"><div class="heading"><h2>Findings</h2><a href="${prefix}findings/">All findings →</a></div>${findingList(cat,prefix,true)}</section>` : ""}
    <section class="block" id="discography">
      <div class="heading" id="shelf"><h2 id="discography-h">All songs</h2>${trackKey()}</div>
      <div id="shelf-tracks"><span id="shelf-h"></span>
      ${cat.albums.map(album=>{
        const era=eraOf(album), year=album.year;
        const heading=!seen.has(era), start=year && !seen.has(year);
        seen.add(era); seen.add(year);
        return html`<article id="album-${album.id}" class="release">
          <a href="${prefix}albums/${album.id}/">
          ${heading ? html`<span id="${era}"><span id="${era}-h"></span></span>` : ""}
          ${start ? html`<span id="y${year}"></span>` : ""}
          ${sleeve(album,covers.get(album.id))}
          <div><h3>${album.title}</h3><p class="small">${albumYear(album)}</p></div></a>
          ${tracks(album,cat.songs,prefix)}</article>`;
      })}</div>
    </section></main>`;
}
