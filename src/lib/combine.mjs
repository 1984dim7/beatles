// Turn a part's evidence into probabilities. METHODOLOGY.md ("Combining") explains the model;
// scripts/recompute-probabilities.mjs writes the result and scripts/check.mjs verifies it.
//
// Each piece of evidence is read as "right with probability `weight`, uninformative otherwise":
//   P(evidence | singer = m) = weight * q(m) + (1 - weight) / 4
// where q spreads the claim over the members it names (q = scores for model output,
// q = 1/k for each of k members in `supports`, q = 1/4 when it names nobody).
// Starting from 1/4 each, the likelihoods are multiplied and normalised.

export const MEMBERS = ["john", "paul", "george", "ringo"];

// Default weight by source tier. A part's evidence may still set its own weight.
export const TIER_WEIGHT = {
  primary: 0.8, // participants' own accounts, session documentation, multitrack or stem inspection
  reference: 0.7, // established printed references (Lewisohn, MacDonald, Everett, Winn, Pollack…)
  secondary: 0.5, // reference websites, published sheet music, journalism
  community: 0.3, // forums, newsgroups, fan transcriptions, close listening
};

export const MAX_WEIGHT = 0.95;

export function weightOf(ev) {
  const w = ev.weight ?? (ev.tier ? TIER_WEIGHT[ev.tier] : 0.5);
  return Math.min(Math.max(w, 0), MAX_WEIGHT);
}

function claim(ev) {
  if (ev.scores) {
    const total = MEMBERS.reduce((n, m) => n + ev.scores[m], 0) || 1;
    return Object.fromEntries(MEMBERS.map((m) => [m, ev.scores[m] / total]));
  }
  const named = ev.supports == null ? [] : Array.isArray(ev.supports) ? ev.supports : [ev.supports];
  if (!named.length) return Object.fromEntries(MEMBERS.map((m) => [m, 0.25]));
  return Object.fromEntries(MEMBERS.map((m) => [m, named.includes(m) ? 1 / named.length : 0]));
}

export function combine(evidence = []) {
  const post = Object.fromEntries(MEMBERS.map((m) => [m, 0.25]));
  for (const ev of evidence) {
    const w = weightOf(ev);
    const q = claim(ev);
    for (const m of MEMBERS) post[m] *= w * q[m] + (1 - w) / 4;
  }
  const total = MEMBERS.reduce((n, m) => n + post[m], 0);
  return round3(Object.fromEntries(MEMBERS.map((m) => [m, post[m] / total])));
}

// Round to 3 decimals so the four values still add up to exactly 1 (largest remainder).
export function round3(p) {
  const scaled = MEMBERS.map((m) => ({ m, v: p[m] * 1000 }));
  const out = Object.fromEntries(scaled.map(({ m, v }) => [m, Math.floor(v)]));
  let left = 1000 - MEMBERS.reduce((n, m) => n + out[m], 0);
  for (const { m } of [...scaled].sort((a, b) => (b.v % 1) - (a.v % 1))) {
    if (left-- <= 0) break;
    out[m] += 1;
  }
  return Object.fromEntries(MEMBERS.map((m) => [m, out[m] / 1000]));
}

export const CONSENSUS_MIN = 0.85;
