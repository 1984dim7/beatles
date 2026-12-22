// data/ を読み、テンプレートが使う形に組み直す。
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { loadVoicemap } from "./voicemap.mjs";

export const MEMBERS = ["john", "paul", "george", "ringo"];
export const MEMBER_NAME = { john: "John", paul: "Paul", george: "George", ringo: "Ringo" };
export const MEMBER_INITIAL = { john: "J", paul: "P", george: "G", ringo: "R" };
export const REPO = "https://github.com/1984dim7/beatles";
export const SITE = "https://dim7.jp/beatles/";
export const KOFI = "https://ko-fi.com/1984dim7";

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

export const ERAS = [
  { id: "era-1963", label: "1963–1964", years: [1963, 1964] },
  { id: "era-1965", label: "1965–1966", years: [1965, 1966] },
  { id: "era-1967", label: "1967–1968", years: [1967, 1968] },
  { id: "era-1969", label: "1969–1970", years: [1969, 1970] },
  { id: "era-pm", label: "Past Masters", sub: "1962–1970 singles & EP tracks", categories: ["singles-compilation"] },
  { id: "era-other", label: "Other", sub: "Anthology, BBC sessions & later singles", categories: ["other"] },
];

export function eraOf(album) {
  const byCategory = ERAS.find((e) => e.categories?.includes(album.category));
  if (byCategory) return byCategory.id;
  return ERAS.find((e) => e.years?.includes(album.year)).id;
}

export function loadCatalogue(root, { withExample = false } = {}) {
  const { albums } = readJson(join(root, "data/albums.json"));
  const index = readJson(join(root, "data/index.json"));
  const songs = new Map();
  for (const album of albums) {
    for (const track of album.tracks) {
      let s = songs.get(track.song_id);
      if (!s) {
        s = { id: track.song_id, title: track.title, appearances: [], home: null, data: null, summary: null };
        songs.set(track.song_id, s);
      }
      s.appearances.push({ album, track });
      if (track.canonical !== false) s.home = { album, track };
    }
  }
  for (const id of index.songs) {
    const s = songs.get(id);
    if (!s) throw new Error(`data/songs/${id}.json is not in data/albums.json (run npm run check)`);
    s.data = readJson(join(root, "data/songs", `${id}.json`));
    s.summary = summarize(s.data);
  }
  const maps = loadVoicemap(root);
  for (const s of songs.values()) s.map = maps.get(s.id) ?? null;
  let example = null;
  if (withExample && existsSync(join(root, "examples/song.example.json"))) {
    const data = readJson(join(root, "examples/song.example.json"));
    example = { id: data.id, title: data.title, appearances: [], home: null, data, summary: summarize(data), isExample: true };
  }
  const stats = {
    releases: albums.filter((a) => a.category !== "other").length,
    tracks: albums.reduce((n, a) => n + a.tracks.length, 0),
    songs: [...songs.values()].filter((s) => !s.home.track.is_instrumental).length,
    charted: [...songs.values()].filter((s) => s.data).length,
    measured: maps.size,
    disputedParts: [...songs.values()].reduce((n, s) => n + (s.summary?.disputedParts ?? 0), 0),
  };
  return { albums, songs, stats, example };
}

// 曲全体の要約: 状態と、区間長で加重した全パートの平均確率
export function summarize(song) {
  const acc = Object.fromEntries(MEMBERS.map((m) => [m, 0]));
  let total = 0;
  const statuses = [];
  let disputedParts = 0;
  let evidenceCount = 0;
  // Weight by section length when every section is timed; otherwise count sections equally.
  const timed = song.sections.every((s) => s.start != null && s.end != null);
  for (const section of song.sections) {
    const len = timed ? Math.max(section.end - section.start, 0.001) : 1;
    for (const part of section.parts) {
      statuses.push(part.status);
      if (part.status === "disputed") disputedParts++;
      evidenceCount += part.evidence?.length ?? 0;
      for (const m of MEMBERS) acc[m] += part.probabilities[m] * len;
      total += len;
    }
  }
  const mean = Object.fromEntries(MEMBERS.map((m) => [m, total ? acc[m] / total : 0.25]));
  let status = "open";
  if (statuses.includes("disputed")) status = "disputed";
  else if (statuses.every((s) => s === "consensus")) status = "consensus";
  else if (statuses.some((s) => s === "leaning" || s === "consensus")) status = "leaning";
  return { status, mean, parts: statuses.length, disputedParts, evidenceCount, timed, focus: focusPart(song) };
}

// The part a reader should look at first: the first disputed part, else the least settled
// one (lowest top probability among parts that are not consensus), else the least settled of all.
const RANK = { disputed: 0, open: 1, leaning: 2, consensus: 3 };
export function focusPart(song) {
  let best = null;
  song.sections.forEach((section, i) => {
    for (const part of section.parts) {
      const top = Math.max(...MEMBERS.map((m) => part.probabilities[m]));
      const key = [RANK[part.status] ?? 9, top];
      if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && key[1] < best.key[1])) {
        best = { key, section, part, anchor: `sec-${section.id ?? i + 1}` };
      }
    }
  });
  return best && { section: best.section, part: best.part, anchor: best.anchor };
}

// Members ranked by probability, highest first.
export const ranked = (p) => [...MEMBERS].sort((a, b) => p[b] - p[a]);

export const sentenceCase = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export const evidenceLabel = (n) => `${n} ${n === 1 ? "piece" : "pieces"} of evidence`;

export function adjacentAlbums(albums, albumId) {
  const idx = albums.findIndex((a) => a.id === albumId);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? albums[idx - 1] : null,
    next: idx < albums.length - 1 ? albums[idx + 1] : null,
  };
}

export function adjacentTracks(album, songId) {
  if (!album) return { prev: null, next: null };
  const vocal = album.tracks.filter((t) => !t.is_instrumental);
  const idx = vocal.findIndex((t) => t.song_id === songId);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? vocal[idx - 1] : null,
    next: idx < vocal.length - 1 ? vocal[idx + 1] : null,
  };
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthYear = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
export const longDate = (iso) => `${Number(iso.slice(8, 10))} ${MONTHS_LONG[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
export const catalogueShort = (album) => album.catalog_number?.split("/")[0].trim() ?? "";
// Year or span shown for a release: the "other" group has no single release date.
export const albumYear = (album) => album.year ?? album.era_label ?? "";
export const pad2 = (n) => String(n).padStart(2, "0");

export function clock(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${pad2(s)}`;
}

export function percent(p) {
  if (p > 0 && p < 0.005) return "<1%";
  return `${Math.round(p * 100)}%`;
}

export const membersLabel = (list) => {
  const names = list.map((m) => MEMBER_NAME[m]);
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names.at(-1)}` : names[0];
};

// "John (with Paul)", "John & Paul", "Paul (with John, George & Ringo)"
export function creditLabel(credit) {
  if (!credit) return null;
  return credit.with ? `${membersLabel(credit.lead)} (with ${membersLabel(credit.with)})` : membersLabel(credit.lead);
}

// "2:18–2:45", "≈ 2:18–2:45", or null when the section has no times.
export function sectionTime(section) {
  if (section.start == null || section.end == null) return null;
  const range = `${clock(section.start)}–${clock(section.end)}`;
  return section.time_basis === "approximate" ? `≈ ${range}` : range;
}

export function positionLabel(track) {
  if (track.group) return `${track.group} · ${pad2(track.track_number)}`;
  if (track.side) return `Side ${track.side} · ${pad2(track.track_number)}`;
  return `CD · ${pad2(track.track_number)}`;
}

// GitHub Issue フォームの事前入力 URL（フィールド id は .github/ISSUE_TEMPLATE/evidence.yml と対応）
export function issueUrl({ song, section, part }) {
  const params = new URLSearchParams({ template: "evidence.yml" });
  const where = [song.title, section?.name, part?.role].filter(Boolean).join(" / ");
  params.set("title", `[evidence] ${where}`);
  params.set("song", `${song.title} (${song.id})`);
  if (section) {
    params.set("section", section.id ? `${section.name} (#sec-${section.id})` : section.name);
    if (section.start != null) params.set("time", `${clock(section.start)}–${clock(section.end)}${section.time_basis === "approximate" ? " (approx.)" : ""}`);
    if (section.source_mix) params.set("mix", section.source_mix);
  }
  if (part) params.set("part", part.role);
  return `${REPO}/issues/new?${params.toString()}`;
}
