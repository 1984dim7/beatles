// 第3階層: EMI 録音シート風の楽曲詳細
import { html, safeUrl } from "../lib/html.mjs";
import { t, both } from "../lib/i18n.mjs";
import { MEMBER_NAME, MEMBERS, clock, issueUrl, positionLabel, percent, longDate } from "../lib/data.mjs";
import { band, stamp } from "./bands.mjs";
import { langToggle } from "./layout.mjs";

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

const none = () => html`<span class="sheet__none">${t("notRecorded")}</span>`;

function sheetRow(label, value) {
  return html`<tr><th scope="row">${label}</th><td>${value}</td></tr>`;
}

function recordingSheet(song, prefix) {
  const d = song.data ?? {};
  const home = song.home;
  const spotifyTrack = d.external_links?.spotify_track_id;
  const spotifyAlbum = home?.album.external_ids.spotify_album_id;
  const listen = spotifyTrack
    ? `https://open.spotify.com/track/${spotifyTrack}`
    : spotifyAlbum
      ? `https://open.spotify.com/album/${spotifyAlbum}`
      : null;
  const others = song.appearances.filter((a) => a.album.id !== home?.album.id);
  const p = d.provenance ?? {};
  return html`<table class="sheet">
  <caption class="sheet__caption mono"><span class="sheet__caption-inner"><span>EMI STUDIOS · ${t("recordingSheet")}</span><span class="sheet__ref">SONG REF. ${song.id.toUpperCase()}</span></span></caption>
  <tbody>
    ${home ? sheetRow(t("album"), html`<a href="${prefix}albums/${home.album.id}/#album-${home.album.id}">${home.album.title}</a> <span class="mono sheet__muted">${home.album.catalog_number}</span>`) : ""}
    ${home ? sheetRow(t("position"), html`<span class="mono">${positionLabel(home.track)}</span>`) : ""}
    ${home ? sheetRow(t("firstIssued"), html`<span class="mono">${home.track.year}</span>${home.track.origin_note ? html` — ${home.track.origin_note}` : ""}`) : ""}
    ${others.length ? sheetRow(t("alsoOn"), html`${others.map((a, i) => html`${i ? ", " : ""}<a href="${prefix}albums/${a.album.id}/#album-${a.album.id}">${a.album.title}</a> <span class="mono sheet__muted">${positionLabel(a.track)}</span>`)}`) : ""}
    ${sheetRow(t("recordingDates"), d.recording_dates?.length ? html`<span class="mono">${d.recording_dates.map(longDate).join(" · ")}</span>` : none())}
    ${sheetRow(t("studio"), d.studio ?? none())}
    ${sheetRow(t("referenceMix"), p.source_mix ? MIX_LABEL[p.source_mix] : none())}
    ${sheetRow(t("audioHash"), p.audio_sha256 ? html`<code class="mono sheet__hash">${p.audio_sha256}</code>${p.sample_rate_hz ? html` <span class="mono sheet__muted">${p.sample_rate_hz} Hz</span>` : ""}` : none())}
    ${sheetRow(t("analysis"), p.breaker_version ? html`<span class="mono">Breaker ${p.breaker_version}</span>` : none())}
    ${sheetRow(t("listen"), listen ? html`<a href="${safeUrl(listen)}" rel="noopener noreferrer">${t("listenSpotify")}</a>` : none())}
    ${d.external_links?.instagram_reel_url ? sheetRow(t("reel"), html`<a href="${safeUrl(d.external_links.instagram_reel_url)}" rel="noopener noreferrer">Instagram</a>`) : ""}
  </tbody>
</table>`;
}

function minimap(song) {
  const sections = song.data.sections;
  return html`<nav class="minimap" aria-label="${both("structure")}">
  <h2 class="minimap__head mono">${t("structure")}</h2>
  <ol class="minimap__list">
    ${sections.map(
      (s, i) => html`<li><a class="minimap__item" href="#sec-${s.id ?? i + 1}"><span class="minimap__name">${s.name}</span><span class="minimap__time mono">${clock(s.start)}</span>${partsDots(s)}</a></li>`,
    )}
  </ol>
</nav>`;
}

function partsDots(section) {
  return html`<span class="minimap__dots" aria-hidden="true">${section.parts.map((p) => html`<span class="dot dot--${p.status}"></span>`)}</span>`;
}

const supportsLabel = (s) => (Array.isArray(s) ? s.map((m) => MEMBER_NAME[m]).join(" + ") : MEMBER_NAME[s]);

function evidenceCard(ev) {
  const sourceText = ev.source ?? (ev.source_url ? new URL(ev.source_url).hostname : null);
  return html`<li class="ev ev--${ev.kind}">
  <p class="ev__head mono"><span class="ev__kind">[${t(`kind_${ev.kind}`)}]</span>${ev.supports ? html`<span class="ev__supports">→ ${supportsLabel(ev.supports)}</span>` : ""}${ev.weight != null ? html`<span class="ev__weight">${t("weight")} ${ev.weight}</span>` : ""}${ev.created_at ? html`<span class="ev__date">${ev.created_at}</span>` : ""}</p>
  <p class="ev__summary">${ev.summary}</p>
  ${ev.scores
    ? html`<dl class="ev__scores mono" aria-label="${both("rawScores")}">${MEMBERS.map((m) => html`<div><dt>${MEMBER_NAME[m]}</dt><dd>${ev.scores[m].toFixed(2)}</dd></div>`)}</dl>`
    : ""}
  ${ev.model_meta
    ? html`<p class="ev__meta mono">${[ev.model_meta.engine, ev.model_meta.version, ev.model_meta.speaker_model, ev.model_meta.reference_set, ev.model_meta.si_sdr_db != null ? `SI-SDR ${ev.model_meta.si_sdr_db} dB` : null].filter(Boolean).join(" · ")}</p>`
    : ""}
  ${sourceText || ev.contributor
    ? html`<p class="ev__source">${sourceText ? html`<span class="mono">${t("source")}:</span> ${ev.source_url ? html`<a href="${safeUrl(ev.source_url)}" rel="noopener noreferrer">${sourceText}</a>` : sourceText}` : ""}${ev.contributor ? html` <span class="ev__by mono">— <a href="${safeUrl(`https://github.com/${ev.contributor}`)}" rel="noopener noreferrer">@${ev.contributor}</a></span>` : ""}</p>`
    : ""}
</li>`;
}

function partBlock(song, section, part, sid, index) {
  const pid = part.id ?? String(index + 1);
  const anchor = `part-${sid}-${pid}`;
  return html`<article class="part" id="${anchor}" data-status="${part.status}">
  <header class="part__head">
    <h3 class="part__role">${part.role}</h3>
    <p class="part__meta mono">
      ${part.vocal_mode ? html`<span>${t(`mode_${part.vocal_mode}`)}</span>` : ""}
      ${part.pitch_range ? html`<span>${part.pitch_range}</span>` : ""}
      ${part.voice_id ? html`<span>voice ${part.voice_id}</span>` : ""}
      ${part.uncertainty != null ? html`<span>σ ${part.uncertainty}</span>` : ""}
    </p>
    ${stamp(part.status)}
  </header>
  ${band(part.probabilities, part.status)}
  ${part.evidence?.length
    ? html`<ol class="evidence">${part.evidence.map(evidenceCard)}</ol>`
    : html`<p class="part__empty">${t("noEvidence")}</p>`}
  <footer class="part__foot">
    <a class="btn btn--submit" href="${safeUrl(issueUrl({ song: song.data, section, part }))}" rel="noopener noreferrer">+ ${t("submitEvidencePart")}</a>
    <button class="btn btn--copy mono" type="button" data-copy-hash="#${anchor}" hidden><span data-copy-label>${t("copyLink")}</span></button>
  </footer>
</article>`;
}

function sectionBlock(song, section, index) {
  const sid = section.id ?? String(index + 1);
  return html`<section class="section" id="sec-${sid}" aria-labelledby="sec-${sid}-h">
  <header class="section__head">
    <h2 class="section__name" id="sec-${sid}-h">${section.name}</h2>
    <p class="section__time mono">${clock(section.start)}–${clock(section.end)}${section.source_mix ? html` · ${MIX_LABEL[section.source_mix]}` : ""}</p>
    <button class="btn btn--copy mono" type="button" data-copy-hash="#sec-${sid}" hidden><span data-copy-label>${t("copyLink")}</span></button>
  </header>
  ${section.parts.map((part, i) => partBlock(song, section, part, sid, i))}
</section>`;
}

function uncharted(song) {
  return html`<section class="uncharted" aria-labelledby="uncharted-h">
  <h2 class="uncharted__title" id="uncharted-h">${t("unchartedTitle")}</h2>
  <p class="uncharted__body">${t("unchartedBody")}</p>
  ${band({ john: 0.25, paul: 0.25, george: 0.25, ringo: 0.25 }, "open")}
  <p class="uncharted__cta"><a class="btn btn--submit" href="${safeUrl(issueUrl({ song }))}" rel="noopener noreferrer">+ ${t("submitEvidence")}</a></p>
</section>`;
}

export function dossierMasthead(song, prefix) {
  const home = song.home;
  return html`<header class="masthead masthead--compact">
  <div class="masthead__inner">
    <div class="masthead__top">
      <p class="masthead__ref mono"><a href="${prefix}">← ${t("backToDiscography")}</a>${home ? html` · <a href="${prefix}albums/${home.album.id}/#album-${home.album.id}">${home.album.title}</a>` : ""}</p>
      ${langToggle()}
    </div>
  </div>
</header>`;
}

export function dossier(song, prefix) {
  const home = song.home;
  const charted = Boolean(song.data);
  const summary = song.summary;
  return html`<main id="main" class="dossier">
  ${song.isExample ? html`<p class="banner">${t("exampleBanner")}</p>` : ""}
  <header class="dossier__head">
    <p class="dossier__kicker mono">${home ? positionLabel(home.track) : "—"}${home ? html` · ${home.track.year}` : ""}</p>
    <h1 class="dossier__title">${song.title}</h1>
    ${summary
      ? html`<p class="dossier__status">${stamp(summary.status)}<span class="mono dossier__parts">${summary.parts} parts · ${MEMBERS.map((m) => `${m[0].toUpperCase()} ${percent(summary.mean[m])}`).join(" / ")}</span></p>
      <p class="dossier__note">${t("averageNote")}</p>`
      : ""}
  </header>
  ${recordingSheet(song, prefix)}
  ${charted && song.data.notes ? html`<p class="dossier__notes">${song.data.notes}</p>` : ""}
  ${charted ? minimap(song) : ""}
  ${charted ? song.data.sections.map((s, i) => sectionBlock(song, s, i)) : uncharted(song)}
</main>`;
}
