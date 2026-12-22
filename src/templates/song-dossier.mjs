// Song analysis page: vocal attribution first, cited evidence, and recording/provenance metadata below.
import { html, safeUrl } from "../lib/html.mjs";
import { MEMBER_INITIAL, MEMBER_NAME, MEMBERS, adjacentTracks, clock, creditLabel, evidenceLabel, issueUrl, positionLabel, longDate, ranked, sectionTime, sentenceCase } from "../lib/data.mjs";
import { accountChips, band, stamp } from "./bands.mjs";
import { breadcrumb } from "./layout.mjs";
import { songMap } from "./voice-map.mjs";

const MIX_LABEL = {
  "stereo-original": "Original stereo",
  "mono-original": "Original mono",
  "2009-remaster": "2009 remaster",
  "2009-stereo-remaster": "2009 stereo remaster",
  "2009-mono-remaster": "2009 mono remaster",
  "2017-plus-remix": "2017+ remix",
  "2022-plus-mal-remix": "2022+ MAL remix",
  other: "Other",
};

const KIND_LABEL = {
  model: "Model",
  documentary: "Documentary",
  "session-record": "Session record",
  listening: "Listening",
};

const TIER_LABEL = {
  primary: "Primary source",
  reference: "Reference book",
  secondary: "Secondary source",
  community: "Community",
};

const STATUS_WORD = { open: "no evidence yet", leaning: "leaning", consensus: "consensus", disputed: "disputed" };

// The survey boilerplate ("Compiled from…", "Times are approximate…") is method, not story:
// "Compiled on…" and the like included; an initial ("Alan W. Pollack") does not end a sentence.
// It goes to Recording & Provenance so the notes under the title stay about the song.
const METHOD_SENTENCE = /^(Compiled (from|on) |Times are approximate|Section times have not been measured|Pollack works by ear)/;
function splitNotes(notes) {
  const sentences = (notes ?? "").split(/(?<=[^A-Z]\.)\s+(?=[A-Z])/).filter(Boolean);
  return {
    story: sentences.filter((x) => !METHOD_SENTENCE.test(x)).join(" "),
    method: sentences.filter((x) => METHOD_SENTENCE.test(x)).join(" "),
  };
}

const MODE_LABEL = {
  single: "Single voice",
  "double-tracked": "Double-tracked",
  "multi-singer-unison": "Multi-singer unison",
  unresolved: "Unresolved",
};

function minimap(song) {
  const sections = song.data.sections;
  return html`<nav class="minimap surface-vellum" aria-label="Song structure">
  <h2 class="minimap__head">Structure</h2>
  <ol class="minimap__list">
    ${sections.map(
      (s, i) =>
        html`<li><a class="minimap__item" href="#sec-${s.id ?? i + 1}"><span class="minimap__name">${s.name}</span><span class="minimap__time mono">${s.start != null ? `${s.time_basis === "approximate" ? "≈" : ""}${clock(s.start)}` : "—"}</span>${partsLeads(s)}</a></li>`,
    )}
  </ol>
</nav>`;
}

// One chip per part: who most likely sings it. A disputed part gets a ruled ring, a part with no
// evidence a dashed blank, so the state reads without colour.
function partsLeads(section) {
  return html`<span class="minimap__leads">${section.parts.map((p) => {
    if (p.accounts) {
      const said = `${sentenceCase(p.role)}: ${p.accounts.map((a) => a.label).join(", or ")}, disputed`;
      return html`<span class="minimap__part minimap__part--disputed">${p.accounts.map((a, i) => html`${i ? html`<span class="minimap__vs" aria-hidden="true">/</span>` : ""}${accountChips(a)}`)}<span class="vh">${said}</span></span>`;
    }
    // A near tie (two singers on one line, or a split verdict) shows both.
    const [a, b] = ranked(p.probabilities);
    const leads = p.probabilities[b] >= 0.8 * p.probabilities[a] ? [a, b] : [a];
    const said = `${sentenceCase(p.role)}: ${p.status === "open" ? "unknown" : leads.map((m) => MEMBER_NAME[m]).join(" and ")}, ${STATUS_WORD[p.status] ?? p.status}`;
    return p.status === "open"
      ? html`<span class="minimap__part"><span class="chip chip--blank" aria-hidden="true"></span><span class="vh">${said}</span></span>`
      : html`<span class="minimap__part${p.status === "disputed" ? " minimap__part--disputed" : ""}">${leads.map((m) => html`<span class="chip chip--${m}" aria-hidden="true">${MEMBER_INITIAL[m]}</span>`)}<span class="vh">${said}</span></span>`;
  })}</span>`;
}

const supportsLabel = (s, either) => (Array.isArray(s) ? s.map((m) => MEMBER_NAME[m]).join(either ? " or " : " + ") : MEMBER_NAME[s]);

const TIER_COUNT = {
  primary: ["primary source", "primary sources"],
  reference: ["reference work", "reference works"],
  secondary: ["secondary source", "secondary sources"],
  community: ["community source", "community sources"],
};

// The competing accounts of a disputed part, side by side. A per-singer percentage cannot show
// "one voice doubled, or two people", so it is folded away underneath.
function accountsView(part) {
  const byId = new Map(part.evidence.map((e) => [e.id, e]));
  const sides = part.accounts.map((a) => {
    const evidence = a.evidence.map((id) => byId.get(id));
    const tiers = Object.keys(TIER_COUNT)
      .map((t) => [t, new Set(evidence.filter((e) => e.tier === t).map((e) => e.source)).size])
      .filter(([, n]) => n);
    return { ...a, sources: new Set(evidence.map((e) => e.source)), tiers };
  });
  const seen = new Map();
  for (const side of sides) for (const s of side.sources) seen.set(s, (seen.get(s) ?? 0) + 1);
  const both = [...seen.values()].filter((n) => n > 1).length;
  const neutral = part.evidence.filter((e) => !part.accounts.some((a) => a.evidence.includes(e.id))).length;
  const notes = [
    both ? `${both === 1 ? "One source is" : `${both} sources are`} cited on more than one side.` : "",
    neutral ? `${neutral === 1 ? "One further source names" : `${neutral} further sources name`} no singer.` : "",
  ].filter(Boolean).join(" ");
  return html`<div class="accounts">
    <p class="accounts__question">${part.question}</p>
    <ul class="accounts__list">${sides.map((a) => html`<li class="account">
      ${accountChips(a)}
      <strong class="account__label">${a.label}</strong>
      <span class="account__tiers">${a.tiers.map(([t, n]) => `${n} ${TIER_COUNT[t][n === 1 ? 0 : 1]}`).join(", ")}</span>
    </li>`)}</ul>
    ${notes ? html`<p class="accounts__note">${notes}</p>` : ""}
    <details class="accounts__fold"><summary>Estimate per singer, from the same evidence</summary>${band(part.probabilities, part.status)}</details>
  </div>`;
}

function evidenceCard(ev, part) {
  const either = part.accounts?.some((a) => a.mode === "either" && a.evidence.includes(ev.id));
  const sourceText = ev.source ?? (ev.source_url ? new URL(ev.source_url).hostname : null);
  return html`<li class="ev ev--${ev.kind}">
  <p class="ev__head">
    <span class="ev__kind">${KIND_LABEL[ev.kind] ?? ev.kind}</span>
    ${ev.tier ? html`<span class="ev__tier">${TIER_LABEL[ev.tier]}</span>` : ""}
    ${ev.supports ? html`<span class="ev__supports">→ ${supportsLabel(ev.supports, either)}</span>` : ""}
    ${ev.weight != null ? html`<span class="ev__weight mono">Weight ${ev.weight}</span>` : ""}
    ${ev.created_at ? html`<span class="ev__date mono">${ev.created_at}</span>` : ""}
  </p>
  <p class="ev__summary">${ev.summary}</p>
  ${ev.scores
    ? html`<dl class="ev__scores mono" aria-label="Raw model scores">${MEMBERS.map((m) => html`<div><dt>${MEMBER_NAME[m]}</dt><dd>${ev.scores[m].toFixed(2)}</dd></div>`)}</dl>`
    : ""}
  ${ev.model_meta
    ? html`<p class="ev__meta mono">${[ev.model_meta.engine, ev.model_meta.version, ev.model_meta.speaker_model, ev.model_meta.reference_set, ev.model_meta.si_sdr_db != null ? `SI-SDR ${ev.model_meta.si_sdr_db} dB` : null].filter(Boolean).join(" · ")}</p>`
    : ""}
  ${sourceText || ev.contributor
    ? html`<p class="ev__source">${sourceText ? html`<span class="ev__label">Source:</span> ${ev.source_url ? html`<a href="${safeUrl(ev.source_url)}" rel="noopener noreferrer">${sourceText}</a>` : sourceText}` : ""}${ev.contributor ? html` <span class="ev__by mono">— <a href="${safeUrl(`https://github.com/${ev.contributor}`)}" rel="noopener noreferrer">@${ev.contributor}</a></span>` : ""}</p>`
    : ""}
</li>`;
}

function partBlock(song, section, part, sid, index) {
  const pid = part.id ?? String(index + 1);
  const anchor = `part-${sid}-${pid}`;
  const name = `${section.name}, ${part.role}`;
  return html`<article class="part surface-card" id="${anchor}" data-status="${part.status}">
  <header class="part__head">
    <h3 class="part__role">${sentenceCase(part.role)}</h3>
    <p class="part__meta mono">
      ${part.vocal_mode ? html`<span>${MODE_LABEL[part.vocal_mode] ?? part.vocal_mode}</span>` : ""}
      ${part.pitch_range ? html`<span>${part.pitch_range}</span>` : ""}
      ${part.voice_id ? html`<span>voice ${part.voice_id}</span>` : ""}
      ${part.uncertainty != null ? html`<span>σ ${part.uncertainty}</span>` : ""}
    </p>
    ${stamp(part.status)}
  </header>
  ${part.accounts ? accountsView(part) : band(part.probabilities, part.status)}
  ${part.evidence?.length ? html`<h4 class="evidence-title mono">Evidence (${part.evidence.length})</h4>` : ""}
  ${part.evidence?.length
    ? html`<ol class="evidence">${part.evidence.map((ev) => evidenceCard(ev, part))}</ol>`
    : html`<p class="part__empty">No evidence yet</p>`}
  <footer class="part__foot">
    <a class="part__add" href="${safeUrl(issueUrl({ song: song.data, section, part }))}" rel="noopener noreferrer" data-umami-event="beatles-submit-evidence" aria-label="Submit evidence for ${name}">Submit evidence for this part</a>
    <button class="btn btn--copy" type="button" data-copy-hash="#${anchor}" aria-label="Copy link to ${name}" hidden><span data-copy-label>Copy link</span></button>
  </footer>
</article>`;
}

function sectionBlock(song, section, index) {
  const sid = section.id ?? String(index + 1);
  return html`<section class="section" id="sec-${sid}" aria-labelledby="sec-${sid}-h">
  <header class="section__head">
    <h2 class="section__name" id="sec-${sid}-h">${section.name}</h2>
    <p class="section__time mono">${sectionTime(section) ?? "Time not yet measured"}${section.source_mix ? html` · ${MIX_LABEL[section.source_mix]}` : ""}${section.time_basis === "approximate" ? html` · <span class="section__approx">approximate, not yet measured</span>` : ""}</p>
    <button class="btn btn--copy" type="button" data-copy-hash="#sec-${sid}" aria-label="Copy link to ${section.name}" hidden><span data-copy-label>Copy link</span></button>
  </header>
  ${section.parts.map((part, i) => partBlock(song, section, part, sid, i))}
</section>`;
}

function uncharted(song) {
  const credit = creditLabel(song.home?.track.credited_lead);
  return html`<section class="uncharted surface-card" aria-labelledby="uncharted-h">
  <h2 class="uncharted__title" id="uncharted-h">No one has charted this song yet</h2>
  <p class="uncharted__body">${credit ? `The usual credit is ${credit}. ` : ""}Nobody has cited a source for the individual parts yet. One book page, session record or careful listening note is enough to start.</p>
  <p class="uncharted__cta"><a class="btn btn--submit" href="${safeUrl(issueUrl({ song }))}" rel="noopener noreferrer" data-umami-event="beatles-submit-evidence">Submit evidence</a></p>
</section>`;
}

function provenanceSection(song, prefix) {
  const d = song.data ?? {};
  const home = song.home;
  const others = song.appearances.filter((a) => a.album.id !== home?.album.id);
  const p = d.provenance ?? {};
  const items = [];

  if (home) {
    items.push({
      label: home.album.category === "other" ? "Listed under" : "Album",
      value: html`<a href="${prefix}albums/${home.album.id}/">${home.album.title}</a>${home.album.catalog_number ? html` <span class="mono provenance__muted">${home.album.catalog_number}</span>` : ""}`,
    });
    if (home.track.writers) items.push({ label: "Written by", value: home.track.writers });
    if (home.track.credited_lead) {
      items.push({
        label: "Credited lead",
        value: html`${creditLabel(home.track.credited_lead)}${home.track.credited_lead.note ? html` <span class="provenance__muted">— ${home.track.credited_lead.note}</span>` : ""}`,
      });
    }
    items.push({
      label: "Position",
      value: html`<span class="mono">${positionLabel(home.track)}</span>`,
    });
    items.push({
      label: "First issued",
      value: html`<span class="mono">${home.track.year}</span>${home.track.origin_note ? html` — ${home.track.origin_note}` : ""}`,
    });
  }
  if (others.length) {
    items.push({
      label: "Also on",
      value: html`${others.map(
        (a, i) =>
          html`${i ? ", " : ""}<a href="${prefix}albums/${a.album.id}/">${a.album.title}</a> <span class="mono provenance__muted">${positionLabel(a.track)}</span>`,
      )}`,
    });
  }
  if (d.recording_dates?.length) {
    items.push({
      label: "Recording dates",
      value: html`<span class="mono">${d.recording_dates.map(longDate).join(" · ")}</span>`,
    });
  }
  if (d.studio) {
    items.push({ label: "Studio", value: d.studio });
  }
  const method = splitNotes(d.notes).method;
  if (method) {
    items.push({ label: "Method", value: method });
  }
  if (p.source_mix) {
    items.push({ label: "Reference mix", value: MIX_LABEL[p.source_mix] ?? p.source_mix });
  }
  if (p.audio_sha256) {
    items.push({
      label: "Audio SHA-256",
      value: html`<code class="mono provenance__hash">${p.audio_sha256}</code>${p.sample_rate_hz ? html` <span class="mono provenance__muted">${p.sample_rate_hz} Hz</span>` : ""}`,
    });
  }
  if (p.breaker_version) {
    items.push({ label: "Analysis", value: html`<span class="mono">Breaker ${p.breaker_version}</span>` });
  }

  if (!items.length) return "";

  return html`<section class="provenance" aria-labelledby="provenance-h">
  <h2 class="provenance__title" id="provenance-h">Recording &amp; Provenance</h2>
  <dl class="provenance__grid surface-well">
    ${items.map((item) => html`<div class="provenance__item" ${["Method", "Audio SHA-256"].includes(item.label) ? html`data-wide` : ""}><dt>${item.label}</dt><dd>${item.value}</dd></div>`)}
  </dl>
</section>`;
}

export function dossier(song, prefix) {
  const home = song.home;
  const d = song.data ?? {};
  const charted = Boolean(song.data);
  const summary = song.summary;
  const spotifyTrack = d.external_links?.spotify_track_id;
  const spotifyAlbum = home?.album.external_ids.spotify_album_id;
  const listen = spotifyTrack
    ? `https://open.spotify.com/track/${spotifyTrack}`
    : spotifyAlbum
      ? `https://open.spotify.com/album/${spotifyAlbum}`
      : null;
  const reelUrl = d.external_links?.instagram_reel_url;
  const { prev, next } = adjacentTracks(home?.album, song.id);

  const crumbs = [{ label: "Home", href: prefix }];
  if (home) crumbs.push({ label: home.album.title, href: `${prefix}albums/${home.album.id}/` });
  crumbs.push({ label: song.title });

  const kicker = home
    ? `${home.album.title} · ${positionLabel(home.track)} · ${home.track.year}`
    : d.album
      ? `${d.album}${d.year ? ` · ${d.year}` : ""}`
      : "";

  return html`<main id="main" class="dossier">
  ${song.isExample ? html`<p class="banner">Format example, not a real song. Built only with --with-example for local review.</p>` : ""}

  <div class="page-top">
    ${breadcrumb(crumbs)}
    ${home
      ? html`<a class="back-link" href="${prefix}albums/${home.album.id}/">← Back to ${home.album.title}</a>`
      : html`<a class="back-link" href="${prefix}">← Back to home</a>`}
  </div>

  <header class="dossier__head">
    ${kicker ? html`<p class="dossier__kicker mono">${kicker}</p>` : ""}
    <h1 class="dossier__title">${song.title}</h1>
    ${summary
      ? html`<div class="dossier__summary">
        ${stamp(summary.status)}
        <span class="dossier__parts mono">${[
          `${summary.parts} ${summary.parts === 1 ? "part" : "parts"}`,
          summary.disputedParts ? `${summary.disputedParts} disputed` : null,
          evidenceLabel(summary.evidenceCount),
        ].filter(Boolean).join(" · ")}</span>
      </div>`
      : ""}
    <div class="dossier__actions">
      ${summary?.disputedParts ? html`<a class="btn" href="#part-${summary.focus.section.id}-${summary.focus.part.id}">Disputed part ↓</a>` : ""}
      ${listen ? html`<a class="btn" href="${safeUrl(listen)}" rel="noopener noreferrer" data-umami-event="beatles-spotify">Listen on Spotify</a>` : ""}
      <a class="btn btn--submit" href="${safeUrl(issueUrl({ song: song.data ?? song }))}" rel="noopener noreferrer" data-umami-event="beatles-submit-evidence">Submit evidence</a>
      ${reelUrl ? html`<a class="btn" href="${safeUrl(reelUrl)}" rel="noopener noreferrer" data-umami-event="beatles-reel">Watch explainer reel</a>` : ""}
    </div>
    ${charted && splitNotes(d.notes).story ? html`<p class="dossier__notes">${splitNotes(d.notes).story}</p>` : ""}
  </header>

  ${songMap(song)}

  <div class="dossier__body">
  ${charted ? minimap(song) : ""}

  <div class="dossier__analysis">
    ${charted ? d.sections.map((s, i) => sectionBlock(song, s, i)) : uncharted(song)}
  </div>

  </div>
  ${provenanceSection(song, prefix)}

  ${home
    ? html`<nav class="pager" aria-label="Adjacent vocal tracks">
      <div class="pager__prev">
        ${prev ? html`<a class="pager__link" href="${prefix}songs/${prev.song_id}/">← ${prev.title}</a>` : ""}
      </div>
      <div class="pager__center">
        <a class="pager__hub" href="${prefix}albums/${home.album.id}/">↑ ${home.album.title}</a>
      </div>
      <div class="pager__next">
        ${next ? html`<a class="pager__link" href="${prefix}songs/${next.song_id}/">${next.title} →</a>` : ""}
      </div>
    </nav>`
    : ""}
</main>`;
}
