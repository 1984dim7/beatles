// Voice maps: measured counts drawn as SVG. Sizes are SVG attributes, so the CSP needs no inline style.
// Colour never says who sings a note here: it is the credited lead on the career band, and the
// evidence-based estimate on the section markers of a song.
import { html } from "../lib/html.mjs";
import { MEMBERS, MEMBER_NAME, MEMBER_INITIAL, albumYear, clock, creditLabel, ranked } from "../lib/data.mjs";
import { resample, runsAtLeast } from "../lib/voicemap.mjs";

const pct = (x) => `${Math.round(x * 1000) / 10}%`;
const whole = (x) => `${Math.round(x * 100)}%`;
const num = (x) => String(Math.round(x * 100) / 100);
const ordinal = (n) => {
  const t = n % 100;
  return `${n}${t > 10 && t < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
};

function summary(map) {
  const lines = [`Sung for ${clock(map.sung)} of ${clock(map.duration)}.`];
  if (map.share[3] >= 0.1) {
    const rank = map.rank3 && map.rank3 <= 20 ? `, ${map.rank3 === 1 ? "the highest" : `the ${ordinal(map.rank3)} highest`} share measured here` : "";
    lines.push(`Three or more notes sound together for ${whole(map.share[3])} of that${rank}.`);
  } else if (map.share[2] + map.share[3] >= 0.1) lines.push(`Two notes or more sound together for ${whole(map.share[2] + map.share[3])} of that.`);
  else lines.push("Almost all of it is one note at a time.");
  if (map.place) lines.push(`The voice ${map.place}.`);
  return lines.join(" ");
}

const LANE = 32;

// Overlapping sections stack in lanes so every marker stays readable.
function lanes(sections, duration) {
  const ends = [];
  return sections
    .filter((s) => s.start != null && s.end != null && s.start < duration)
    .sort((a, b) => a.start - b.start)
    .map((s) => {
      let lane = ends.findIndex((e) => e <= s.start);
      if (lane < 0) lane = ends.length;
      ends[lane] = s.end;
      return { s, lane };
    });
}

function markers(song, map) {
  if (!song.data) return "";
  const placed = lanes(song.data.sections, map.duration);
  if (!placed.length) return "";
  const rows = Math.max(...placed.map((p) => p.lane)) + 1;
  return html`<span class="vmap__label">Cited</span>
    <svg class="vmap__marks" width="100%" height="${rows * LANE}">${placed.map(({ s, lane }) => {
      const x = s.start / map.duration;
      const w = Math.min(1, s.end / map.duration) - x;
      const y = lane * LANE;
      const members = MEMBERS.filter((m) => s.parts.some((p) => p.status !== "open" && ranked(p.probabilities)[0] === m));
      const disputed = s.parts.some((p) => p.status === "disputed");
      const label = `${s.name}: ${disputed ? "disputed" : members.map((m) => MEMBER_NAME[m]).join(", ") || "no evidence yet"}`;
      return html`<a href="#sec-${s.id}" aria-label="${label}"><title>${label}</title>
        <rect class="vmap__hit" x="${pct(x)}" y="${y}" width="${pct(w)}" height="${LANE - 2}"></rect>
        ${disputed
          ? html`<rect class="vmap__bar vmap__bar--disputed" x="${pct(x)}" y="${y + 16}" width="${pct(w)}" height="4"></rect>`
          : members.map((m, i) => html`<rect class="fill--${m}" x="${pct(x)}" y="${y + 16 + i * 4}" width="${pct(w)}" height="3"></rect>`)}
        <text x="${pct(x)}" y="${y + 12}">${disputed ? `‡ ${s.name}` : members.map((m) => MEMBER_INITIAL[m]).join(" ")}</text></a>`;
    })}</svg>`;
}

export function songMap(song) {
  const map = song.map;
  if (!map) return "";
  const n = map.voices.length;
  // Bars start at the first step; the last partial step of the recording has no bar.
  const scale = (n * map.step) / map.duration;
  const tier = (level) => runsAtLeast(map.voices, level).map(([a, len]) => `M${a} ${3.5 - level}h${len}`).join("");
  let pan = "";
  for (let i = 0; i < n; ) {
    let j = i;
    while (j < n && map.pan[j] === map.pan[i]) j++;
    if (map.pan[i] !== "-") pan += `M${i} ${Number(map.pan[i]) + 0.5}h${j - i}`;
    i = j;
  }
  const every = map.duration > 270 ? 60 : 30;
  const ticks = [];
  for (let t = 0; t < map.duration - every * 0.35; t += every) ticks.push(t);
  return html`<section class="vmap surface-card" aria-labelledby="vmap-h" data-vmap data-voices="${map.voices}" data-pan="${map.pan}" data-step="${map.step}" data-duration="${map.duration}">
  <header class="vmap__head">
    <h2 class="vmap__title" id="vmap-h">Voice map</h2>
    <p class="vmap__summary">${summary(map)}</p>
  </header>
  <div class="vmap__plot" data-vmap-plot>
    ${markers(song, map)}
    <span class="vmap__label vmap__label--notes" aria-hidden="true"><span>3+</span><span>2</span><span>1</span></span>
    <svg class="vmap__notes" width="100%" height="96" role="img" aria-label="Notes sung at once, over time"><svg width="${pct(scale)}" height="100%" viewBox="0 0 ${n} 3" preserveAspectRatio="none">
      ${[1, 2, 3].map((k) => html`<path class="vmap__tier vmap__tier--${k}" d="${tier(k)}"></path>`)}
    </svg></svg>
    <span class="vmap__label vmap__label--pan" aria-hidden="true"><span>Left</span><span>Right</span></span>
    <svg class="vmap__pan" width="100%" height="45" role="img" aria-label="Stereo position of the voice, left at the top, over time"><line class="vmap__centre" x1="0" x2="100%" y1="50%" y2="50%"></line><svg width="${pct(scale)}" height="100%" viewBox="0 0 ${n} 9" preserveAspectRatio="none"><path class="vmap__trace" d="${pan}"></path></svg></svg>
    <span class="vmap__label"></span>
    <svg class="vmap__axis" width="100%" height="18" aria-hidden="true">${ticks.map((t, i) => html`<text ${i % 2 ? html`class="vmap__odd"` : ""} x="${pct(t / map.duration)}" y="13">${clock(t)}</text>`)}</svg>
    <span class="vmap__cursor" data-vmap-cursor hidden></span>
  </div>
  <p class="vmap__read mono" data-vmap-read hidden>Point at the map to read a moment.</p>
  <p class="vmap__note">Counted every half second on a vocal separated by machine from the CD recording. Two people on the same note count as one, and a leaked instrument can add one. The map shows how many notes there are, not who sings them.</p>
</section>`;
}

// Thin strip for a track list row.
export function mapStrip(map) {
  if (!map) return "";
  const size = 120;
  const v = resample(map.voices, size);
  return html`<svg class="strip" viewBox="0 0 ${size} 3" preserveAspectRatio="none" aria-hidden="true">${[1, 2, 3].map(
    (k) => html`<path class="vmap__tier vmap__tier--${k}" d="${runsAtLeast(v, k).map(([a, len]) => `M${a} ${3.5 - k}h${len}`).join("")}"></path>`,
  )}</svg>`;
}

const ROWS = 120;
const GAP = 1.6;

export function careerBand(cat, prefix) {
  const { albums, songs } = cat;
  const groups = [];
  for (const album of albums) {
    const list = album.tracks.map((t) => songs.get(t.song_id)).filter((s) => s.map && s.home.album.id === album.id);
    if (list.length) groups.push({ album, list });
  }
  const total = groups.reduce((n, g) => n + g.list.length, 0);
  if (!total) return "";
  const width = total + GAP * (groups.length - 1);
  let x = 0;
  let first = true;
  let lastYear = null;
  const labels = [];
  const columns = groups.map(({ album, list }) => {
    const singles = album.category === "singles-compilation";
    const text = singles ? "Singles" : String(albumYear(album));
    if (text !== lastYear) labels.push({ x: x / width, text });
    lastYear = text;
    const out = list.map((song) => {
      const v = resample(song.map.voices, ROWS);
      const lead = song.home.track.credited_lead?.lead ?? [];
      const tone = lead.length === 1 ? lead[0] : "shared";
      const cx = num(x + 0.5);
      const d = (level) => runsAtLeast(v, level).filter(([a]) => v[a]).map(([a, len]) => `M${cx} ${a}v${len}`).join("");
      const col = html`<a href="${prefix}songs/${song.id}/" tabindex="${first ? 0 : -1}" aria-label="${song.title}" data-x="${num(x)}" data-title="${song.title}" data-from="${album.title} · ${song.home.track.year}" data-lead="${creditLabel(song.home.track.credited_lead) ?? "not credited"}" data-tone="${tone}" data-notes="${[1, 2, 3].map((k) => Math.round(song.map.share[k] * 100)).join(",")}"><rect x="${num(x)}" width="1" height="${ROWS}"></rect><g class="tone--${tone}">${[1, 2, 3].map((k) => html`<path d="${d(k)}"></path>`)}</g></a>`;
      first = false;
      x += 1;
      return col;
    });
    x += GAP;
    return out;
  });

  return html`<figure class="career" data-career>
  <figcaption class="career__cap">
    <p class="career__lead">Each column is a song, read from the first second at the top to the last at the bottom. Dark gaps have no singing.</p>
    <ul class="career__key">
      ${MEMBERS.map((m) => html`<li><span class="career__swatch tone--${m}" aria-hidden="true"></span>${MEMBER_NAME[m]}</li>`)}
      <li><span class="career__swatch tone--shared" aria-hidden="true"></span>Shared lead</li>
      <li class="career__steps"><span class="career__swatch career__swatch--1" aria-hidden="true"></span><span class="career__swatch career__swatch--2" aria-hidden="true"></span><span class="career__swatch career__swatch--3" aria-hidden="true"></span>1, 2, 3+ notes at once</li>
    </ul>
  </figcaption>
  <svg class="career__band" viewBox="0 0 ${num(width)} ${ROWS}" preserveAspectRatio="none" role="group" aria-label="${total} songs in release order. Use the arrow keys to move between songs." data-career-band>${columns}<rect class="career__cursor" width="1" height="${ROWS}" data-career-cursor visibility="hidden"></rect></svg>
  <svg class="career__years" width="100%" height="20" aria-hidden="true">${labels.map((l) => html`<text class="career__long" x="${pct(l.x)}" y="14">${l.text}</text><text class="career__short" x="${pct(l.x)}" y="14">${l.text.replace(/^19/, "’")}</text>`)}</svg>
  <p class="career__read" data-career-read aria-live="polite">
    <a class="career__song" href="#discography" data-career-link>${total} songs measured</a>
    <span class="career__from" data-career-from>${cat.stats.charted} with cited evidence · ${cat.stats.disputedParts} disputed parts</span>
    <span class="career__notes" data-career-notes>Colour is the credited lead, not a measurement.</span>
  </p>
</figure>`;
}
