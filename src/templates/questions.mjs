import { html, safeUrl } from "../lib/html.mjs";
import { clock, issueUrl, sentenceCase, MEMBERS, MEMBER_NAME } from "../lib/data.mjs";
import { coloured, marked } from "../lib/names.mjs";
import { apiBase } from "./layout.mjs";
import { excerpt } from "./voice-map.mjs";

export const anchor = q => "part-"+q.section+"-"+q.part;
export const questionURL = (prefix,q) => prefix+"songs/"+q.song+"/#"+anchor(q);
export const choices = q => q.options.slice(0,-1).map((option,i)=>html`${i ? " / " : ""}${coloured(option.label)}`);
export const source = e => e.source_url ? html`<a href="${safeUrl(e.source_url)}">${e.source ?? e.source_url}</a>` : e.source;
export const evidenceLink = (song,section,part) => html`<a href="${issueUrl({song,section,part})}" data-umami-event="beatles-submit-evidence">Submit evidence</a>`;

// The same question without the song title, for places that already name the song.
export const shortQuestion = (q,song) => q.short ?? q.question.replace(" in "+song.title,"");

const named = label => MEMBERS.filter(m => new RegExp("\\b"+MEMBER_NAME[m]+"\\b").test(label));
const sameSet = (a,b) => a.length===b.length && a.every(m=>b.includes(m));

// Published answers to one part: the accounts in the song file, or a finding's claims.
export function published(part) {
  return (part?.accounts ?? []).map(a => {
    const cited = part.evidence.filter(e=>a.evidence.includes(e.id) && e.source);
    return { answer:a.label, members:named(a.label), who:cited[0]?.source, url:cited[0]?.source_url, more:cited.length-1 };
  });
}
export function claimsFor(song,q) {
  const part = song.data?.sections.find(s=>s.id===q.section)?.parts.find(p=>p.id===q.part);
  if (part?.accounts) return published(part);
  if (!q.featured) return [];
  return song.findings.flatMap(f=>f.body).find(b=>b.type==="claims")?.rows ?? [];
}

const tone = members => members?.length===1 ? members[0] : "";
const cite = r => r?.who ? html`<cite>${r.url ? html`<a href="${safeUrl(r.url)}">${r.who}</a>` : r.who}${r.more>0 ? " and "+r.more+" more" : ""}</cite>` : "";

// Claims without a vote: who says what, one row each.
export function answerList(rows) {
  return html`<ul class="answers">${rows.map(r=>html`<li class="answer ${tone(r.members)}">
    <span class="answer-name">${coloured(r.answer ?? r.label)}</span>${cite(r)}
    ${r.basis ? html`<p>${r.basis}</p>` : ""}</li>`)}</ul>`;
}

// One row per answer: the name, who says so, and the vote. The row is the button.
export function ballot(song,q,withNotes=false) {
  const claims = claimsFor(song,q);
  const used = new Set();
  const rows = q.options.map(o => {
    const claim = claims.find(c=>!used.has(c) && c.answer===o.label)
      ?? claims.find(c=>!used.has(c) && o.members.length && sameSet(c.members,o.members));
    if (claim) used.add(claim);
    return { ...o, claim };
  });
  if (!apiBase) {
    const plain = claims.length ? claims : q.options.slice(0,-1);
    return answerList(plain.map(({basis,...row})=>row));
  }
  return html`<div class="ballot">
    <form aria-label="${q.question}" data-vote="${q.id}">
      <ul class="answers" data-vote-results hidden>${rows.map(o=>html`<li class="answer ${tone(o.members)}" data-option="${o.id}">
        <button name="option" value="${o.id}" type="submit" aria-pressed="false"><span class="answer-name">${coloured(o.label)}</span></button>
        ${cite(o.claim)}<span class="tally"><span class="ask" aria-hidden="true">Vote</span><span data-count></span></span></li>`)}</ul>
      <p class="vote-status" data-vote-status aria-live="polite"></p>
    </form>
    ${withNotes ? notes(q) : ""}
  </div>`;
}

function notes(q) {
  return html`<details class="notes"><summary>Listener notes</summary>
  <form data-note="${q.id}">
    <ul data-notes></ul>
    <div><label>Time <input name="at" required value="${clock(q.from ?? 0)}" size="6"></label>
    <label>Name (optional) <input name="name" maxlength="40"></label></div>
    <label>Note for review<textarea rows="3" maxlength="500" name="body" required></textarea></label>
    <button class="button">Submit note</button><span data-vote-status aria-live="polite"></span>
  </form></details>`;
}

function card(cat,q,prefix) {
  const song = cat.songs.get(q.song);
  return html`<section class="question" id="${q.song}-${q.section}-${q.part}">
    <a class="question-head" href="${questionURL(prefix,q)}"><h2>${marked(shortQuestion(q,song),q.mark)}</h2>
      <span>${song.title}${q.from!=null ? ", "+clock(q.from) : ""} →</span></a>
    ${excerpt(song,q.from,q.to,{keys:false})}
    ${ballot(song,q)}</section>`;
}

export function questionsPage(cat,prefix) {
  const first = cat.questions.find(q=>q.featured) ?? cat.questions[0];
  return html`<main id="main" class="questions">
    <div class="band"><h1>Open questions</h1>${first ? card(cat,first,prefix) : ""}</div>
    <div class="question-list">${cat.questions.filter(q=>q!==first).map(q=>card(cat,q,prefix))}</div></main>`;
}
