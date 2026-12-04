// Four-member probability bands (SVG) and clean status pill badges.
// Segment widths use SVG % attributes so no inline styles or 'unsafe-inline' CSP are needed.
import { html } from "../lib/html.mjs";
import { MEMBERS, MEMBER_NAME, MEMBER_INITIAL, percent } from "../lib/data.mjs";

const STATUS_LABEL = {
  open: "Unverified",
  leaning: "Leaning",
  consensus: "Consensus",
  disputed: "Disputed",
};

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
    id,
    defs: html`<defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)"><rect class="hatch__bg" width="7" height="7"/><line class="hatch__line" x1="0" y1="0" x2="0" y2="7" stroke-width="1.5"/></pattern></defs>`,
    fill: html`<rect x="0" y="0" width="100%" height="${height}" fill="url(#${id})"/>`,
  };
}

// Song detail probability band (28px tall, initials & percentages on segments >= 13%)
export function band(probabilities, status) {
  if (status === "open") {
    const h = hatch(28);
    return html`<figure class="band band--open">
  <svg class="band__svg" width="100%" height="28" role="img" aria-label="Unverified prior (25% × 4)">${h.defs}${h.fill}<rect class="band__plate" x="14%" y="5" width="72%" height="18" rx="3"/><text class="band__plate-text" x="50%" y="18" text-anchor="middle">Unverified prior (25% × 4)</text></svg>
  ${values(probabilities)}
</figure>`;
  }
  return html`<figure class="band">
  <svg class="band__svg" width="100%" height="28" role="img" aria-label="${ariaFor(probabilities)}">
    ${segments(probabilities).map(
      (s) => html`<rect class="seg seg--${s.m}" x="${fmt(s.x)}" y="0" width="${fmt(s.w)}" height="28"/>`,
    )}
    ${segments(probabilities)
      .filter((s) => s.w >= 13)
      .map(
        (s) => html`<text class="seg-label seg-label--${s.m}" x="${fmt(s.x + s.w / 2)}" y="18.5" text-anchor="middle">${MEMBER_INITIAL[s.m]} ${percent(probabilities[s.m])}</text>`,
      )}
    ${segments(probabilities)
      .slice(1)
      .map((s) => html`<line class="seg-rule" x1="${fmt(s.x)}" x2="${fmt(s.x)}" y1="0" y2="28"/>`)}
  </svg>
  ${values(probabilities)}
</figure>`;
}

// Four-member numeric readout directly below the band (readable without hover)
function values(p) {
  return html`<dl class="band__values">
    ${MEMBERS.map(
      (m) =>
        html`<div class="band__value band__value--${m}"><dt><span class="chip chip--${m}" aria-hidden="true">${MEMBER_INITIAL[m]}</span>${MEMBER_NAME[m]}</dt><dd class="mono">${percent(p[m])}</dd></div>`,
    )}
  </dl>`;
}

// Compact bar for album track rows and home charted cards
export function microBar(probabilities, status) {
  if (status === "open") {
    const h = hatch(8);
    return html`<svg class="micro" width="100%" height="8" aria-hidden="true">${h.defs}${h.fill}</svg>`;
  }
  return html`<svg class="micro" width="100%" height="8" aria-hidden="true">${segments(probabilities).map(
    (s) => html`<rect class="seg seg--${s.m}" x="${fmt(s.x)}" y="0" width="${fmt(s.w)}" height="8"/>`,
  )}</svg>`;
}

export function stamp(status) {
  return html`<span class="stamp stamp--${status}">${STATUS_LABEL[status] ?? status}</span>`;
}
