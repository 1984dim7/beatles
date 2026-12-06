// JSON for hand-edited data files: two-space indent, but short flat objects and arrays
// (probabilities, scores, supports, dates) stay on one line, as in examples/song.example.json.
const flat = (v) => v === null || typeof v !== "object" || (Array.isArray(v) ? v.length === 0 : Object.keys(v).length === 0);

function inline(value) {
  if (Array.isArray(value)) return `[${value.map((v) => JSON.stringify(v)).join(", ")}]`;
  return `{ ${Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(", ")} }`;
}

function fmt(value, indent) {
  if (flat(value)) return JSON.stringify(value);
  const items = Array.isArray(value) ? value : Object.values(value);
  if (items.every(flat)) {
    const one = inline(value);
    if (one.length + indent.length <= 100) return one;
  }
  const inner = indent + "  ";
  const body = Array.isArray(value)
    ? value.map((v) => inner + fmt(v, inner))
    : Object.entries(value).map(([k, v]) => `${inner}${JSON.stringify(k)}: ${fmt(v, inner)}`);
  return `${Array.isArray(value) ? "[" : "{"}\n${body.join(",\n")}\n${indent}${Array.isArray(value) ? "]" : "}"}`;
}

export const formatJson = (value) => fmt(value, "") + "\n";
