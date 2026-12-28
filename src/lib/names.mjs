// Singer names in headings take the singer's colour. Names that belong to a song
// or album title, or to an author, stay in ink.
import { html } from "./html.mjs";

const SINGER = "\\b(?:John|Paul|George|Ringo)\\b";
const AUTHORS = ["George Martin", "John C. Winn", "John Winn"];
const literal = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
let pattern;

export function protectTitles(titles) {
  const kept = [...AUTHORS, ...titles.filter(t => new RegExp(SINGER).test(t))]
    .sort((a, b) => b.length - a.length).map(literal);
  pattern = new RegExp(`(${kept.join("|")})|(${SINGER})`, "g");
}
protectTitles([]);

export function coloured(text) {
  const out = [];
  let last = 0;
  for (const m of String(text).matchAll(pattern)) {
    if (!m[2]) continue;
    out.push(text.slice(last, m.index), html`<span class="name ${m[2].toLowerCase()}">${m[2]}</span>`);
    last = m.index + m[2].length;
  }
  out.push(String(text).slice(last));
  return out;
}

// The words for the unknown voice carry the unknown line's dashed stroke.
export function marked(text, mark) {
  const at = mark ? text.indexOf(mark) : -1;
  if (at < 0) return coloured(text);
  return [coloured(text.slice(0, at)), html`<span class="mark">${coloured(mark)}</span>`, coloured(text.slice(at + mark.length))];
}
