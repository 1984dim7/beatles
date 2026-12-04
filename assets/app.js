const MEMBERS = ["john", "paul", "george", "ringo"];
const NAMES = { john: "John", paul: "Paul", george: "George", ringo: "Ringo" };
const STATUS = { open: "未検証", leaning: "傾きあり", consensus: "ほぼ確定", disputed: "対立" };

const root = document.getElementById("songs");

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else node.setAttribute(k, v);
  }
  for (const child of children) node.append(child);
  return node;
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function renderPart(part) {
  const bar = el("div", { class: "bar", role: "img" });
  const label = MEMBERS.map((m) => `${NAMES[m]} ${Math.round(part.probabilities[m] * 100)}%`).join("、");
  bar.setAttribute("aria-label", label);
  bar.title = label;
  for (const m of MEMBERS) {
    const w = part.probabilities[m] * 100;
    if (w > 0) bar.append(el("span", { class: m, style: `width:${w}%` }));
  }

  const row = el("div", { class: "part" },
    el("span", { class: "role" }, part.role),
    bar,
    el("span", { class: `status ${part.status}` }, STATUS[part.status] ?? part.status),
  );

  if (part.evidence?.length) {
    const list = el("ul", { class: "evidence" });
    for (const ev of part.evidence) {
      const who = ev.supports ? `→ ${NAMES[ev.supports]}` : "";
      list.append(el("li", {}, `[${ev.kind}] ${ev.summary} ${who}`));
    }
    row.append(list);
  }
  return row;
}

function renderSong(song) {
  const article = el("article", { class: "song", id: song.id },
    el("h2", {}, song.title),
    el("p", { class: "meta" }, `${song.album} · ${song.year}`),
  );
  for (const section of song.sections) {
    article.append(el("p", { class: "section-name" },
      `${section.name}　${fmtTime(section.start)}–${fmtTime(section.end)}`));
    for (const part of section.parts) article.append(renderPart(part));
  }
  return article;
}

async function main() {
  try {
    const index = await fetch("data/index.json").then((r) => r.json());
    root.replaceChildren();
    if (!index.songs.length) {
      root.append(el("p", { class: "empty" },
        el("strong", {}, "まだ曲がない。"),
        " 最初の曲のデータを準備中。根拠を持っていたら Issue で先に出してほしい。"));
      return;
    }
    const songs = await Promise.all(
      index.songs.map((id) => fetch(`data/songs/${id}.json`).then((r) => r.json())),
    );
    for (const song of songs) root.append(renderSong(song));
  } catch (err) {
    root.replaceChildren(el("p", { class: "empty" }, "データを読み込めなかった。"));
    console.error(err);
  }
}

main();
