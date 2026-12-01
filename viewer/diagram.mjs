// The entity diagram as a pure function of its data: boxes in layers, and a wire from each @Ref field to the entity it refers to.
// The wiring is wires.mjs. The same source runs in Node (first paint) and in the page (folding a box redraws it), so it is inlined as text
// together with wires.mjs: no outer names beyond what those two files define.
import { renderStateDiagram } from "./wires.mjs";

const orderCache = new Map(); // the order of boxes is searched once per set of entities and relations, so folding a box never moves the others

export function renderDiagram(entities, relations, collapsed, forcedOrder) {
  const W = 220, ROW = 22, HEAD = 46;
  const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  // Layers: an entity that refers to nothing is the last layer; one that refers to others sits one layer before the deepest of them.
  const rank = new Map(entities.map((e) => [e.name, 0]));
  for (let pass = 0; pass < entities.length; pass++) {
    for (const r of relations) if (r.from !== r.to && rank.has(r.to)) rank.set(r.from, Math.max(rank.get(r.from), rank.get(r.to) + 1));
  }
  const last = Math.max(0, ...rank.values());
  const colOf = (e) => last - Math.min(rank.get(e.name), last);

  const build = (ordered, folded) => {
    const isFolded = (e) => folded.includes(e.name);
    const heightOf = (e) => (isFolded(e) ? HEAD + ROW + 4 : HEAD + Math.max(1, e.fields.length) * ROW + 8);
    const body = (e) => {
      const rows = isFolded(e)
        ? `<text x="12" y="${HEAD + 14}" class="type">${e.fields.length} field · klik untuk membuka</text>`
        : e.fields.map((f, i) => {
          const y = HEAD + i * ROW + ROW / 2 + 4;
          const room = Math.max(6, Math.floor((W - 24 - (f.name.length + 1) * 7.4 - 10) / 6.2)); // what is left of the row after the field name
          const type = f.type.length > room ? `${f.type.slice(0, room - 1)}…` : f.type;
          return `<text x="12" y="${y}" class="field ${f.ref ? "ref" : ""}">${esc(f.name)}${f.optional ? "?" : ""}</text><text x="${W - 12}" y="${y}" text-anchor="end" class="type">${esc(type)}<title>${esc(f.values ? `${f.type}: ${f.values.join(", ")}` : f.type)}</title></text>`;
        }).join("");
      return `<g class="head"><rect x="0" y="0" width="${W}" height="${HEAD - 2}" rx="10" class="hit"/><text x="${W / 2}" y="20" text-anchor="middle" class="title">${esc(e.title || e.name)}</text><text x="${W / 2}" y="35" text-anchor="middle" class="id">${esc(e.name)}</text><text x="${W - 14}" y="22" text-anchor="end" class="fold">${isFolded(e) ? "▸" : "▾"}</text></g><line x1="0" y1="${HEAD - 2}" x2="${W}" y2="${HEAD - 2}" class="sep"/>${rows}`;
    };
    const nodes = ordered.map((e) => ({ key: e.name, title: e.title || e.name, sub: e.name, col: colOf(e), badges: [], h: heightOf(e), body: body(e) }));
    const edges = relations.map((r) => {
      const from = entities.find((e) => e.name === r.from);
      const row = from.fields.findIndex((f) => f.name === r.field);
      return { from: r.from, to: r.to, kind: "use", labels: [`${r.from}.${r.field} → ${r.to}`], outDy: isFolded(from) ? HEAD / 2 : HEAD + row * ROW + ROW / 2 };
    });
    return renderStateDiagram({ nodes, edges, columns: Array.from({ length: last + 1 }, () => ({ title: "" })) }).svg;
  };

  // The cost of an order is the number of bridges its wires need. Few boxes: try every order inside the columns.
  // Many: start from the average place of each box's neighbours, then swap neighbouring boxes while that removes bridges.
  const search = () => {
    const columns = Array.from({ length: last + 1 }, () => []);
    for (const e of entities) columns[colOf(e)].push(e);
    const cost = (cols) => (build(cols.flat(), []).match(/ A\d/g) || []).length;
    const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));
    const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
    if (columns.reduce((n, c) => n * fact(c.length), 1) <= 400) {
      let best = columns, bestCost = cost(columns);
      const walk = (i, chosen) => {
        if (i === columns.length) { const c = cost(chosen); if (c < bestCost) { best = chosen; bestCost = c; } return; }
        for (const p of perms(columns[i])) walk(i + 1, [...chosen, p]);
      };
      walk(0, []);
      return best.flat();
    }
    const near = (name) => relations.flatMap((r) => (r.from === name ? [r.to] : r.to === name ? [r.from] : []));
    const slot = (e, col) => (col.length > 1 ? col.indexOf(e) / (col.length - 1) : 0.5);
    for (let sweep = 0; sweep < 4; sweep++) {
      for (const c of sweep % 2 === 0 ? columns.map((_, i) => i) : columns.map((_, i) => last - i)) {
        const mean = new Map(columns[c].map((e) => {
          const others = near(e.name).map((n) => entities.find((x) => x.name === n)).filter((x) => x !== undefined && colOf(x) !== c);
          return [e, others.length ? others.reduce((sum, o) => sum + slot(o, columns[colOf(o)]), 0) / others.length : slot(e, columns[c])];
        }));
        columns[c].sort((a, b) => mean.get(a) - mean.get(b));
      }
    }
    let best = cost(columns);
    for (let round = 0, better = true; better && round < 6; round++) {
      better = false;
      for (const col of columns) for (let i = 0; i < col.length - 1; i++) {
        [col[i], col[i + 1]] = [col[i + 1], col[i]];
        const c = cost(columns);
        if (c < best) { best = c; better = true; } else [col[i], col[i + 1]] = [col[i + 1], col[i]];
      }
    }
    return columns.flat();
  };

  const key = `${entities.map((e) => e.name).join(",")}|${relations.map((r) => `${r.from}.${r.field}>${r.to}`).join(",")}`;
  if (forcedOrder === undefined && !orderCache.has(key)) orderCache.set(key, search().map((e) => e.name));
  const names = forcedOrder ?? orderCache.get(key);
  return build(names.map((n) => entities.find((e) => e.name === n)), collapsed);
}
