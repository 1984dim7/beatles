// Progressive enhancement only. Every page works without this script.
// No innerHTML: the DOM is pre-rendered at build time. Motion is driven through CSS custom
// properties (style.setProperty), never by writing style declarations.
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

/* ── spine shelf: drag to centre, spring to the nearest release ── */
const shelf = document.querySelector("[data-spines]");
if (shelf) {
  const viewport = shelf.querySelector("[data-spines-viewport]");
  const items = [...shelf.querySelectorAll(".lp")];
  const N = items.length;
  const $ = (sel) => shelf.querySelector(sel);
  const scrubs = [...shelf.querySelectorAll("[data-spines-go]")];
  const panels = [...document.querySelectorAll("[data-spines-panel]")];
  const tracks = document.getElementById("shelf-tracks");
  const active = $("[data-spines-active]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  for (const el of document.querySelectorAll("[data-js-only]")) el.hidden = false;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const tints = items.map((el) => getComputedStyle(el).getPropertyValue("--era").split(",").map(Number));
  const set = (el, name, value) => el.style.setProperty(name, value);

  let pos = 0, target = 0, velocity = 0, centred = -1;

  function sync(i) {
    if (i === centred) return;
    centred = i;
    const el = items[i];
    const { title, year, meta, foot } = el.dataset;
    $("[data-spines-title]").textContent = title;
    $("[data-spines-year]").textContent = `(${year})`;
    $("[data-spines-meta]").textContent = meta;
    $("[data-spines-index]").textContent = `${String(i + 1).padStart(2, "0")} / ${N}`;
    $("[data-spines-prev]").textContent = i > 0 ? items[i - 1].dataset.title : "";
    $("[data-spines-next]").textContent = i < N - 1 ? items[i + 1].dataset.title : "";
    $("[data-spines-now]").textContent = title;
    $("[data-spines-foot]").textContent = foot;
    $("[data-spines-open]").setAttribute("href", el.querySelector(".lp__link").getAttribute("href"));
    items.forEach((it, k) => {
      const link = it.querySelector(".lp__link");
      if (k === i) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    scrubs.forEach((b, k) => b.setAttribute("aria-current", String(k === i)));
    panels.forEach((p, k) => (p.hidden = k !== i));
  }

  function render() {
    const cs = getComputedStyle(shelf);
    const SPINE = Number(cs.getPropertyValue("--spine-w")) || 50;
    const COVER = Number(cs.getPropertyValue("--cover-w")) || 312;
    const GAP = SPINE < 50 ? 6 : 8;
    const stageW = viewport.clientWidth;
    const widths = [], xs = [], opens = [];
    let cursor = 0;
    for (let i = 0; i < N; i++) {
      const open = clamp(1 - Math.abs(i - pos), 0, 1);
      opens[i] = open;
      widths[i] = SPINE + (COVER - SPINE) * smooth(open);
      xs[i] = cursor;
      cursor += widths[i] + GAP;
    }
    // Hold the continuous position at the centre of the stage.
    const p = clamp(pos, 0, N - 1);
    const i0 = Math.floor(p), i1 = Math.min(N - 1, i0 + 1), frac = p - i0;
    const c0 = xs[i0] + widths[i0] / 2, c1 = xs[i1] + widths[i1] / 2;
    let focus = c0 + (c1 - c0) * frac;
    if (pos < 0) focus += pos * (SPINE + GAP);
    if (pos > N - 1) focus += (pos - (N - 1)) * (SPINE + GAP);
    const shift = stageW / 2 - focus;

    for (let i = 0; i < N; i++) {
      const el = items[i];
      const d = clamp(i - pos, -1.1, 1.1);
      const ease = smooth(opens[i]);
      set(el, "--x", (xs[i] + shift).toFixed(2));
      set(el, "--w", widths[i].toFixed(2));
      set(el, "--lift", ((1 - ease) * 8).toFixed(2));
      set(el, "--scale", (0.96 + 0.04 * ease).toFixed(4));
      set(el, "--z", String(Math.max(1, Math.round(100 - Math.abs(i - pos) * 8))));
      set(el, "--cover-rot", (d * -48).toFixed(2));
      set(el, "--spine-rot", (d * 18).toFixed(2));
      set(el, "--cover-a", clamp((opens[i] - 0.14) / 0.54, 0, 1).toFixed(3));
      set(el, "--spine-a", clamp((0.62 - opens[i]) / 0.48, 0, 1).toFixed(3));
    }

    // Ambient tint follows the era of whatever sits at the centre.
    const t = tints[i0].map((v, k) => Math.round(v + (tints[i1][k] - v) * frac));
    set(shelf, "--tint", t.join(", "));

    const nearest = Math.round(p);
    const off = nearest - pos;
    set(active, "--nudge", (off * 34).toFixed(1));
    set(active, "--nudge-a", (1 - Math.min(0.45, Math.abs(off) * 0.9)).toFixed(3));
    sync(nearest);
  }

  // Critically damped spring towards the target release.
  let raf = 0, last = 0, dragging = false;
  function step(ts) {
    const dt = last ? Math.min(0.05, (ts - last) / 1000) : 1 / 60;
    last = ts;
    if (!dragging) {
      velocity += ((target - pos) * 135 - velocity * 22) * dt;
      pos += velocity * dt;
      if (Math.abs(target - pos) < 0.0008 && Math.abs(velocity) < 0.002) {
        pos = target;
        velocity = 0;
        render();
        raf = 0;
        last = 0;
        return;
      }
    }
    render();
    raf = requestAnimationFrame(step);
  }
  const wake = () => {
    if (reduce.matches && !dragging) {
      pos = target;
      velocity = 0;
      render();
      return;
    }
    if (!raf) raf = requestAnimationFrame(step);
  };
  const go = (i) => {
    target = clamp(i, 0, N - 1);
    wake();
  };

  // Pointer drag with momentum; a click on a spine centres it, a click on the open sleeve follows the link.
  let pointer = null, startX = 0, startPos = 0, lastX = 0, lastT = 0, moved = 0, downIndex = -1;
  viewport.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragging = true;
    pointer = e.pointerId;
    startX = lastX = e.clientX;
    startPos = pos;
    lastT = performance.now();
    moved = 0;
    velocity = 0;
    const item = e.target.closest(".lp");
    downIndex = item ? Number(item.dataset.index) : -1;
  });
  viewport.addEventListener("pointermove", (e) => {
    if (!dragging || e.pointerId !== pointer) return;
    const now = performance.now();
    const dt = Math.max(0.004, (now - lastT) / 1000);
    moved = Math.max(moved, Math.abs(e.clientX - startX));
    if (moved > 6 && !viewport.classList.contains("is-dragging")) {
      viewport.classList.add("is-dragging");
      viewport.setPointerCapture(e.pointerId);
      wake();
    }
    if (moved <= 6) return;
    const perItem = viewport.clientWidth < 640 ? 140 : 185;
    let next = startPos - (e.clientX - startX) / perItem;
    if (next < 0) next *= 0.28;
    else if (next > N - 1) next = N - 1 + (next - (N - 1)) * 0.28;
    velocity = velocity * 0.55 + (-(e.clientX - lastX) / perItem / dt) * 0.45;
    pos = next;
    target = clamp(Math.round(pos), 0, N - 1);
    lastX = e.clientX;
    lastT = now;
  });
  const end = (e) => {
    if (!dragging || e.pointerId !== pointer) return;
    dragging = false;
    viewport.classList.remove("is-dragging");
    if (moved > 6) {
      target = clamp(Math.round(pos + clamp(velocity, -9, 9) * 0.22), 0, N - 1);
      wake();
    }
  };
  viewport.addEventListener("pointerup", end);
  viewport.addEventListener("pointercancel", end);
  viewport.addEventListener("click", (e) => {
    const link = e.target.closest(".lp__link");
    if (!link) return;
    if (moved > 6) {
      e.preventDefault();
      return;
    }
    const i = Number(link.closest(".lp").dataset.index);
    if (i !== Math.round(target)) {
      e.preventDefault();
      go(i);
    }
  });
  viewport.addEventListener("dragstart", (e) => e.preventDefault());

  // Trackpad: horizontal scrolling moves the shelf; vertical scrolling is left to the page.
  let wheelTimer = 0;
  viewport.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 1) return;
    e.preventDefault();
    pos = clamp(pos + e.deltaX / 220, -0.25, N - 0.75);
    target = clamp(Math.round(pos), 0, N - 1);
    velocity = 0;
    render();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => go(Math.round(pos)), 110);
  }, { passive: false });

  for (const b of shelf.querySelectorAll("[data-spines-step]")) {
    b.addEventListener("click", () => go(Math.round(target) + Number(b.dataset.spinesStep)));
  }
  scrubs.forEach((b) => b.addEventListener("click", () => go(Number(b.dataset.spinesGo))));
  shelf.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    go(Math.round(target) + (e.key === "ArrowLeft" ? -1 : 1));
  });
  // Tabbing onto a spine centres it; a pointer focus is left to the click handler above.
  items.forEach((el, i) => {
    const link = el.querySelector(".lp__link");
    link.addEventListener("focus", () => link.matches(":focus-visible") && go(i));
  });

  const toggle = $("[data-spines-toggle]");
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    tracks.hidden = !open;
  });

  render();
  addEventListener("resize", render);
}

/* ── career band: one column per song, read by pointer, touch or arrow keys ── */
const career = document.querySelector("[data-career]");
if (career) {
  const band = career.querySelector("[data-career-band]");
  const cursor = career.querySelector("[data-career-cursor]");
  const link = career.querySelector("[data-career-link]");
  const from = career.querySelector("[data-career-from]");
  const notes = career.querySelector("[data-career-notes]");
  const columns = [...band.querySelectorAll("a")];
  let current = -1;

  const show = (i) => {
    if (i === current || !columns[i]) return;
    current = i;
    const a = columns[i];
    const [one, two, three] = a.dataset.notes.split(",");
    link.textContent = a.dataset.title;
    link.href = a.getAttribute("href");
    from.textContent = `${a.dataset.from} · credited lead ${a.dataset.lead}`;
    notes.textContent = `One note ${one}% · two ${two}% · three or more ${three}%`;
    cursor.setAttribute("x", a.dataset.x);
    cursor.setAttribute("visibility", "visible");
  };
  // Columns are a few pixels wide, so take the nearest one instead of the element under the pointer.
  const nearest = (e) => {
    const box = band.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * band.viewBox.baseVal.width - 0.5;
    let best = 0;
    columns.forEach((a, i) => {
      if (Math.abs(a.dataset.x - x) < Math.abs(columns[best].dataset.x - x)) best = i;
    });
    return best;
  };
  const focusColumn = (i) => {
    columns.forEach((a, k) => a.setAttribute("tabindex", k === i ? "0" : "-1"));
    columns[i].focus({ preventScroll: true });
    show(i);
  };
  let touch = false;
  band.addEventListener("pointerdown", (e) => { touch = e.pointerType !== "mouse"; show(nearest(e)); });
  band.addEventListener("pointermove", (e) => show(nearest(e)));
  // A finger picks a song; the title under the band opens it. A mouse click opens it directly.
  band.addEventListener("click", (e) => {
    if (e.detail === 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const i = nearest(e);
    show(i);
    if (!touch) location.href = columns[i].href;
  });
  columns.forEach((a, i) => a.addEventListener("focus", () => show(i)));
  band.addEventListener("keydown", (e) => {
    const i = columns.indexOf(document.activeElement);
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: columns.length - 1 }[e.key];
    if (i < 0 || to === undefined) return;
    e.preventDefault();
    focusColumn(Math.max(0, Math.min(columns.length - 1, to)));
  });
}

/* ── voice map: read one moment ─────────────────────────── */
const vmap = document.querySelector("[data-vmap]");
if (vmap) {
  const plot = vmap.querySelector("[data-vmap-plot]");
  const chart = plot.querySelector(".vmap__notes");
  const cursor = vmap.querySelector("[data-vmap-cursor]");
  const read = vmap.querySelector("[data-vmap-read]");
  const { voices, pan } = vmap.dataset;
  const step = Number(vmap.dataset.step);
  const duration = Number(vmap.dataset.duration);
  const COUNT = ["No singing", "One note", "Two notes", "Three or more notes"];
  const PLACE = ["hard left", "left", "left", "just left of centre", "centre", "just right of centre", "right", "right", "hard right"];
  read.hidden = false;
  const at = (e) => {
    const box = chart.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    if (x < 0 || x > 1) return;
    const i = Math.min(voices.length - 1, Math.floor((x * duration) / step));
    const s = Math.floor(i * step);
    const side = pan[i] === "-" ? "" : ` · ${PLACE[pan[i]]}`;
    read.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} · ${COUNT[voices[i]]}${side}`;
    cursor.hidden = false;
    plot.style.setProperty("--at", String(x));
  };
  plot.addEventListener("pointermove", at);
  plot.addEventListener("pointerdown", at);
}
