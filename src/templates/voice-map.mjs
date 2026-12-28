// One coordinate system for static excerpts and the scrollable full score.
// Times run left to right. Pitches in the source are tenths of a MIDI note.
import { html } from "../lib/html.mjs";
import { MEMBERS, MEMBER_NAME, MEMBER_INITIAL, clock, percent, sectionTime } from "../lib/data.mjs";
import { runsAtLeast, resample } from "../lib/voicemap.mjs";

export const name = (m) => MEMBER_NAME[m] ?? (m === "unison" ? "Unison" : "Unknown");
export const initial = (m) => MEMBER_INITIAL[m] ?? "?";
export const key = (m) => html`<span class="key ${m}">${name(m)}</span>`;
export const note = (n) => ["C","C♯","D","E♭","E","F","F♯","G","A♭","A","B♭","B"][n % 12] + (Math.floor(n / 12) - 1);
const pct = (v) => Number((v * 100).toFixed(3)) + "%";
const end = (l, step) => l.t + l.p.length * step;
const voices = (line) => line.m ?? [line.s];
const list = (lines) => [...MEMBERS, "unknown"].filter(m => lines.some(l => voices(l).includes(m)));

// The index strip is a piano roll: one level bar per held stretch. Neighbouring
// notes of one singer merge when the gap is under 1.2% of the width and the
// pitch stays close, so a song's shape still reads at index size.
function strands(mini) {
  const open = [];
  for (const [singer, a, b, pitch, checked] of [...mini].sort((x,y) => x[1]-y[1])) {
    const cls = singer + (checked === 0 && singer !== "unknown" ? " unlocked" : "");
    const near = open.find(s => s.cls === cls && a - s.end >= -3 && a - s.end < 12 && Math.abs(s.sum/s.size-pitch) <= 12);
    const size = Math.max(1,b-a);
    if (near) { near.end = Math.max(b,near.end); near.sum += pitch*size; near.size += size; }
    else open.push({ cls, start:a, end:b, sum:pitch*size, size });
  }
  return open.filter(s => s.end-s.start >= 6).map(({cls,start,end,sum,size}) =>
    ({ cls, d:`M${start} ${Math.round(100-sum/size)}H${end}` }));
}

// Mini heights increase upwards.
export function strip(song) {
  const mini = song.stats?.mini;
  if (!mini?.length) return density(song.map, true);
  const groups = new Map();
  for (const s of strands(mini)) groups.set(s.cls, (groups.get(s.cls) ?? "") + s.d);
  return html`<svg class="strip" viewBox="0 -6 1000 112" preserveAspectRatio="none" role="img" aria-label="Pitch map, ${[...new Set(mini.map(l=>name(l[0])))].join(", ")}">${[...groups].map(([m,d]) => html`<path class="${m}" d="${d}"/>`)}</svg>`;
}

function density(map, short = false) {
  if (!map) return "";
  const v = short ? resample(map.voices, 86) : map.voices;
  return html`<svg class="density strip" viewBox="0 0 ${v.length} 3" preserveAspectRatio="none" role="img" aria-label="Number of simultaneous pitches">${[1,2,3].map(k => html`<path d="${runsAtLeast(v,k).map(([a,n]) => `M${a} ${3.5-k}h${n}`).join("")}"/>`)}</svg>`;
}

function countMap(song) {
  const m = song.map;
  if (!m) return "";
  return html`<figure class="count-map"><figcaption class="line"><h2 id="vmap-h">Voices together</h2></figcaption>
    <div class="count-graph"><span>3+<br>2<br>1</span>${density(m)}</div>
    <div class="line small"><span>0:00</span>${[.25,.5,.75,1].map(f => html`<span>${clock(f*m.duration)}</span>`)}</div>
    <p class="small">Two or more pitches sound together for ${percent(m.share[2]+m.share[3])} of the singing. Voices on the same note count as one.</p></figure>`;
}

// Round corners between samples after filtering out small fluctuations. Retain
// actual endpoints and rests, including the short attacks before a long note.
function curve(l, step, x, y) {
  const points = [];
  const last = l.p.length - 1;
  for (let i = 0; i <= last; i++) {
    const v = l.p[i];
    const p = i && i < last ? (l.p[i-1] + 2*v + l.p[i+1])/4 : v;
    const a = points.at(-1);
    if (a && i < last && Math.abs(a[1]-p) < 2 && Math.abs(l.p[i+1]-p) < 3) continue;
    points.push([x(l.t + i * step), p]);
  }
  points.push([x(end(l,step)), l.p[last]]);
  const pts = points.map(([a,b]) => [a,y(b)]);
  let d = "M" + pts[0];
  for (let i=1; i<pts.length-1; i++) {
    const [a,b] = pts[i], [c,e] = pts[i+1];
    d += `Q${a} ${b} ${Math.round((a+c)/2)} ${Math.round((b+e)/2)}`;
  }
  return d + "L" + pts.at(-1);
}

function chart(song, from, to, full) {
  const { step, lines } = song.score;
  const shown = lines.filter(l => end(l,step) > from && l.t < to);
  if (!shown.length) return "";
  const span = to-from;
  const at = t => (t-from)/span;
  const x = t => Math.round((t-from)*100);
  const p = shown.flatMap(l => l.p);
  const low = Math.floor(Math.min(...p)/10) - 2;
  const high = Math.ceil(Math.max(...p)/10) + 2;
  const y = v => Math.round(1000 * (high-v/10)/(high-low));
  const guides = [];
  for (let n=low+1;n<high;n++) {
    if ([0,7].includes(n%12)) guides.push({ note: note(n), pos: pct(y(n*10)/1000) });
  }
  const strokes = new Map(), labels = [], ends = new Map();
  for (const l of shown) {
    const d = curve(l,step,x,y);
    voices(l).forEach((m,i) => {
      const offset = l.m ? (i ? "down" : "up") : "";
      const group = [m, offset, !l.c && m !== "unknown" ? "unlocked" : ""].join(" ").trim();
      strokes.set(group, (strokes.get(group) ?? "") + d);
      const gap = l.t - (ends.get(m) ?? -Infinity);
      ends.set(m, Math.max(ends.get(m) ?? 0,end(l,step)));
      if (at(l.t) > .98 || (full ? gap < 1.2 : labels.some(a => a.m === m))) return;
      const pos = Math.max(0, at(l.t)), pitch = y(l.p[Math.max(0, Math.floor((from-l.t)/step))] ?? l.p[0])/1000;
      const below = offset === "down" || (!offset && (m === "unknown" || pitch > .58 || pitch < .10));
      const taken = labels.some(a => Math.abs(a.pos-pos) < (full ? .006 : .07) && Math.abs(a.pitch-pitch) < .12 && (!full || a.below === below));
      // In an excerpt, don't print an initial on top of another voice's stroke.
      const struck = !full && shown.some(o => o !== l && !voices(o).includes(m) && o.t <= l.t && end(o,step) > l.t-span*.03
        && Math.abs(y(o.p[Math.min(o.p.length-1,Math.floor((l.t-o.t)/step))])/1000-pitch) < .08);
      if (taken || struck) return;
      labels.push({m,pos,pitch,below});
    });
  }
  // Never colour alone: a singer whose every entry was crowded still gets one.
  if (!full) for (const m of list(shown)) {
    if (labels.some(a => a.m === m)) continue;
    const l = shown.filter(l => voices(l).includes(m)).sort((a,b) => b.p.length-a.p.length)[0];
    const mid = Math.floor(l.p.length/2), t = l.t + mid*step;
    labels.push({ m, pos:Math.min(.98,Math.max(.03,at(t))), pitch:y(l.p[mid])/1000, below:true, under:true });
  }
  const ticks = (every, cls) => {
    const times = [];
    for (let t=Math.ceil(from/every)*every;t<to;t+=every) times.push(t);
    return html`<g class="${cls}">${times.map((t,i) => html`<text x="${pct(at(t))}" y="100%" dy="-6" class="${i%2 ? "odd" : ""}">${clock(t)}</text>`)}</g>`;
  };
  const timed = full ? song.data?.sections.filter(s => sectionTime(s) && s.start < to) ?? [] : [];
  return html`<div class="bed">
    <svg class="axis" aria-hidden="true">${guides.map(g => html`<text x="6" y="${g.pos}" dy="5">${g.note}</text>`)}</svg>
    <div class="window" ${full ? html`data-window` : ""}>
    <div class="rail">
    <svg class="traces" role="img" aria-label="${song.title}, ${clock(from)} to ${clock(to)}. Pitch by time. ${list(shown).map(name).join(", ")}.">
      ${guides.map(g => html`<line x2="100%" y1="${g.pos}" y2="${g.pos}"/>`)}
      <svg width="100%" height="100%" viewBox="0 0 ${x(to)} 1000" preserveAspectRatio="none">${[...strokes].map(([cls,d]) => html`<path class="${cls}" d="${d}"/>`)}</svg>
      <g class="initials">${labels.map(({m,pos,pitch,below,under}) => under ? html`<text x="${pct(pos)}" y="${pct(pitch)}" dy="24" text-anchor="middle" class="${m}">${initial(m)}</text>` : html`<text x="${pct(pos)}" y="${pct(pitch)}" dx="${pos < .018 ? 2 : -6}" text-anchor="${pos < .018 ? "start" : "end"}" dy="${pos < .018 ? (below ? 22 : -11) : 5}" class="${m}">${initial(m)}</text>`)}</g>
      ${full ? html`<line class="head" data-head y2="100%"/>` : ""}
    </svg>
    ${timed.length ? html`<svg class="sections" aria-hidden="true">${timed.map(s=>html`<text x="${pct(at(s.start))}" y="18" data-end="${pct(at(s.end))}">${s.time_basis==="approximate"?"≈ ":""}${s.name}</text>`)}</svg>` : ""}
    <svg class="times" aria-hidden="true">${full ? [ticks(span>240 ? 60 : 30,"far"), ticks(2,"near")] : ticks(Math.max(1,Math.ceil(span/6)),"")}</svg>
    </div></div>${full && song.playback ? html`<div class="player" hidden><button type="button" data-close>Close video</button><div></div></div>` : ""}</div>`;
}

export function excerpt(song, from, to, {keys = true, link = ""} = {}) {
  if (!song?.score || from == null || !(to > from)) return "";
  const plot = chart(song,from,to,false);
  if (!plot) return "";
  const shown = song.score.lines.filter(l => end(l,song.score.step)>from && l.t<to);
  return html`<div class="excerpt">${plot}${keys || link ? html`<div class="excerpt-foot">${keys ? html`<div class="keys">${list(shown).map(key)}</div>` : ""}${link}</div>` : ""}</div>`;
}

export function songMap(song, prefix) {
  const {score, playback} = song;
  if (!score?.lines.length) return countMap(song);
  const members = list(score.lines);
  // One singer has no parts to tell apart, so the whole song fits one screen.
  // A stray unnamed note or two doesn't count as a second voice.
  const length = l => l.p.length;
  const unnamed = score.lines.filter(l => l.s === "unknown").reduce((n,l) => n+length(l), 0);
  const single = members.filter(m => m !== "unknown").length === 1 && unnamed < score.lines.reduce((n,l) => n+length(l), 0)*.05;
  const coverage = score.partial ? html`Mapped: ${score.partial.map(([a,b],i)=>html`${i?", ":""}<a href="#vmap-h" data-seek="${a}">${clock(a)}–${clock(b)}</a>`)}` : html`<a href="${prefix}method/#reading">${score.checked < .005 ? "Not checked by ear yet" : percent(score.checked)+" checked by ear"}</a>`;
  return html`<figure class="score" id="vmap-h" data-score="${prefix}${song.scoreUrl}" data-duration="${score.duration}" ${single ? html`data-single` : ""} ${playback ? html`data-video="${playback.youtube}" data-offset="${playback.offset ?? 0}"` : ""}>
    <div class="toolbar">
      <div class="keys">${members.map(m=>html`<button type="button" data-voice="${m}" aria-pressed="true">${key(m)}</button>`)}</div>
      <div class="zoom enhance"><button data-zoom="all" aria-pressed="false">Whole song</button><button data-zoom="detail" aria-pressed="true">20 s</button></div>
    </div>
    ${chart(song,0,score.duration,true)}
    <div class="transport enhance">
      ${playback ? html`<button type="button" class="play" data-play aria-label="Play on YouTube">Play</button>` : ""}
      <div class="read"><b data-clock>0:00</b><span data-moment></span></div>
    </div>
    <figcaption class="small coverage">${coverage} · ${score.recording}${score.lines.some(l => !l.c && l.s!=="unknown") ? " · Thin lines are unconfirmed." : ""}</figcaption>
  </figure>`;
}
