// The entity diagram as a pure function of its data: boxes in layers, and a wire from each @Ref field to the entity it refers to.
// The wiring is wires.mjs. The same source runs in Node (first paint) and in the page (folding a box redraws it), so it is inlined as text
// together with wires.mjs: no outer names beyond what those two files define.
import { renderStateDiagram } from "./wires.mjs";

export function renderDiagram(entities, relations, collapsed) {
  const W = 220, ROW = 22, HEAD = 46;
  const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const isFolded = (e) => collapsed.includes(e.name);
  const heightOf = (e) => (isFolded(e) ? HEAD + ROW + 4 : HEAD + Math.max(1, e.fields.length) * ROW + 8);

  // Layers: an entity that refers to nothing is the last layer; one that refers to others sits one layer before the deepest of them.
  const rank = new Map(entities.map((e) => [e.name, 0]));
  for (let pass = 0; pass < entities.length; pass++) {
    for (const r of relations) if (r.from !== r.to && rank.has(r.to)) rank.set(r.from, Math.max(rank.get(r.from), rank.get(r.to) + 1));
  }
  const last = Math.max(0, ...rank.values());
  const colOf = (e) => last - Math.min(rank.get(e.name), last);
  const ordered = [...entities].sort((a, b) => colOf(a) - colOf(b));

  const body = (e) => {
    const folded = isFolded(e);
    const rows = folded
      ? `<text x="12" y="${HEAD + 14}" class="type">${e.fields.length} field · klik untuk membuka</text>`
      : e.fields.map((f, i) => {
        const y = HEAD + i * ROW + ROW / 2 + 4;
        const room = Math.max(6, Math.floor((W - 24 - (f.name.length + 1) * 7.4 - 10) / 6.2)); // what is left of the row after the field name
        const type = f.type.length > room ? `${f.type.slice(0, room - 1)}…` : f.type;
        return `<text x="12" y="${y}" class="field ${f.ref ? "ref" : ""}">${esc(f.name)}${f.optional ? "?" : ""}</text><text x="${W - 12}" y="${y}" text-anchor="end" class="type">${esc(type)}<title>${esc(f.values ? `${f.type}: ${f.values.join(", ")}` : f.type)}</title></text>`;
      }).join("");
    return `<g class="head"><rect x="0" y="0" width="${W}" height="${HEAD - 2}" rx="10" class="hit"/><text x="${W / 2}" y="20" text-anchor="middle" class="title">${esc(e.title || e.name)}</text><text x="${W / 2}" y="35" text-anchor="middle" class="id">${esc(e.name)}</text><text x="${W - 14}" y="22" text-anchor="end" class="fold">${folded ? "▸" : "▾"}</text></g><line x1="0" y1="${HEAD - 2}" x2="${W}" y2="${HEAD - 2}" class="sep"/>${rows}`;
  };
  const nodes = ordered.map((e) => ({ key: e.name, title: e.title || e.name, sub: e.name, col: colOf(e), badges: [], h: heightOf(e), body: body(e) }));
  const edges = relations.map((r) => {
    const from = entities.find((e) => e.name === r.from);
    const row = from.fields.findIndex((f) => f.name === r.field);
    return { from: r.from, to: r.to, kind: "use", labels: [`${r.from}.${r.field} → ${r.to}`], outDy: isFolded(from) ? HEAD / 2 : HEAD + row * ROW + ROW / 2 };
  });
  return renderStateDiagram({ nodes, edges, columns: Array.from({ length: last + 1 }, () => ({ title: "" })) }).svg;
}
