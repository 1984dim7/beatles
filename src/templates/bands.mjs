// 4色の確率帯（SVG）とステータス印。
// 幅は SVG の属性（%）で指定するため、インライン style も 'unsafe-inline' も要らない。
// viewBox を使わないので文字が横に引き伸ばされない。
import { html } from "../lib/html.mjs";
import { t, both } from "../lib/i18n.mjs";
import { MEMBERS, MEMBER_NAME, MEMBER_INITIAL, percent } from "../lib/data.mjs";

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
    defs: html`<defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)"><rect class="hatch__bg" width="7" height="7"/><line class="hatch__line" x1="0" y1="0" x2="0" y2="7" stroke-width="2"/></pattern></defs>`,
    fill: html`<rect x="0" y="0" width="100%" height="${height}" fill="url(#${id})"/>`,
  };
}

// 楽曲詳細の帯（高さ 28px、セグメント内にイニシャルと % を刻印）
export function band(probabilities, status) {
  if (status === "open") {
    const h = hatch(28);
    return html`<figure class="band band--open">
  <svg class="band__svg" width="100%" height="28" role="img" aria-label="${both("unverifiedPrior")}">${h.defs}${h.fill}<rect class="band__plate" x="12%" y="6" width="76%" height="16"/><text class="band__plate-text" x="50%" y="18" text-anchor="middle">UNVERIFIED PRIOR (25% × 4)</text></svg>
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

// ホバーなしで読める4人分の数値
function values(p) {
  return html`<dl class="band__values mono">
    ${MEMBERS.map(
      (m) => html`<div class="band__value band__value--${m}"><dt><span class="chip chip--${m}" aria-hidden="true">${MEMBER_INITIAL[m]}</span>${MEMBER_NAME[m]}</dt><dd>${percent(p[m])}</dd></div>`,
    )}
  </dl>`;
}

// トラックリスト用の細い帯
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
  return html`<span class="stamp stamp--${status} mono">${t(`status_${status}`)}</span>`;
}
