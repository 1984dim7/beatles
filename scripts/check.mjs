// リポジトリ全体の検査。npm ci のあとで: npm run check
// Repository-wide guardrails. Run after `npm ci`: npm run check
//
// 1. 全ファイル走査: 音声・動画・MIDI・無断画像の拡張子、マジックバイト（拡張子の偽装）、200 KB 上限
// 2. JSON Schema: data/albums.json, data/index.json, data/songs/*.json, examples/*.json
// 3. 歌詞の転載防止: 文字数の上限と、詩行のような改行構造
// 4. ディスコグラフィの整合性: albums.json ⇄ index.json ⇄ data/songs/
// 5. 声の地図: data/voicemap.json と albums.json の対応、長さ、歌のない区間の一致
// 5. 確率: 合計 1、open のときは 4人とも 0.25、open 以外は evidence が必要
// 6. クライアントコード: 危険な DOM API とインライン style の禁止
import { readFileSync, readdirSync, existsSync, openSync, readSync, closeSync, statSync } from "node:fs";
import { join, relative, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { MEMBERS, combine, CONSENSUS_MIN } from "../src/lib/combine.mjs";
import Ajv from "ajv";
import addFormats from "ajv-formats";

const root = fileURLToPath(new URL("..", import.meta.url));
const self = fileURLToPath(import.meta.url);
const errors = [];
const fail = (msg) => errors.push(msg);
const rel = (p) => relative(root, p).split(sep).join("/");

// ─── 1. 全ファイル走査 ───────────────────────────────────────────
const SKIP_DIRS = new Set([".git", "node_modules", "dist", ".cache"]);
const MAX_BYTES = 200 * 1024;
const MEDIA_EXT = new Set([
  ".wav", ".mp3", ".m4a", ".aac", ".flac", ".aif", ".aiff", ".aifc", ".ogg", ".oga", ".opus",
  ".wma", ".alac", ".caf", ".amr", ".mid", ".midi",
  ".mp4", ".m4v", ".mov", ".webm", ".mkv", ".avi",
]);
const RASTER_EXT = new Set([
  ".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".heic", ".heif", ".bmp", ".tif", ".tiff", ".psd", ".pdf",
]);
// 意図して置くラスター画像はここに相対パスで足す（ジャケットや書籍スキャンは不可）
const RASTER_ALLOWLIST = new Set([]);

function sniff(buf) {
  const ascii = (start, s) => buf.length >= start + s.length && buf.toString("latin1", start, start + s.length) === s;
  if (ascii(0, "RIFF")) {
    const form = buf.toString("latin1", 8, 12);
    return form === "WAVE" ? "RIFF/WAVE 音声" : form === "WEBP" ? "WebP 画像" : form === "AVI " ? "AVI 動画" : "RIFF コンテナ";
  }
  if (ascii(0, "ID3")) return "MP3 (ID3)";
  if (ascii(0, "fLaC")) return "FLAC 音声";
  if (ascii(0, "OggS")) return "Ogg 音声";
  if (ascii(0, "FORM") && (ascii(8, "AIFF") || ascii(8, "AIFC"))) return "AIFF 音声";
  if (ascii(0, "MThd")) return "MIDI";
  if (ascii(0, "caff")) return "CAF 音声";
  if (ascii(4, "ftyp")) return "MP4/M4A/MOV/HEIC コンテナ";
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0x1a45dfa3) return "Matroska/WebM";
  if (buf.length >= 8 && buf.readUInt32BE(0) === 0x89504e47) return "PNG 画像";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "JPEG 画像";
  if (ascii(0, "GIF8")) return "GIF 画像";
  if (ascii(0, "%PDF")) return "PDF";
  if (ascii(0, "BM") && buf.length >= 14 && buf.readUInt32LE(2) > 14) return "BMP 画像";
  // MP3 フレーム同期 (11 bit)。UTF-16 の BOM (FF FE / FF FF) は除く
  if (buf.length >= 2 && buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0 && buf[1] !== 0xfe && buf[1] !== 0xff) return "MPEG 音声フレーム";
  return null;
}

function head(path, n = 16) {
  const fd = openSync(path, "r");
  try {
    const buf = Buffer.alloc(n);
    const read = readSync(fd, buf, 0, n, 0);
    return buf.subarray(0, read);
  } finally {
    closeSync(fd);
  }
}

const allFiles = [];
(function walk(dir) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) {
      if (!SKIP_DIRS.has(ent.name)) walk(p);
    } else if (ent.isFile() || ent.isSymbolicLink()) {
      allFiles.push(p);
    }
  }
})(root);

for (const p of allFiles) {
  const r = rel(p);
  const ext = extname(p).toLowerCase();
  let st;
  try {
    st = statSync(p);
  } catch {
    fail(`${r}: 読めないファイル（壊れたシンボリックリンク？）`);
    continue;
  }
  if (MEDIA_EXT.has(ext)) {
    fail(`${r}: 音声・動画・MIDI ファイルは置けません（著作権）`);
    continue;
  }
  const allowedRaster = RASTER_ALLOWLIST.has(r);
  if (RASTER_EXT.has(ext) && !allowedRaster) {
    fail(`${r}: ラスター画像/PDF は置けません。ジャケットは外部 ID から表示します（許可が要るなら check.mjs の RASTER_ALLOWLIST へ）`);
    continue;
  }
  if (st.size > MAX_BYTES) fail(`${r}: ${Math.round(st.size / 1024)} KB（上限 200 KB）`);
  if (!allowedRaster && st.size > 0) {
    const kind = sniff(head(p));
    if (kind) fail(`${r}: 中身が ${kind} です（拡張子 "${ext || "なし"}" の偽装）`);
  }
  if (ext === ".svg") {
    const text = readFileSync(p, "utf8");
    if (/<script|data:image|<foreignObject|\son[a-z]+\s*=/i.test(text)) fail(`${r}: SVG にスクリプト・埋め込み画像・イベント属性は入れられません`);
  }
}

// ─── 2. JSON Schema ─────────────────────────────────────────────
const ajv = new Ajv({ allErrors: true, strict: false });
addFormats(ajv);
const loadJson = (p) => {
  try {
    return JSON.parse(readFileSync(p, "utf8"));
  } catch (e) {
    fail(`${rel(p)}: JSON として読めない (${e.message})`);
    return null;
  }
};
const schema = (name) => ajv.compile(loadJson(join(root, "schema", name)));
const validators = {
  album: schema("album.schema.json"),
  index: schema("index.schema.json"),
  song: schema("song.schema.json"),
  voicemap: schema("voicemap.schema.json"),
};
function validate(kind, path, data) {
  if (data == null) return false;
  if (validators[kind](data)) return true;
  for (const e of validators[kind].errors) fail(`${rel(path)}${e.instancePath || "/"}: ${e.message}${e.params?.additionalProperty ? ` (${e.params.additionalProperty})` : ""}`);
  return false;
}

// ─── 3. 歌詞の転載防止 ──────────────────────────────────────────
// 長さの上限は schema で見る。ここでは全文字列について改行構造と総量を見る。
const MAX_LINES = 2; // 3行以上（改行2つ以上）の文字列は詩行の貼り付けとみなす
function scanStrings(value, where) {
  if (typeof value === "string") {
    const lines = value.split(/\r\n|\r|\n|\u2028|\u2029/).length;
    if (lines > MAX_LINES) fail(`${where}: ${lines} 行の文字列（歌詞の転載を防ぐため 2 行まで）`);
    if (value.length > 1000) fail(`${where}: ${value.length} 文字（1 項目 1000 文字まで）`);
    if (/\/(Users|home)\/|[A-Z]:\\\\/.test(value)) fail(`${where}: ローカルのファイルパスが含まれている`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => scanStrings(v, `${where}[${i}]`));
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) scanStrings(v, `${where}.${k}`);
  }
}

// ─── 4. ディスコグラフィ ────────────────────────────────────────
const albumsPath = join(root, "data/albums.json");
const albumsDoc = loadJson(albumsPath);
const albumsOk = validate("album", albumsPath, albumsDoc);
scanStrings(albumsDoc, "data/albums.json");
const songHome = new Map(); // song_id -> { album, track }
const songAppearances = new Map(); // song_id -> album ids
let trackCount = 0;
if (albumsOk) {
  const albumIds = new Set();
  let prevDate = "";
  let otherSeen = false;
  for (const album of albumsDoc.albums) {
    const at = `albums.json / ${album.id}`;
    if (albumIds.has(album.id)) fail(`${at}: album id が重複`);
    albumIds.add(album.id);
    const isOther = album.category === "other";
    if (otherSeen) fail(`${at}: category "other" の後に盤がある（other は1件だけ、最後に置く）`);
    otherSeen ||= isOther;
    if (!isOther) {
      if (album.release_date < prevDate) fail(`${at}: release_date が時系列順でない`);
      prevDate = album.release_date;
      if (Number(album.release_date.slice(0, 4)) !== album.year) fail(`${at}: year と release_date の年が違う`);
    }
    if (isOther !== album.tracks.every((t) => t.group)) fail(`${at}: group は other の全曲にだけ付ける`);
    const seen = new Set();
    const counters = new Map();
    for (const t of album.tracks) {
      trackCount++;
      const key = `${t.disc}/${t.side ?? "-"}/${t.group ?? ""}`;
      const expect = (counters.get(key) ?? 0) + 1;
      if (t.track_number !== expect) fail(`${at}: disc ${t.disc} side ${t.side ?? "-"}${t.group ? ` group "${t.group}"` : ""} の曲番号が ${expect} のはずが ${t.track_number}`);
      counters.set(key, t.track_number);
      if (seen.has(t.song_id)) fail(`${at}: 同じ song_id "${t.song_id}" が2回`);
      seen.add(t.song_id);
      songAppearances.set(t.song_id, [...(songAppearances.get(t.song_id) ?? []), album.id]);
      if (t.canonical !== false) {
        if (songHome.has(t.song_id)) fail(`${at}: "${t.song_id}" の canonical な収録が ${songHome.get(t.song_id).album.id} にもある（片方に canonical: false を付けるか別 id に）`);
        else songHome.set(t.song_id, { album, track: t });
      }
    }
    const sides = new Set(album.tracks.map((t) => t.side));
    if (sides.has(null) && sides.size > 1) fail(`${at}: side が null の曲とそうでない曲が混在`);
  }
  for (const [id, list] of songAppearances) {
    if (!songHome.has(id)) fail(`albums.json: "${id}" に canonical な収録がない（${list.join(", ")}）`);
  }
}

// ─── 5. 曲データ ───────────────────────────────────────────────
const indexPath = join(root, "data/index.json");
const indexDoc = loadJson(indexPath);
validate("index", indexPath, indexDoc);
const listed = new Set(indexDoc?.songs ?? []);
const songsDir = join(root, "data/songs");
const songFiles = existsSync(songsDir) ? readdirSync(songsDir).filter((f) => f.endsWith(".json")) : [];
for (const f of readdirSync(songsDir)) {
  if (!f.endsWith(".json") && f !== ".gitkeep") fail(`data/songs/${f}: data/songs には .json だけを置く`);
}
for (const id of listed) {
  if (!songFiles.includes(`${id}.json`)) fail(`index.json に ${id} があるが data/songs/${id}.json が無い`);
}

const EPS = 1e-9;
function checkSong(path, song, { inCatalogue }) {
  const file = rel(path);
  scanStrings(song, file);
  if (inCatalogue) {
    const id = path.split(sep).pop().replace(/\.json$/, "");
    if (song.id !== id) fail(`${file}: id "${song.id}" がファイル名と一致しない`);
    if (!listed.has(id)) fail(`${file}: index.json に載っていない`);
    if (albumsOk) {
      const home = songHome.get(song.id);
      if (!home) fail(`${file}: "${song.id}" が data/albums.json のどのトラックにも無い`);
      else {
        if (home.track.is_instrumental) fail(`${file}: albums.json でインストゥルメンタル扱いの曲`);
        if (song.album_id && !songAppearances.get(song.id).includes(song.album_id)) fail(`${file}: album_id "${song.album_id}" にこの曲は収録されていない`);
      }
    }
  }
  const sectionIds = new Set();
  for (const [si, section] of (song.sections ?? []).entries()) {
    const sw = `${file} / ${section.name}`;
    if (section.start != null && section.end <= section.start) fail(`${sw}: end が start 以前`);
    if (song.duration_sec && section.end > song.duration_sec + 0.5) fail(`${sw}: end が duration_sec を超えている`);
    if (section.start_sample != null && section.end_sample != null && section.end_sample <= section.start_sample) fail(`${sw}: end_sample が start_sample 以前`);
    if (section.id) {
      if (sectionIds.has(section.id)) fail(`${sw}: section id "${section.id}" が重複`);
      sectionIds.add(section.id);
    } else if (inCatalogue) {
      fail(`${sw}: section.id が必要（直リンク #sec-<id> に使う）`);
    }
    const partIds = new Set();
    for (const [pi, part] of (section.parts ?? []).entries()) {
      const pw = `${sw} / ${part.role}`;
      if (part.id) {
        if (partIds.has(part.id)) fail(`${pw}: part id "${part.id}" が重複`);
        partIds.add(part.id);
      } else if (inCatalogue) {
        fail(`${pw}: part.id が必要（Issue の事前入力と根拠の突合に使う）`);
      }
      const p = part.probabilities ?? {};
      const values = ["john", "paul", "george", "ringo"].map((m) => p[m] ?? 0);
      const sum = values.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 1) > 0.01) fail(`${pw}: 確率の合計が ${sum.toFixed(3)}（1 にする）`);
      if (part.status === "open" && values.some((v) => Math.abs(v - 0.25) > EPS)) fail(`${pw}: status が open のときは 4人とも 0.25`);
      if (part.status !== "open" && !part.evidence?.length) fail(`${pw}: status が ${part.status} なのに evidence が空`);
      if (part.status === "open" && part.evidence?.length) fail(`${pw}: evidence があるのに status が open`);
      if (part.evidence?.length) {
        const expect = combine(part.evidence);
        if (MEMBERS.some((m) => Math.abs((p[m] ?? 0) - expect[m]) > 0.0015)) {
          fail(`${pw}: 確率が evidence から計算した値と違う（npm run recompute）: ${JSON.stringify(expect)}`);
        }
        // 複数人のユニゾンは、根拠が挙げる人数ぶんの上位の和で見る
        const singers = part.vocal_mode === "multi-singer-unison" ? Math.max(1, ...part.evidence.map((e) => (Array.isArray(e.supports) ? e.supports.length : 1))) : 1;
        const top = [...values].sort((a, b) => b - a).slice(0, singers).reduce((a, b) => a + b, 0);
        if (part.status === "consensus" && top < CONSENSUS_MIN - 1e-9) fail(`${pw}: consensus なのに上位${singers}人の確率が ${top.toFixed(3)}（${CONSENSUS_MIN} 以上が必要）`);
        if (part.status === "disputed" && part.evidence.length < 2) fail(`${pw}: disputed には対立する根拠が2件以上必要`);
      }
      if (part.status === "disputed" && !(part.question && part.accounts)) fail(`${pw}: disputed には question と accounts（対立する説）が必要`);
      if (part.accounts && part.status !== "disputed") fail(`${pw}: accounts は disputed のパートだけ`);
      const evidenceById = new Map((part.evidence ?? []).map((e) => [e.id, e]));
      for (const acc of part.accounts ?? []) {
        for (const id of acc.evidence) if (!evidenceById.has(id)) fail(`${pw}: 説 "${acc.label}" の根拠 "${id}" が evidence に無い`);
      }
      const cited = new Set((part.accounts ?? []).flatMap((a) => a.evidence));
      if (part.accounts) for (const e of part.evidence ?? []) {
        if (e.supports && !cited.has(e.id)) fail(`${pw}: 根拠 "${e.id}" がどの説にも入っていない`);
      }
      for (const ev of part.evidence ?? []) {
        if (ev.scores) {
          const s = Object.values(ev.scores).reduce((a, b) => a + b, 0);
          if (Math.abs(s - 1) > 0.02) fail(`${pw}: evidence "${ev.id ?? ev.summary.slice(0, 20)}" の scores の合計が ${s.toFixed(3)}`);
        }
        if (ev.kind !== "model" && (ev.scores || ev.model_meta)) fail(`${pw}: scores / model_meta は kind: model の根拠だけ`);
        if (ev.weight == null && !ev.tier) fail(`${pw}: evidence "${ev.id ?? ev.summary.slice(0, 20)}" に weight も tier も無い`);
      }
      void si; void pi;
    }
  }
}

for (const f of songFiles) {
  const p = join(songsDir, f);
  const song = loadJson(p);
  if (validate("song", p, song)) checkSong(p, song, { inCatalogue: true });
}
const examplesDir = join(root, "examples");
for (const f of existsSync(examplesDir) ? readdirSync(examplesDir).filter((x) => x.endsWith(".json")) : []) {
  const p = join(examplesDir, f);
  const song = loadJson(p);
  if (validate("song", p, song)) checkSong(p, song, { inCatalogue: false });
}

// ─── 5b. 声の地図（計測値。文字は 0-8 と - だけ、schema で見る） ───
const mapPath = join(root, "data/voicemap.json");
const mapDoc = existsSync(mapPath) ? loadJson(mapPath) : null;
if (mapDoc && validate("voicemap", mapPath, mapDoc)) {
  for (const [id, m] of Object.entries(mapDoc.songs)) {
    const at = `voicemap.json / ${id}`;
    const home = songHome.get(id);
    if (!home) fail(`${at}: data/albums.json に無い曲`);
    else if (home.track.is_instrumental) fail(`${at}: インストゥルメンタル扱いの曲`);
    if (m.voices.length !== m.pan.length) fail(`${at}: voices と pan の長さが違う`);
    if (Math.abs(m.voices.length * mapDoc.step_seconds - m.duration) > 2) fail(`${at}: 長さが duration と合わない`);
    if ([...m.voices].some((c, i) => (c === "0") !== (m.pan[i] === "-"))) fail(`${at}: 歌のない区間の印が voices と pan で食い違う`);
  }
}

// Additional data sets are optional. Validate files that are present and cross-
// check them against the catalogue, including questions without a written dossier.
for (const kind of ["scores", "questions", "findings", "playback"]) {
  const file = kind+".schema.json";
  if (existsSync(join(root,"schema",file))) validators[kind] = schema(file);
}
function readOptional(kind, file) {
  const path = join(root,"data",file);
  if (!existsSync(path)) return null;
  if (!validators[kind]) {
    fail(file+": missing "+kind+".schema.json");
    return null;
  }
  const doc = loadJson(path);
  if (!validate(kind,path,doc)) return null;
  if (kind !== "scores") scanStrings(doc,file);
  return doc;
}
function vocal(id, where) {
  const home = songHome.get(id);
  if (!home || home.track.is_instrumental) fail(where+": no vocal track "+id);
}
const scores = readOptional("scores","scores/index.json");
const scoreDir = join(root,"data/scores");
const files = existsSync(scoreDir) ? readdirSync(scoreDir).filter(f=>f.endsWith(".json") && f!=="index.json") : [];
for (const [id,entry] of Object.entries(scores ?? {})) {
  vocal(id,"scores/index.json");
  if (!files.includes(id+".json")) fail("Missing score for "+id);
  if (!Array.isArray(entry.mini) || entry.mini.some(([,a,b])=>a>=b)) fail(id+": invalid mini score interval");
  for (const range of Object.values(entry.range ?? {})) {
    if (range.low > range.high || range.high_at >= entry.duration) fail(id+": invalid vocal range");
  }
}
for (const file of files) {
  const doc = readOptional("scores","scores/"+file);
  if (!doc) continue;
  if (!doc.lines || file !== doc.id+".json") { fail(file+": incorrect score id"); continue; }
  vocal(doc.id,file);
  const summary = scores?.[doc.id];
  if (scores && !summary) fail(file+": missing from score index");
  for (const prop of ["duration","checked","draft","partial"]) {
    if (summary && JSON.stringify(summary[prop])!==JSON.stringify(doc[prop])) fail(file+": inconsistent "+prop);
  }
  if (doc.lines.some((l,i)=>l.t < doc.lines[i-1]?.t || l.t+l.p.length*doc.step > doc.duration+doc.step+.001)) fail(file+": score lines out of order or out of bounds");
  if (doc.partial?.some(([a,b])=>a>=b || b>doc.duration+.05)) fail(file+": invalid mapped interval");
}
const questions = readOptional("questions","questions.json");
if (questions) {
  if (questions.filter(q=>q.featured).length!==1) fail("questions.json: expected one featured question");
  const ids = new Set();
  for (const q of questions) {
    vocal(q.song,q.id);
    if (ids.has(q.id) || q.id!==[q.song,q.section,q.part].join("/")) fail(q.id+": duplicate or incorrect question id");
    ids.add(q.id);
    if (q.mark && [q.question,q.short].some(text=>text && !text.includes(q.mark))) fail(q.id+": mark is not part of the question");
    if (q.from>=q.to || q.to-q.from>12.001) fail(q.id+": invalid question interval");
    if (q.options.at(-1).id!=="cant-tell" || new Set(q.options.map(o=>o.id)).size!==q.options.length) fail(q.id+": check question options");
  }
}
const findingsDir = join(root,"data/findings");
for (const file of existsSync(findingsDir) ? readdirSync(findingsDir).filter(f=>f.endsWith(".json")) : []) {
  const doc = readOptional("findings","findings/"+file);
  if (!doc) continue;
  if (doc.slug+".json" !== file) fail(file+": slug must match filename");
  doc.songs.forEach(id=>vocal(id,file));
  for (const b of doc.body) {
    if (b.type==="score" && (!doc.songs.includes(b.song) || b.from>=b.to || b.to>scores?.[b.song]?.duration)) fail(file+": invalid excerpt for "+b.song);
    if (b.type==="table" && b.rows.some(r=>r.length!==b.head.length)) fail(file+": wrong number of cells");
  }
}
for (const [id,v] of Object.entries(readOptional("playback","playback.json") ?? {})) {
  vocal(id,"playback.json");
  if (Math.abs(v.delta)>=v.duration) fail(id+": invalid video offset");
}

const fonts = join(root,"assets/fonts");
const archivo = join(fonts,"archivo.woff2");
const licence = join(fonts,"OFL.txt");
if (!existsSync(archivo)) fail("Missing Archivo");
else {
  const header = head(archivo,48);
  if (header.length<48 || header.toString("ascii",0,4)!=="wOF2" || header.readUInt32BE(8)!==statSync(archivo).size || header.readUInt16BE(12)===0)
    fail("Invalid Archivo WOFF2 header");
}
if (!existsSync(licence) || !/Archivo[\s\S]+SIL OPEN FONT LICENSE Version 1\.1[\s\S]+DISCLAIMER/i.test(readFileSync(licence,"utf8")))
  fail("Missing Archivo OFL licence text");

// ─── 6. クライアントコード ──────────────────────────────────────
const CODE_DIRS = ["assets", "scripts", "src"];
const CODE_EXT = new Set([".js", ".mjs", ".html", ".css", ".svg"]);
const DANGEROUS = [
  [/\.innerHTML\b/, "innerHTML"],
  [/\.outerHTML\b/, "outerHTML"],
  [/\binsertAdjacentHTML\b/, "insertAdjacentHTML"],
  [/\bdocument\.write(ln)?\s*\(/, "document.write"],
  [/(^|[^.\w])eval\s*\(/, "eval("],
  [/\bnew\s+Function\s*\(/, "new Function("],
  [/\bsetTimeout\s*\(\s*["'`]/, "setTimeout(文字列)"],
  [/\bcreateContextualFragment\b/, "createContextualFragment"],
  [/\.style\.(?!setProperty\b)\w+\s*=|\.style\.cssText|setAttribute\(\s*["']style["']/, "インライン style の操作"],
  [/\sstyle\s*=\s*["'{]/, "style 属性"],
  [/<script(?![^>]*\bsrc=)[^>]*>/i, "インライン <script>"],
  [/\son(click|error|load|mouseover|focus|blur|submit|change|input|keydown|keyup)\s*=\s*["']/i, "インラインのイベント属性"],
  [/javascript:/i, "javascript: URL"],
];
for (const dir of CODE_DIRS) {
  const base = join(root, dir);
  if (!existsSync(base)) continue;
  for (const p of allFiles.filter((f) => f.startsWith(base + sep))) {
    if (p === self || !CODE_EXT.has(extname(p))) continue;
    const lines = readFileSync(p, "utf8").split("\n");
    lines.forEach((line, i) => {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) return; // コメント行
      for (const [re, name] of DANGEROUS) {
        if (re.test(line)) fail(`${rel(p)}:${i + 1}: ${name} は使わない（CSP と XSS 対策）`);
      }
    });
  }
}

// ─── 結果 ─────────────────────────────────────────────────────
if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join("\n"));
  console.error(`\n${errors.length} 件の問題`);
  process.exit(1);
}
const albumCount = albumsDoc?.albums?.length ?? 0;
console.log(`ok: ${allFiles.length} ファイル走査 / ${albumCount} リリース ${trackCount} トラック（${songHome.size} 曲） / 解析済み ${songFiles.length} 曲`);
