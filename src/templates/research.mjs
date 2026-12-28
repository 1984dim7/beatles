import { html, safeUrl } from "../lib/html.mjs";
import { percent, REPO } from "../lib/data.mjs";
import { coloured } from "../lib/names.mjs";
import { answerList } from "./questions.mjs";
import { excerpt } from "./voice-map.mjs";
import { findingList } from "./discography.mjs";

export const findingsPage = cat => html`<main id="main" class="findings-index"><h1>Findings</h1>${findingList(cat,"../")}</main>`;

const certainty={ear:"Our ear",measured:"Measured",sources:"Published sources",open:"Open"};
function block(b,cat) {
  switch (b.type) {
    case "p": return html`<p>${b.text}</p>`;
    case "claims": return answerList(b.rows);
    case "table": return html`<div class="scroll"><table><thead><tr>${b.head.map(cell=>html`<th>${cell}</th>`)}</tr></thead>
      <tbody>${b.rows.map(row=>html`<tr>${row.map(cell=>html`<td>${cell}</td>`)}</tr>`)}</tbody></table></div>`;
    case "score": {
      const song=cat.songs.get(b.song);
      const map=excerpt(song,b.from,b.to);
      return map ? html`<figure>${map}<figcaption>${b.caption} <a href="../../songs/${b.song}/?t=${b.from}#vmap-h">${song.title} →</a></figcaption></figure>` : "";
    }
  }
}
export function findingPage(f,cat) {
  // The first passage sits directly under the headline.
  const first=f.body.find(b=>b.type==="score" && cat.songs.get(b.song)?.score);
  // A passage's caption already links its song.
  const unlinked=f.songs.filter(s=>!f.body.some(b=>b.type==="score" && b.song===s && cat.songs.get(s).score));
  return html`<main id="main" class="finding">
    <header class="band"><h1>${coloured(f.title)}</h1>
    <p class="meta">${certainty[f.certainty]}</p>
    ${first ? block(first,cat) : ""}</header>
    <article class="article">${f.body.filter(b=>b!==first).map(b=>block(b,cat))}
    <h2>What would settle it</h2><p>${f.settle}</p>
    ${f.sources.length ? html`<h2>Sources</h2><ul class="sources">${f.sources.map(s=>html`<li><a href="${safeUrl(s.url)}">${s.label}</a></li>`)}</ul>` : ""}</article>
    ${unlinked.length ? html`<nav class="pager" aria-label="Songs">${unlinked.map(s=>html`<a href="../../songs/${s}/">${cat.songs.get(s).title} →</a>`)}</nav>` : ""}
  </main>`;
}

export function methodPage(cat) {
  const model=cat.findings.find(f=>f.slug==="voice-model-confuses-george-with-john");
  const scores=[...cat.songs.values()].filter(s=>s.score);
  const count=scores.filter(s=>s.stats?.seconds).length;
  const rows=[
    ["Credits and sources",html`<p>The lead credit comes from the catalogue. A singer can take the melody in one verse and move to a harmony in the next. We list the evidence for each part separately, including the sources that disagree.</p>
      <p>Session records and first-hand accounts carry more weight than transcriptions. When the only copy we’ve seen is a quotation on Wikipedia or The Beatles Bible, we name the site. Approximate section times carry an ≈ sign.</p>`],
    ["Separating voices",html`<p>We use software to isolate the vocals from the instruments. We follow changes in pitch through the recording, then listen back to individual lines and to the voices together.</p><p>A guitar can leak into the vocal track. Two singers on the same note can look like one, and a singer recording a second part can sound like two people.</p>`],
    ...(scores.length ? [["Reading the score",html`<p id="reading">Time runs from left to right. Each bar is one note, moved to the nearest semitone. Higher bars mean higher notes. A thick bar marks a part checked by ear. A thin bar shows a tentative reading. In less complete maps we only name a tentative singer when a credit or a separate source supports it. Two colours together mean unison. A grey striped bar leaves the singer open. In the song list, each singer has a lane that fills while they sing. When a song has no score, grey bars show how many pitches sound at once.</p>
    <p>“Checked by ear” is the share of all the lines on the map, by length, that we confirmed by listening. On a partial map, the listed times show which passages we traced. Blank space outside them says nothing about who sang. The totals use checked lines only.</p><p>We have maps for ${scores.length} songs${count && cat.threshold ? " and show totals for the "+count+" with at least "+percent(cat.threshold)+" checked" : ""}.</p>
    <p>“On top” counts time above another part. The range uses held pitches, with tuning corrections where available. “High at” marks the first time the singer holds that highest note.</p>`]] : []),
    ["Voice model",html`<p>The model compares a voice with examples of each singer. We never use its answer alone to identify someone.</p>${model ? html`<p>${model.summary} <a href="../findings/${model.slug}/">${model.title}.</a></p>` : ""}`],
    ["Listener votes",html`<p>Votes record what listeners hear. They have no effect on the evidence or the estimates. Results appear after you vote. You can change your choice in the same browser. We check notes before publication.</p>
    <p>Your browser keeps a random identifier and a list of questions you voted on. Umami counts visits without cookies. The YouTube player loads only when you press Play. The recording and score can differ slightly in timing.</p>`],
    ["Licences",html`<p>The <a href="${REPO}">code</a> uses the MIT licence. The <a href="../data/albums.json">catalogue</a> and evidence text use <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Vocal score maps are excluded from that licence.</p>
    <p>Spotify and the Cover Art Archive supply the sleeves. Recordings and artwork belong to their respective owners. Archivo uses the <a href="../assets/fonts/OFL.txt">SIL Open Font License</a>.</p>
    <p><a href="${REPO}/blob/main/METHODOLOGY.md">Full methodology</a></p>`],
  ];
  return html`<main id="main"><h1>How we know</h1>${rows.map(([title,text])=>html`<section class="grid recording method" id="${title.toLowerCase().replaceAll(" ","-")}"><h2>${title}</h2><div>${text}</div></section>`)}</main>`;
}
