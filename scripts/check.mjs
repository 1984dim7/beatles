// data/ の整合性チェック。依存なし: node scripts/check.mjs
// JSON Schema では書けない条件（確率の合計、index.json とファイルの対応）を見る。
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const songsDir = join(root, "data/songs");
const errors = [];

const index = JSON.parse(readFileSync(join(root, "data/index.json"), "utf8"));
const listed = new Set(index.songs);
const files = existsSync(songsDir)
  ? readdirSync(songsDir).filter((f) => f.endsWith(".json"))
  : [];

for (const id of listed) {
  if (!files.includes(`${id}.json`)) errors.push(`index.json に ${id} があるが data/songs/${id}.json が無い`);
}

for (const file of files) {
  const id = file.replace(/\.json$/, "");
  if (!listed.has(id)) errors.push(`data/songs/${file} が index.json に載っていない`);
  const song = JSON.parse(readFileSync(join(songsDir, file), "utf8"));
  if (song.id !== id) errors.push(`${file}: id "${song.id}" がファイル名と一致しない`);
  for (const section of song.sections ?? []) {
    if (section.end <= section.start) errors.push(`${file} / ${section.name}: end が start 以前`);
    for (const part of section.parts ?? []) {
      const p = part.probabilities ?? {};
      const sum = (p.john ?? 0) + (p.paul ?? 0) + (p.george ?? 0) + (p.ringo ?? 0);
      if (Math.abs(sum - 1) > 0.01) {
        errors.push(`${file} / ${section.name} / ${part.role}: 確率の合計が ${sum.toFixed(3)}（1 にする）`);
      }
      if (part.status !== "open" && !(part.evidence?.length)) {
        errors.push(`${file} / ${section.name} / ${part.role}: status が ${part.status} なのに evidence が空`);
      }
    }
  }
}

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join("\n"));
  process.exit(1);
}
console.log(`ok: ${files.length} 曲`);
