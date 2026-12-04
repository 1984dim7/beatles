// Progressive enhancement only. Every page works without this file.
// No innerHTML: the DOM is pre-rendered at build time; this script toggles attributes and text.
const root = document.documentElement;
root.classList.add("js");

/* ── language ─────────────────────────────────────────────── */
const LANG_KEY = "bva-lang";
function setLang(lang) {
  root.dataset.lang = lang;
  root.lang = lang;
  try { localStorage.setItem(LANG_KEY, lang); } catch {}
}
(function initLang() {
  let stored = null;
  try { stored = localStorage.getItem(LANG_KEY); } catch {}
  const preferred = stored ?? ((navigator.language || "ja").toLowerCase().startsWith("ja") ? "ja" : "en");
  if (preferred !== root.dataset.lang) setLang(preferred);
  for (const btn of document.querySelectorAll("[data-lang-toggle]")) {
    btn.hidden = false;
    btn.addEventListener("click", () => setLang(root.dataset.lang === "ja" ? "en" : "ja"));
  }
})();

/* ── gatefold (album → track list) ────────────────────────── */
const toggles = new Map([...document.querySelectorAll("[data-album-toggle]")].map((a) => [a.dataset.albumToggle, a]));
const panels = new Map([...document.querySelectorAll("[data-gatefold]")].map((p) => [p.dataset.gatefold, p]));

function setOpen(id, open, { scroll = false, updateHash = true } = {}) {
  for (const [other, panel] of panels) {
    const isTarget = other === id && open;
    panel.hidden = !isTarget;
    toggles.get(other)?.setAttribute("aria-expanded", String(isTarget));
  }
  if (updateHash) history.replaceState(null, "", open ? `#album-${id}` : location.pathname + location.search);
  if (open && scroll) {
    const card = document.getElementById(`album-${id}`);
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    card?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
  }
}

for (const [id, link] of toggles) {
  link.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return; // new tab etc.
    if (!panels.has(id)) return;
    e.preventDefault();
    const willOpen = link.getAttribute("aria-expanded") !== "true";
    setOpen(id, willOpen);
    if (willOpen) panels.get(id).querySelector(".gatefold__title a")?.focus({ preventScroll: true });
  });
}
for (const btn of document.querySelectorAll("[data-gatefold-close]")) {
  btn.hidden = false;
  btn.addEventListener("click", () => {
    const id = btn.dataset.gatefoldClose;
    setOpen(id, false);
    toggles.get(id)?.focus();
  });
}
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  for (const [id, panel] of panels) {
    if (!panel.hidden) {
      setOpen(id, false);
      toggles.get(id)?.focus();
    }
  }
});
function openFromHash() {
  const m = /^#album-([a-z0-9-]+)$/.exec(location.hash);
  if (m && panels.has(m[1])) setOpen(m[1], true, { scroll: true, updateHash: false });
}
openFromHash();
addEventListener("hashchange", openFromHash);

/* ── filter ──────────────────────────────────────────────── */
const catalogue = document.querySelector("[data-catalogue]");
const filterGroup = document.querySelector("[data-filter-group]");
if (catalogue && filterGroup) {
  filterGroup.hidden = false;
  const buttons = filterGroup.querySelectorAll("[data-filter-value]");
  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      catalogue.dataset.filter = btn.dataset.filterValue;
      for (const b of buttons) b.setAttribute("aria-pressed", String(b === btn));
    });
  }
}

/* ── covers: Spotify (build-time URL) → Spotify oEmbed again → Cover Art Archive → typographic sleeve ── */
const COVER_HOSTS = [/^i\.scdn\.co$/, /^[a-z0-9-]+\.spotifycdn\.com$/, /^coverartarchive\.org$/, /^([a-z0-9-]+\.)*archive\.org$/];
function allowedImage(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && COVER_HOSTS.some((re) => re.test(u.hostname)) ? u.href : null;
  } catch {
    return null;
  }
}
const caaUrl = (mbid) => `https://coverartarchive.org/release-group/${encodeURIComponent(mbid)}/front-500`;

async function refetchSpotify(id) {
  if (!/^[A-Za-z0-9]{22}$/.test(id)) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const target = `https://open.spotify.com/album/${id}`;
    const res = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(target)}`, { signal: ctrl.signal, credentials: "omit" });
    if (!res.ok) return null;
    const json = await res.json();
    return allowedImage(json.thumbnail_url);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function giveUp(img) {
  img.dataset.layer = "none";
  img.closest("[data-sleeve]")?.classList.add("is-fallback");
  img.remove(); // the typographic sleeve underneath is the final layer
}

async function nextLayer(img) {
  const { layer, spotify, mbid } = img.dataset;
  if (layer === "spotify" && spotify) {
    img.dataset.layer = "spotify-refetch";
    const fresh = await refetchSpotify(spotify);
    if (fresh && fresh !== img.src) { img.src = fresh; return; }
  }
  if ((layer === "spotify" || layer === "spotify-refetch") && mbid) {
    img.dataset.layer = "caa";
    img.src = caaUrl(mbid);
    return;
  }
  giveUp(img);
}

for (const img of document.querySelectorAll(".sleeve__img")) {
  const sleeve = img.closest("[data-sleeve]");
  const loaded = () => sleeve?.classList.add("is-loaded");
  img.addEventListener("load", () => (img.naturalWidth > 0 ? loaded() : nextLayer(img)));
  img.addEventListener("error", () => nextLayer(img));
  if (img.complete) {
    if (img.naturalWidth > 0) loaded();
    else if (img.getAttribute("src")) nextLayer(img); // failed before this script ran
  }
}

/* ── copy section / part links ───────────────────────────── */
for (const btn of document.querySelectorAll("[data-copy-hash]")) {
  if (!navigator.clipboard) continue;
  btn.hidden = false;
  btn.addEventListener("click", async () => {
    const url = new URL(btn.dataset.copyHash, location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      btn.dataset.copied = "";
      for (const label of btn.querySelectorAll("[data-copy-label] .l-ja, [data-copy-label] .l-en")) {
        label.dataset.original ??= label.textContent;
        label.textContent = label.lang === "ja" ? "コピーしました" : "Copied";
      }
      setTimeout(() => {
        for (const label of btn.querySelectorAll("[data-copy-label] [data-original]")) label.textContent = label.dataset.original;
      }, 1600);
    } catch {}
  });
}
