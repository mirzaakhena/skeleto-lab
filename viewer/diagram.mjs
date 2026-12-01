// The entity diagram as a pure function of its data, so the same source runs in Node (first paint) and in the page (folding a box redraws it).
// It is inlined into the page as text, so it must stay self-contained: no imports, no outer names.
export function renderDiagram(entities, relations, collapsed) {
  const W = 220, GAP = 120, PAD = 40, ROW = 22, HEAD = 46, VGAP = 36;
  const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const isFolded = (e) => collapsed.includes(e.name);
  const heightOf = (e) => (isFolded(e) ? HEAD + ROW + 4 : HEAD + Math.max(1, e.fields.length) * ROW + 8);

  // Layers: an entity that refers to nothing is the last layer; one that refers to others sits one layer before the deepest of them.
  const rank = new Map(entities.map((e) => [e.name, 0]));
  for (let pass = 0; pass < entities.length; pass++) {
    for (const r of relations) if (r.from !== r.to && rank.has(r.to)) rank.set(r.from, Math.max(rank.get(r.from), rank.get(r.to) + 1));
  }
  const last = Math.max(0, ...rank.values());
  const columns = Array.from({ length: last + 1 }, () => []);
  for (const e of entities) columns[last - Math.min(rank.get(e.name), last)].push(e);
  const pos = new Map();
  let height = 0;
  columns.forEach((list, col) => {
    let top = PAD;
    for (const e of list) {
      pos.set(e.name, { x: PAD + col * (W + GAP) + W / 2, top, h: heightOf(e), entity: e });
      top += heightOf(e) + VGAP;
    }
    height = Math.max(height, top - VGAP + PAD);
  });
  const width = PAD * 2 + columns.length * W + (columns.length - 1) * GAP;

  const arrows = relations.map((r) => {
    const a = pos.get(r.from), b = pos.get(r.to);
    const row = a.entity.fields.findIndex((f) => f.name === r.field);
    const dir = b.x >= a.x ? 1 : -1;
    const y1 = isFolded(a.entity) ? a.top + HEAD / 2 : a.top + HEAD + row * ROW + ROW / 2, y2 = b.top + HEAD / 2;
    const x1 = a.x + dir * (W / 2), x2 = b.x - dir * (W / 2 + 3), mx = (x1 + x2) / 2;
    return `<g class="edge" data-from="${esc(r.from)}" data-to="${esc(r.to)}"><path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" marker-end="url(#arrow)"/><circle cx="${x1}" cy="${y1}" r="3.5" class="dot"/></g>`;
  });
  const boxes = entities.map((e) => {
    const p = pos.get(e.name), left = p.x - W / 2, folded = isFolded(e);
    const rows = folded
      ? `<text x="${left + 12}" y="${p.top + HEAD + 14}" class="type">${e.fields.length} field · klik judul untuk membuka</text>`
      : e.fields.map((f, i) => {
        const y = p.top + HEAD + i * ROW + ROW / 2 + 4;
        const room = Math.max(6, Math.floor((W - 24 - (f.name.length + 1) * 7.4 - 10) / 6.2)); // what is left of the row after the field name
        const type = f.type.length > room ? `${f.type.slice(0, room - 1)}…` : f.type;
        return `<text x="${left + 12}" y="${y}" class="field ${f.ref ? "ref" : ""}">${esc(f.name)}${f.optional ? "?" : ""}</text><text x="${left + W - 12}" y="${y}" text-anchor="end" class="type">${esc(type)}<title>${esc(f.type)}</title></text>`;
      }).join("");
    return `<g class="node" data-entity="${esc(e.name)}"><rect x="${left}" y="${p.top}" width="${W}" height="${p.h}" rx="10"/><g class="head"><rect x="${left}" y="${p.top}" width="${W}" height="${HEAD - 2}" rx="10" class="hit"/><text x="${p.x}" y="${p.top + 20}" text-anchor="middle" class="title">${esc(e.title || e.name)}</text><text x="${p.x}" y="${p.top + 35}" text-anchor="middle" class="id">${esc(e.name)}</text><text x="${left + W - 14}" y="${p.top + 22}" text-anchor="end" class="fold">${folded ? "▸" : "▾"}</text></g><line x1="${left}" y1="${p.top + HEAD - 2}" x2="${left + W}" y2="${p.top + HEAD - 2}" class="sep"/>${rows}</g>`;
  });
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Relasi antar entity"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>${arrows.join("")}${boxes.join("")}</svg>`;
}
