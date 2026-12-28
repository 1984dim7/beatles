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

const root = document.documentElement;
root.classList.add("js");
const time = t => Math.floor(t/60) + ":" + String(Math.floor(t%60)).padStart(2,"0");
const names = { john:"John", paul:"Paul", george:"George", ringo:"Ringo", unknown:"Unknown" };
const interval = ["in unison","a semitone","a tone","a minor third","a major third","a fourth","a tritone","a fifth","a minor sixth","a major sixth","a minor seventh","a major seventh","an octave"];
const pitchName = n => ["C","C#","D","Eb","E","F","F#","G","Ab","A","Bb","B"][n%12] + (Math.floor(n/12)-1);

function readMoment(score,t,hidden) {
  if (!score) return "";
  const notes = [];
  for (const l of score.lines) {
    const p = l.p[Math.floor((t-l.t)/score.step)];
    if (p == null) continue;
    const who = (l.m ?? [l.s]).filter(m=>!hidden.has(m)).map(m=>names[m]).join(" & ");
    if (who) notes.push({who,p});
  }
  notes.sort((a,b)=>b.p-a.p);
  if (!notes.length) return hidden.size ? "No visible part" : "No mapped line";
  const [a,b] = notes;
  if (!b) return a.who + " · " + pitchName(Math.round(a.p/10));
  const gap = Math.round((a.p-b.p)/10);
  if (notes.length === 2 && interval[gap]) {
    return gap ? a.who + " on top, " + (b.who === names.unknown ? "an unknown voice" : b.who) + " " + interval[gap] + " below" : a.who + " and " + b.who + " in unison";
  }
  return notes.map(n=>n.who+" "+pitchName(Math.round(n.p/10))).join(" · ");
}

function initScore(box) {
  const get = sel => box.querySelector(sel);
  const area = get(".window"), rail = get(".rail"), head = get("[data-head]");
  const hidden = new Set();
  const duration = Number(box.dataset.duration);
  const offset = Number(box.dataset.offset ?? 0);
  let current = 0, score, player, playing = false, whole = false, selected = false;
  const zoomTo = all => {
    whole = all;
    box.classList.toggle("whole",whole);
    for (const btn of box.querySelectorAll("[data-zoom]")) btn.setAttribute("aria-pressed",(btn.dataset.zoom==="all")===whole);
  };
  if ("single" in box.dataset && area.clientWidth > 700) zoomTo(true);
  area.tabIndex = 0;
  area.setAttribute("role","slider");
  area.setAttribute("aria-label","Time in recording");
  area.setAttribute("aria-valuemin","0");
  area.setAttribute("aria-valuemax",duration);

  function show(t, follow = false) {
    current = Math.min(duration, Math.max(0,t));
    const x = current/duration;
    for (const attr of ["x1","x2"]) head.setAttribute(attr,x*100+"%");
    const moment = readMoment(score,current,hidden);
    get("[data-clock]").textContent = time(current);
    get("[data-moment]").textContent = moment;
    area.setAttribute("aria-valuenow",current.toFixed(2));
    area.setAttribute("aria-valuetext",time(current)+" "+moment);
    if (follow && !whole) {
      const pixel = rail.clientWidth*x, left = pixel-area.scrollLeft;
      if (left < 0 || left > area.clientWidth-5) area.scrollLeft = pixel-area.clientWidth*.16;
    }
  }
  function seek(t) {
    selected = true;
    show(t,true);
    player?.seekTo?.(Math.max(0,current+offset),true);
  }
  function size() {
    const width = area.clientWidth;
    const length = whole ? width : Math.max(width,Math.max(width,660)*duration/20);
    rail.style.setProperty("width",length+"px");
    area.scrollLeft = Math.max(0,length*current/duration-width*.17);
    let right = -1;
    for (const label of rail.querySelectorAll(".sections text")) {
      const x = parseFloat(label.getAttribute("x"))*length/100;
      const edge = x + label.getComputedTextLength();
      const fits = x > right && edge < length;
      label.setAttribute("visibility",fits?"visible":"hidden");
      if (fits) right = edge+10;
    }
    edges();
  }
  // Suppress incomplete edge labels as the reader pans across a long score.
  function edges() {
    const left = area.scrollLeft, right = left+area.clientWidth;
    for (const label of rail.querySelectorAll(".times text")) {
      const x = parseFloat(label.getAttribute("x"))*rail.clientWidth/100;
      label.setAttribute("visibility",x < left-.5 || x > right-30 ? "hidden":"visible");
    }
  }
  area.addEventListener("scroll",edges);
  new ResizeObserver(size).observe(area);
  document.fonts.ready.then(size);
  for (const b of box.querySelectorAll("[data-zoom]")) b.onclick = () => {
    zoomTo(b.dataset.zoom==="all");
    size();
  };
  for (const b of box.querySelectorAll("[data-voice]")) b.onclick = () => {
    const m = b.dataset.voice;
    if (hidden.has(m)) hidden.delete(m); else hidden.add(m);
    b.setAttribute("aria-pressed",!hidden.has(m));
    for (const trace of rail.getElementsByClassName(m)) trace.classList.toggle("off",hidden.has(m));
    show(current);
  };
  area.onkeydown = e => {
    const step = e.shiftKey ? 5 : .25;
    const dest = {ArrowLeft:current-step,ArrowRight:current+step,ArrowUp:current+step,ArrowDown:current-step,
      Home:0,End:duration,PageUp:current+20,PageDown:current-20}[e.key];
    if (typeof dest !== "number") return;
    e.preventDefault();
    seek(dest);
  };
  const at = e => (e.clientX-rail.getBoundingClientRect().left)*duration/rail.clientWidth;
  rail.onpointermove = e => {
    if (e.pointerType==="mouse" && !playing && !player) show(at(e));
  };
  rail.onclick = e => { area.focus({preventScroll:true}); seek(at(e)); };
  for (const link of document.querySelectorAll("[data-seek]")) link.onclick = () => seek(Number(link.dataset.seek));
  size();
  show(0);
  fetch(box.dataset.score).then(r => r.json()).then(data => {
    score = data;
    if (!selected && !playing) {
      const phrase = score.lines.find(l=>l.p.length*score.step>.3) ?? score.lines[0];
      // Where a solo introduction gives way to harmony, open on the first duet.
      const duet = score.lines.find(l=>l.t < phrase.t + 30 && l.p.length*score.step>.3 &&
        score.lines.some(other=>other.s!==l.s && other.t<=l.t && other.t+other.p.length*score.step>l.t+.2));
      const start = score.partial?.[0][0] ?? duet?.t ?? phrase.t;
      const t = new URL(location.href).searchParams.get("t");
      show(t === null || !Number.isFinite(Number(t)) ? start+.18 : Number(t));
      size();
    } else show(current);
  }).catch(()=>{ get("[data-moment]").textContent = "Pitch readout unavailable"; });

  const play = get("[data-play]");
  if (!play) return;
  // The video docks beside the score (a bottom bar on phones), so opening it moves nothing.
  const holder = get(".player"), stage = holder.querySelector("div");
  const dock = open => {
    holder.hidden = !open;
    box.classList.toggle("has-video",open);
  };
  get("[data-close]").onclick = () => {
    player?.pauseVideo?.();
    dock(false);
    play.disabled = false;
    play.focus();
  };
  function state(isPlaying) {
    playing = isPlaying;
    play.classList.toggle("playing",playing);
    play.textContent = playing ? "Pause" : "Play";
    play.setAttribute("aria-label",playing ? "Pause" : "Play on YouTube");
  }
  function unavailable() {
    state(false);
    play.hidden = true;
    const a = document.createElement("a");
    a.href = "https://www.youtube.com/watch?v="+box.dataset.video;
    a.textContent = "Listen on YouTube";
    stage.replaceChildren(a);
  }
  let requested = false;
  play.onclick = () => {
    dock(true);
    // On a phone the video is a bottom bar: bring the score above it.
    if (matchMedia("(max-width: 860px)").matches) box.scrollIntoView();
    if (player) return playing ? player.pauseVideo() : player.playVideo?.();
    if (requested) return;
    requested = true;
    play.disabled = true;
    const mount = document.createElement("div");
    stage.append(mount);
    window.onYouTubeIframeAPIReady = () => {
      player = new YT.Player(mount, {
        videoId:box.dataset.video, width:356, height:200,
        playerVars:{ playsinline:1, origin:location.origin, start:Math.floor(Math.max(0,current+offset)) },
        events:{
          onReady() {
            play.disabled = false;
            player.seekTo(Math.max(0,current+offset),true);
            if (!holder.hidden) player.playVideo();
            setInterval(()=>{ if (playing) show(player.getCurrentTime()-offset,true); },
              matchMedia("(prefers-reduced-motion: reduce)").matches ? 500 : 80);
          },
          onStateChange(e) { state(e.data===1); },
          onError:unavailable,
        },
      });
    };
    const api = document.createElement("script");
    api.src = "https://www.youtube.com/iframe_api";
    api.onerror = unavailable;
    document.head.append(api);
  };
}
for (const box of document.querySelectorAll("[data-score]")) initScore(box);

const search = document.querySelector("[data-search]");
if (search) {
  const prefix = search.dataset.search;
  const input = search.querySelector("input"), list = search.querySelector("ul");
  let index, active;
  const clean = str => str.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g,"");
  function select(i) {
    active = i;
    input.removeAttribute("aria-activedescendant");
    for (const li of list.children) li.setAttribute("aria-selected",li.id==="match"+i);
    if (i>=0) input.setAttribute("aria-activedescendant","match"+i);
  }
  function close() {
    list.hidden = true;
    input.setAttribute("aria-expanded",false);
    select(-1);
  }
  async function suggest() {
    if (!input.value) return close();
    index ??= fetch(prefix+"assets/search.json").then(r=>r.json()).catch(()=>null);
    const songs = await index;
    const q = clean(input.value);
    if (!q || document.activeElement!==input) return close();
    const found = (songs ?? []).filter(([,title])=>clean(title).includes(q)).slice(0,7);
    list.replaceChildren();
    found.forEach(([id,title],i)=>{
      const item = document.createElement("li"), a = document.createElement("a");
      item.id = "match"+i;
      item.setAttribute("role","option");
      a.href = prefix+"songs/"+id+"/";
      a.textContent = title;
      a.tabIndex = -1;
      item.append(a);
      list.append(item);
    });
    if (!found.length) list.textContent = songs ? "No matching songs" : "Search unavailable";
    input.setAttribute("aria-expanded",true);
    list.hidden = false;
    select(-1);
  }
  input.oninput = input.onfocus = suggest;
  input.onblur = close;
  list.onmousedown = e=>e.preventDefault();
  input.onkeydown = e=>{
    if (e.key==="Escape") return close();
    const n = list.children.length;
    if (!n || list.hidden) return;
    if (e.key==="Enter") list.children[Math.max(active,0)].firstChild.click();
    if (["ArrowUp","ArrowDown"].includes(e.key)) {
      e.preventDefault();
      select(e.key==="ArrowDown" ? (active+1)%n : (active<=0 ? n-1 : active-1));
    }
  };
}

if (document.body.dataset.api && document.querySelector("[data-vote]")) {
  const url = new URL(document.body.dataset.votes,location.href);
  import(url.href).then(({initVotes})=>initVotes(document,{apiBase:document.body.dataset.api})).catch(()=>{
    for (const form of document.querySelectorAll(".ballot form")) {
      form.querySelector("[data-vote-status]").textContent = "Voting unavailable.";
      for (const b of form.querySelectorAll("button")) b.disabled = true;
    }
  });
}
