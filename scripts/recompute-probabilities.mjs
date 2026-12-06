// Recompute every part's probabilities from its evidence: npm run recompute
//   --check  Only report parts whose stored probabilities differ (exit 1 if any)
//
// Parts without evidence are reset to 25% each. Status is left to the editor;
// scripts/check.mjs makes sure it fits the numbers.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MEMBERS, combine } from "../src/lib/combine.mjs";
import { formatJson } from "../src/lib/json-format.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const CHECK = process.argv.includes("--check");
const files = [
  ...readdirSync(join(root, "data/songs")).filter((f) => f.endsWith(".json")).map((f) => join(root, "data/songs", f)),
  join(root, "examples/song.example.json"),
];

let changed = 0;
for (const file of files) {
  const song = JSON.parse(readFileSync(file, "utf8"));
  let dirty = false;
  for (const section of song.sections) {
    for (const part of section.parts) {
      const next = combine(part.evidence);
      if (MEMBERS.some((m) => Math.abs((part.probabilities?.[m] ?? -1) - next[m]) > 1e-9)) {
        changed++;
        dirty = true;
        if (CHECK) console.log(`${file.slice(root.length)} / ${section.name} / ${part.role}: ${JSON.stringify(part.probabilities)} → ${JSON.stringify(next)}`);
        part.probabilities = next;
      }
    }
  }
  if (dirty && !CHECK) writeFileSync(file, formatJson(song));
}
console.log(CHECK ? `${changed} part(s) out of date` : `recomputed: ${changed} part(s) updated`);
if (CHECK && changed) process.exit(1);
