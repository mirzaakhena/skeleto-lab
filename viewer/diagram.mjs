// The entity diagram as a pure function of its data, so the same source runs in Node (first paint) and in the page (folding a box redraws it).
// It is inlined into the page as text, so it must stay self-contained: no imports, no outer names.
export function renderDiagram(entities, relations, collapsed) {
  const W = 220, GAP = 130, PAD = 40, ROW = 22, HEAD = 46;
  const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const degree = (name) => relations.filter((r) => r.from === name).length;
  const sorted = [...entities].sort((a, b) => degree(b.name) - degree(a.name));
  const list = [];
  sorted.forEach((entity, i) => (i % 2 === 0 ? list.push(entity) : list.unshift(entity)));
  const isFolded = (e) => collapsed.includes(e.name);
  const heightOf = (e) => (isFolded(e) ? HEAD + ROW + 4 : HEAD + Math.max(1, e.fields.length) * ROW + 8);
  const pos = new Map(list.map((e, i) => [e.name, { x: PAD + i * (W + GAP) + W / 2, top: PAD, h: heightOf(e), entity: e }]));
  const arrows = relations.map((r) => {
    const a = pos.get(r.from), b = pos.get(r.to);
    const row = a.entity.fields.findIndex((f) => f.name === r.field);
    const dir = b.x > a.x ? 1 : -1;
    const y1 = isFolded(a.entity) ? a.top + HEAD / 2 : a.top + HEAD + row * ROW + ROW / 2, y2 = b.top + HEAD / 2;
    const x1 = a.x + dir * (W / 2), x2 = b.x - dir * (W / 2 + 3), mx = (x1 + x2) / 2;
    return `<g class="edge"><path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" marker-end="url(#arrow)"/><circle cx="${x1}" cy="${y1}" r="3.5" class="dot"/></g>`;
  });
  const boxes = list.map((e) => {
    const p = pos.get(e.name), left = p.x - W / 2, folded = isFolded(e);
    const rows = folded
      ? `<text x="${left + 12}" y="${p.top + HEAD + 14}" class="type">${e.fields.length} field · klik untuk membuka</text>`
      : e.fields.map((f, i) => {
        const y = p.top + HEAD + i * ROW + ROW / 2 + 4;
        return `<text x="${left + 12}" y="${y}" class="field ${f.ref ? "ref" : ""}">${esc(f.name)}${f.optional ? "?" : ""}</text><text x="${left + W - 12}" y="${y}" text-anchor="end" class="type">${esc(f.type)}</text>`;
      }).join("");
    return `<g class="node" data-entity="${esc(e.name)}"><rect x="${left}" y="${p.top}" width="${W}" height="${p.h}" rx="10"/><g class="head"><rect x="${left}" y="${p.top}" width="${W}" height="${HEAD - 2}" rx="10" class="hit"/><text x="${p.x}" y="${p.top + 20}" text-anchor="middle" class="title">${esc(e.title || e.name)}</text><text x="${p.x}" y="${p.top + 35}" text-anchor="middle" class="id">${esc(e.name)}</text><text x="${left + W - 14}" y="${p.top + 22}" text-anchor="end" class="fold">${folded ? "▸" : "▾"}</text></g><line x1="${left}" y1="${p.top + HEAD - 2}" x2="${left + W}" y2="${p.top + HEAD - 2}" class="sep"/>${rows}</g>`;
  });
  const width = PAD * 2 + list.length * W + (list.length - 1) * GAP, height = PAD * 2 + Math.max(...list.map(heightOf));
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Relasi antar entity"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>${arrows.join("")}${boxes.join("")}</svg>`;
}
