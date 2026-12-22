// Read data/voicemap.json and turn each song's strings into runs and a few plain figures.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export function loadVoicemap(root) {
  const path = join(root, "data/voicemap.json");
  if (!existsSync(path)) return new Map();
  const doc = JSON.parse(readFileSync(path, "utf8"));
  const maps = new Map();
  for (const [id, m] of Object.entries(doc.songs)) maps.set(id, { ...m, step: doc.step_seconds, ...figures(m, doc.step_seconds) });

  // Rank only songs with enough singing for the share to mean something.
  const ranked = [...maps.values()].filter((m) => m.sung >= 20).sort((a, b) => b.share[3] - a.share[3]);
  ranked.forEach((m, i) => { m.rank3 = i + 1; });
  return maps;
}

function figures(m, step) {
  const counts = [0, 0, 0, 0];
  for (const c of m.voices) counts[c]++;
  const steps = counts[1] + counts[2] + counts[3];
  const pans = [...m.pan].filter((c) => c !== "-").map(Number).sort((a, b) => a - b);
  const at = (q) => pans[Math.min(pans.length - 1, Math.floor(q * pans.length))];
  return {
    sung: steps * step,
    share: counts.map((n, i) => (i && steps ? n / steps : 0)),
    place: pans.length ? place(at(0.1), at(0.5), at(0.9)) : null,
  };
}

function place(lo, mid, hi) {
  if (hi - lo >= 4) return "moves between left and right";
  if (mid <= 1) return "sits hard left";
  if (mid <= 3) return "leans left";
  if (mid === 4) return "sits in the centre";
  if (mid <= 6) return "leans right";
  return "sits hard right";
}

// [start, length] for every stretch where at least `level` notes sound.
export function runsAtLeast(voices, level) {
  const out = [];
  let start = -1;
  for (let i = 0; i <= voices.length; i++) {
    const on = i < voices.length && Number(voices[i]) >= level;
    if (on && start < 0) start = i;
    if (!on && start >= 0) { out.push([start, i - start]); start = -1; }
  }
  return out;
}

// The same song squeezed to a fixed number of steps: a step is sung when half of it is, and takes
// the average count of its sung part.
export function resample(voices, size) {
  let out = "";
  for (let k = 0; k < size; k++) {
    const a = Math.floor((k * voices.length) / size);
    const b = Math.max(a + 1, Math.floor(((k + 1) * voices.length) / size));
    const cell = [...voices.slice(a, b)].map(Number);
    const sung = cell.filter(Boolean);
    out += sung.length * 2 >= cell.length ? Math.round(sung.reduce((x, y) => x + y, 0) / sung.length) : 0;
  }
  return out;
}
