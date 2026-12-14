// Progressive enhancement only. Every page works without this script.
// No innerHTML or inline style mutations: the DOM is pre-rendered at build time.
const root = document.documentElement;
root.classList.add("js");

/* ── discography filter ─────────────────────────────────── */
const catalogue = document.querySelector("[data-catalogue]");
const filterGroup = document.querySelector("[data-filter-group]");
if (catalogue && filterGroup) {
  filterGroup.hidden = false;
  const buttons = [...filterGroup.querySelectorAll("[data-filter-value]")];
  const apply = (value) => {
    catalogue.dataset.filter = value;
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.filterValue === value));
  };
  // The filter lives in the URL (?filter=disputed) so a filtered view can be shared and survives Back.
  const fromUrl = new URLSearchParams(location.search).get("filter");
  if (buttons.some((b) => b.dataset.filterValue === fromUrl)) apply(fromUrl);
  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const value = btn.dataset.filterValue;
      apply(value);
      const url = new URL(location.href);
      if (value === "all") url.searchParams.delete("filter");
      else url.searchParams.set("filter", value);
      history.replaceState(history.state, "", url);
    });
  }
}

/* ── covers: Spotify (build-time URL) → Spotify oEmbed refetch → Cover Art Archive → typographic sleeve ── */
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
  img.remove();
}

async function nextLayer(img) {
  const { layer, spotify, mbid } = img.dataset;
  if (layer === "spotify" && spotify) {
    img.dataset.layer = "spotify-refetch";
    const fresh = await refetchSpotify(spotify);
    if (fresh && fresh !== img.src) {
      img.src = fresh;
      return;
    }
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
    else if (img.getAttribute("src")) nextLayer(img);
  }
}

/* ── copy section / part links ──────────────────────────── */
for (const btn of document.querySelectorAll("[data-copy-hash]")) {
  if (!navigator.clipboard) continue;
  btn.hidden = false;
  btn.addEventListener("click", async () => {
    const url = new URL(btn.dataset.copyHash, location.href).href;
    const label = btn.querySelector("[data-copy-label]");
    if (!label) return;
    try {
      await navigator.clipboard.writeText(url);
      btn.dataset.copied = "";
      label.dataset.original ??= label.textContent;
      label.textContent = "Copied";
      setTimeout(() => {
        delete btn.dataset.copied;
        if (label.dataset.original) label.textContent = label.dataset.original;
      }, 1600);
    } catch {}
  });
}

// Keep a deep-linked part visible in the structure index, including on narrow screens.
const structure = document.querySelector(".minimap__list");
if (structure) {
  const markSection = () => {
    const section = document.querySelector(".section:target, .section:has(.part:target)");
    for (const link of structure.querySelectorAll("a")) {
      if (section && link.hash === "#" + section.id) {
        link.setAttribute("aria-current", "location");
        structure.scrollLeft = link.offsetLeft - structure.offsetLeft;
      } else link.removeAttribute("aria-current");
    }
  };
  markSection();
  window.addEventListener("hashchange", markSection);
}
