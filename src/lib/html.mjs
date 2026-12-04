// エスケープ付きの HTML テンプレート。補間した値は既定でエスケープされ、
// raw() か html`` の結果だけがそのまま入る。
const RAW = Symbol("raw");

const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ENTITIES[c]);

export const raw = (s) => ({ [RAW]: String(s) });

function render(v) {
  if (v == null || v === false || v === true) return "";
  if (Array.isArray(v)) return v.map(render).join("");
  if (typeof v === "object" && RAW in v) return v[RAW];
  return esc(v);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += render(values[i]) + strings[i + 1];
  return raw(out);
}

export const toString = (fragment) => render(fragment);

// href/src に入れてよい URL だけを通す: 相対パス、https:、ページ内リンク
export function safeUrl(url) {
  const s = String(url ?? "");
  if (s.startsWith("#") || s.startsWith("./") || s.startsWith("../")) return s;
  try {
    const u = new URL(s);
    return u.protocol === "https:" ? u.href : "#";
  } catch {
    return "#";
  }
}
