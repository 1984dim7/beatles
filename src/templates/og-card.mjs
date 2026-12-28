// 1200×630 share cards, drawn like the site: white, black type, one lane per singer.
// The build passes resvg the two Archivo cuts in scripts/fonts, so no local font is used.
import { esc } from "../lib/html.mjs";
import { MEMBER_NAME, MEMBER_INITIAL, albumYear } from "../lib/data.mjs";
import { lanes, leadCredits } from "./voice-map.mjs";

const TONE = { john:"#ff6a3d", paul:"#2f6fed", george:"#12a071", ringo:"#eba50f", unknown:"#8a8a86" };
const DISPLAY = "Archivo Card Display", TEXT = "Archivo Card Text";
const L = 64, R = 1136, W = R-L;

const text = (x,y,size,content,{font=TEXT,fill="#111",anchor="start"}={}) =>
  `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${esc(content)}</text>`;

function title(raw) {
  const words = raw.replace(/[^\u0000-\u024F\u2000-\u206F]/g,"").replace(/\s+/g," ").trim().split(" ");
  const wrap = max => words.reduce((lines,w) => {
    const last = lines.at(-1);
    if (last && (last+" "+w).length > max) lines.push(w);
    else lines[lines.length-1] = (last+" "+w).trim();
    return lines;
  },[""]);
  for (const size of [132,108,92,78,64]) {
    const lines = wrap(Math.floor(W/(size*.47)));
    if (lines.length <= (size === 132 ? 1 : 2) && lines.every(l => l.length*size*.47 <= W)) return {size,lines};
  }
  return {size:56,lines:wrap(Math.floor(W/(56*.47))).slice(0,3)};
}

function frame(heading,meta,body) {
  const {size,lines} = title(heading);
  const y = 150+size*.78;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#fff"/>
  <g transform="translate(${L} 42)" fill="none" stroke-width="5"><path stroke="${TONE.paul}" d="M0 5H12L22 -3H40"/><path stroke="${TONE.john}" d="M0 12H17L27 4H40"/><path stroke="${TONE.george}" d="M0 19H21L31 11H40"/><path stroke="${TONE.ringo}" d="M0 26H26L36 18H40"/></g>
  ${text(L+54,66,34,"Who’s That Beatle?",{font:DISPLAY})}${text(R,64,22,"dim7.jp/beatles",{anchor:"end"})}
  <rect x="${L}" y="92" width="${W}" height="3" fill="#111"/>
  ${lines.map((l,i) => text(L-2,y+i*size,size,l,{font:DISPLAY})).join("")}
  ${meta ? text(L,y+(lines.length-1)*size+58,28,meta,{fill:"#5a5a57"}) : ""}
  ${body}</svg>`;
}

function stripes(id) {
  return `<defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="8" height="8"><rect width="4" height="8" fill="${TONE.unknown}"/></pattern></defs>`;
}

export function songCard(song) {
  const home = song.home;
  const meta = home ? home.album.title+", "+(home.track.year ?? albumYear(home.album)) : "";
  const lead = home?.track.credited_lead?.lead ?? [];
  if (song.score?.lines.length) {
    const rows = lanes(song.score), step = rows.length > 3 ? 34 : 42, top = 586-rows.length*step+8, x = t => L+44+t/song.score.duration*(W-44);
    return frame(song.title,meta,stripes("u")+rows.map(({m,spans},i) => {
      const y = top+i*step;
      return text(L,y+step-15,28,MEMBER_INITIAL[m] ?? "?",{font:DISPLAY,fill:TONE[m]})
        + spans.map(([a,b]) => `<rect x="${x(a).toFixed(1)}" y="${y}" width="${Math.max(4,x(b)-x(a)).toFixed(1)}" height="${step-8}" fill="${m === "unknown" ? "url(#u)" : TONE[m]}"/>`).join("");
    }).join(""));
  }
  return frame(song.title,meta,lead.length ? text(L,498,24,"Credited lead")+lead.map((m,i) => {
    const w = (W-(lead.length-1)*8)/lead.length, x = L+i*(w+8);
    return `<rect x="${x}" y="518" width="${w}" height="68" fill="${TONE[m]}"/>`+text(x+20,564,34,MEMBER_NAME[m],{font:DISPLAY,fill:m === "paul" ? "#fff" : "#111"});
  }).join("") : "");
}

export function albumCard(album) {
  const credits = leadCredits(album), total = credits.reduce((n,[,k]) => n+k,0);
  let x = L;
  return frame(album.title,albumYear(album)+", "+album.tracks.length+" tracks",text(L,498,24,"Lead credits")+credits.map(([m,k]) => {
    const w = k/total*W, at = x;
    x += w;
    return `<rect x="${at.toFixed(1)}" y="518" width="${w.toFixed(1)}" height="68" fill="${TONE[m]}"/>`
      + (w > 130 ? text(at+20,564,34,MEMBER_NAME[m]+" "+k,{font:DISPLAY,fill:m === "paul" ? "#fff" : "#111"}) : "");
  }).join(""));
}

export function siteCard(all) {
  const albums = all.filter(a => leadCredits(a).length);
  const w = (W-(albums.length-1)*10)/albums.length;
  return frame("Who sings what on Beatles records","",albums.map((album,i) => {
    const credits = leadCredits(album), total = credits.reduce((n,[,k]) => n+k,0);
    let y = 396;
    return credits.map(([m,k]) => {
      const h = k/total*190, at = y;
      y += h;
      return `<rect x="${(L+i*(w+10)).toFixed(1)}" y="${at.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${TONE[m]}"/>`;
    }).join("");
  }).join(""));
}
