// Four-member probability bands (SVG) and achromatic status stamps.
// Segment widths use SVG % attributes so no inline styles or 'unsafe-inline' CSP are needed.
// Every <pattern>/<linearGradient> gets a page-unique id from a counter: one page holds many bands.
import { html } from "../lib/html.mjs";
import { MEMBERS, MEMBER_NAME, MEMBER_INITIAL, percent } from "../lib/data.mjs";

const STATUS_LABEL = {
  open: "Unverified",
  leaning: "Leaning",
  consensus: "Consensus",
  disputed: "Disputed",
};

// "J + P", or "J or P" when an account leaves it between two singers.
export function accountChips(account) {
  if (!account.members) return html`<span class="chip chip--blank" aria-hidden="true">+</span>`;
  return html`<span class="chips" aria-hidden="true">${account.members.map((m, i) => html`${i && account.mode === "either" ? html`<span class="chips__or">or</span>` : ""}<span class="chip chip--${m}">${MEMBER_INITIAL[m]}</span>`)}</span>`;
}

const fmt = (n) => `${Number(n.toFixed(3))}%`;

function segments(p) {
  let x = 0;
  return MEMBERS.map((m) => {
    const w = p[m] * 100;
    const seg = { m, x, w };
    x += w;
    return seg;
  }).filter((s) => s.w > 0);
}

const ariaFor = (p) => MEMBERS.map((m) => `${MEMBER_NAME[m]} ${percent(p[m])}`).join(", ");

let hatchSeq = 0;
function hatch(height) {
  const id = `hatch-${++hatchSeq}`;
  return {
    defs: html`<pattern id="${id}" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)"><rect class="hatch__bg" width="7" height="7"/><line class="hatch__line" x1="0" y1="0" x2="0" y2="7" stroke-width="1.5"/></pattern>`,
    fill: html`<rect x="0" y="0" width="100%" height="${height}" fill="url(#${id})"/>`,
  };
}

// Top-lit sheen: a light catch along the top edge, a faint lip of shade along the bottom.
let sheenSeq = 0;
function sheen(height) {
  const id = `sheen-${++sheenSeq}`;
  return {
    defs: html`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.16"/><stop offset="0.45" stop-color="#FFFFFF" stop-opacity="0.03"/><stop offset="1" stop-color="#000000" stop-opacity="0.10"/></linearGradient>`,
    fill: html`<rect class="band__sheen" x="0" y="0" width="100%" height="${height}" fill="url(#${id})" pointer-events="none"/>`,
  };
}

// Quarter ticks: 50% solid, 25% and 75% dashed.
const ticks = () =>
  html`<line class="band__tick band__tick--quarter" x1="25%" x2="25%" y1="0" y2="5"/><line class="band__tick" x1="50%" x2="50%" y1="0" y2="5"/><line class="band__tick band__tick--quarter" x1="75%" x2="75%" y1="0" y2="5"/>`;

const H = 28;

// Song detail probability band (28px tall, initials & percentages on segments >= 13%)
export function band(probabilities, status) {
  const gloss = sheen(H);
  if (status === "open") {
    const h = hatch(H);
    return html`<figure class="band band--open">
  <div class="band__track">
    <svg class="band__svg" width="100%" height="${H}" role="img" aria-label="Unverified prior (25% × 4)"><defs>${h.defs}${gloss.defs}</defs><rect class="band__well" x="0" y="0" width="100%" height="${H}" rx="3"/>${h.fill}${ticks()}<rect class="band__plate" x="14%" y="5" width="72%" height="18" rx="3"/><text class="band__plate-text" x="50%" y="18" text-anchor="middle">Unverified prior (25% × 4)</text>${gloss.fill}</svg>
  </div>
  ${values(probabilities)}
</figure>`;
  }
  const segs = segments(probabilities);
  return html`<figure class="band">
  <div class="band__track">
    <svg class="band__svg" width="100%" height="${H}" role="img" aria-label="${ariaFor(probabilities)}">
      <defs>${gloss.defs}</defs>
      <rect class="band__well" x="0" y="0" width="100%" height="${H}" rx="3"/>
      ${segs.map((s) => html`<rect class="seg seg--${s.m}" x="${fmt(s.x)}" y="0" width="${fmt(s.w)}" height="${H}"/>`)}
      ${gloss.fill}
      ${ticks()}
      ${segs.slice(1).map((s) => html`<line class="seg-rule" x1="${fmt(s.x)}" x2="${fmt(s.x)}" y1="0" y2="${H}"/>`)}
      ${segs
        .filter((s) => s.w >= 13)
        .map(
          (s) => html`<text class="seg-label seg-label--${s.m}" x="${fmt(s.x + s.w / 2)}" y="18.5" text-anchor="middle">${MEMBER_INITIAL[s.m]} ${percent(probabilities[s.m])}</text>`,
        )}
    </svg>
  </div>
  ${values(probabilities)}
</figure>`;
}

// Four-member numeric readout directly below the band (readable without hover).
// The grid always keeps four slots; a member at 0% is dimmed rather than removed.
function values(p) {
  return html`<dl class="band__values">
    ${MEMBERS.map(
      (m) =>
        html`<div class="band__value band__value--${m}" ${p[m] === 0 ? html`data-zero` : ""}><dt><span class="chip chip--${m}" aria-hidden="true">${MEMBER_INITIAL[m]}</span>${MEMBER_NAME[m]}</dt><dd class="mono">${percent(p[m])}</dd></div>`,
    )}
  </dl>`;
}

const MH = 10;

// Compact bar for album track rows and home charted cards
export function microBar(probabilities, status) {
  const gloss = sheen(MH);
  if (status === "open") {
    const h = hatch(MH);
    return html`<svg class="micro" width="100%" height="${MH}" role="img" aria-label="${ariaFor(probabilities)}"><defs>${h.defs}${gloss.defs}</defs><rect class="band__well" x="0" y="0" width="100%" height="${MH}" rx="2"/>${h.fill}${gloss.fill}</svg>`;
  }
  const segs = segments(probabilities);
  return html`<svg class="micro" width="100%" height="${MH}" role="img" aria-label="${ariaFor(probabilities)}"><defs>${gloss.defs}</defs><rect class="band__well" x="0" y="0" width="100%" height="${MH}" rx="2"/>${segs.map(
    (s) => html`<rect class="seg seg--${s.m}" x="${fmt(s.x)}" y="0" width="${fmt(s.w)}" height="${MH}"/>`,
  )}${segs.slice(1).map((s) => html`<line class="seg-rule seg-rule--micro" x1="${fmt(s.x)}" x2="${fmt(s.x)}" y1="0" y2="${MH}"/>`)}${gloss.fill}</svg>`;
}

export function stamp(status) {
  return html`<span class="stamp stamp--${status}">${STATUS_LABEL[status] ?? status}</span>`;
}
