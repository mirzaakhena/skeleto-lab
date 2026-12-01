// View 1: the state map of one @State type, drawn from the code alone: members, use case transitions, and timed transitions.
import { readApp } from "./read.mjs";
import { mkdirSync, writeFileSync } from "node:fs";

const [root = "src", outDir = "viewer/out"] = process.argv.slice(2);
const app = readApp(root);
const W = 170, H = 58, GAP_X = 130, GAP_Y = 120, PAD = 70;
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const warnings = [];

/** Edges of one state type: use case transitions, and timed ones. `from: null` is a birth. */
function edgesOf(state) {
  const edges = [];
  for (const useCase of app.useCases) {
    for (const t of useCase.data.transitions ?? []) {
      if (t.state !== state.name) continue;
      for (const from of Array.isArray(t.from) ? t.from : [t.from ?? null]) {
        edges.push({ from, to: t.to, label: useCase.title, actor: useCase.data.actor ?? "?", main: t.main === true, when: t.when, planned: useCase.planned, kind: "usecase" });
      }
    }
  }
  for (const t of state.data.timed ?? []) edges.push({ from: t.from, to: t.to, label: t.when, actor: "Sistem", main: false, planned: false, kind: "timed" });
  edges.forEach((e, i) => { e.n = i + 1; });
  return edges;
}

/** Columns follow the shortest distance from a birth, so the flow reads left to right. */
function layout(state, edges) {
  const names = state.members.map((m) => m.name);
  const rank = new Map();
  const queue = [];
  for (const e of edges) if (e.from === null && !rank.has(e.to)) { rank.set(e.to, 0); queue.push(e.to); }
  if (queue.length === 0 && names.length > 0) { rank.set(names[0], 0); queue.push(names[0]); }
  while (queue.length > 0) {
    const at = queue.shift();
    for (const e of edges) if (e.from === at && !rank.has(e.to)) { rank.set(e.to, rank.get(at) + 1); queue.push(e.to); }
  }
  let widest = Math.max(0, ...rank.values());
  for (const n of names) if (!rank.has(n)) rank.set(n, ++widest);
  const rows = new Map();
  const pos = new Map();
  for (const n of names) {
    const r = rank.get(n);
    const row = rows.get(r) ?? 0;
    rows.set(r, row + 1);
    pos.set(n, { x: PAD + r * (W + GAP_X) + W / 2, y: PAD + 30 + row * GAP_Y + H / 2 });
  }
  return pos;
}

function clip(from, to) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const t = Math.min(dx === 0 ? Infinity : (W / 2 + 2) / Math.abs(dx), dy === 0 ? Infinity : (H / 2 + 2) / Math.abs(dy));
  return { x: from.x + dx * t, y: from.y + dy * t };
}

const badge = (n, x, y) => `<g class="badge"><circle cx="${x}" cy="${y}" r="11"/><text x="${x}" y="${y + 4}" text-anchor="middle">${n}</text></g>`;

function drawEdge(edge, index, count, pos) {
  const cls = `edge ${edge.kind === "timed" ? "timed" : ""} ${edge.planned ? "planned" : ""} ${edge.main ? "main" : ""}`;
  if (edge.from === null) {
    const to = pos.get(edge.to);
    const sx = to.x - W / 2 - 46, ex = to.x - W / 2 - 2;
    return `<g class="${cls}"><circle cx="${sx - 6}" cy="${to.y}" r="5" class="birth"/><path d="M${sx},${to.y} L${ex},${to.y}" marker-end="url(#arrow)"/>${badge(edge.n, (sx + ex) / 2, to.y - 18)}</g>`;
  }
  const a = pos.get(edge.from), b = pos.get(edge.to);
  if (edge.from === edge.to) {
    const top = a.y - H / 2, lift = 40 + index * 22;
    return `<g class="${cls}"><path d="M${a.x - 28},${top} C${a.x - 28},${top - lift} ${a.x + 28},${top - lift} ${a.x + 28},${top}" marker-end="url(#arrow)"/>${badge(edge.n, a.x, top - lift * 0.75 - 4)}</g>`;
  }
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const off = (index - (count - 1) / 2) * 46 + (count === 1 ? 0 : 0);
  const mx = (a.x + b.x) / 2 + nx * off, my = (a.y + b.y) / 2 + ny * off;
  const p1 = clip(a, { x: mx, y: my }), p2 = clip(b, { x: mx, y: my });
  const lx = (p1.x + 2 * mx + p2.x) / 4, ly = (p1.y + 2 * my + p2.y) / 4;
  return `<g class="${cls}"><path d="M${p1.x},${p1.y} Q${mx},${my} ${p2.x},${p2.y}" marker-end="url(#arrow)"/>${badge(edge.n, lx, ly)}</g>`;
}

const label = (state, name) => state.members.find((m) => m.name === name)?.title || name;

function page(state) {
  const edges = edgesOf(state);
  const names = new Set(state.members.map((m) => m.name));
  for (const e of edges) for (const n of [e.from, e.to]) if (n !== null && !names.has(n)) warnings.push(`${state.name}: transisi menyebut keadaan "${n}" yang tidak ada di tipe`);
  for (const m of state.members) if (m.title === "") warnings.push(`${state.name}.${m.name}: anggota tanpa judul (baris pertama JSDoc)`);
  const pos = layout(state, edges.filter((e) => names.has(e.to) && (e.from === null || names.has(e.from))));
  const groups = new Map();
  edges.forEach((e) => { const key = `${e.from}>${e.to}`; groups.set(key, [...(groups.get(key) ?? []), e]); });
  const svgEdges = [...groups.values()].flatMap((list) => list.map((e, i) => (pos.has(e.to) && (e.from === null || pos.has(e.from)) ? drawEdge(e, i, list.length, pos) : "")));
  const nodes = state.members.map((m) => {
    const p = pos.get(m.name);
    const incoming = edges.some((e) => e.to === m.name && e.from !== m.name), outgoing = edges.some((e) => e.from === m.name && e.to !== m.name);
    return `<g class="node"><rect x="${p.x - W / 2}" y="${p.y - H / 2}" width="${W}" height="${H}" rx="10"/><text x="${p.x}" y="${p.y - 2}" text-anchor="middle" class="title">${esc(m.title || m.name)}</text><text x="${p.x}" y="${p.y + 16}" text-anchor="middle" class="id">${esc(m.name)}${!incoming && !edges.some((e) => e.to === m.name) ? " · tidak pernah dicapai" : !outgoing && m.name !== "Returned" ? "" : ""}</text></g>`;
  });
  const maxX = Math.max(...[...pos.values()].map((p) => p.x)) + W / 2 + PAD, maxY = Math.max(...[...pos.values()].map((p) => p.y)) + H / 2 + PAD;
  const notes = state.members.filter((m) => m.description !== "").map((m) => `<dt>${esc(m.title)}</dt><dd>${esc(m.description)}</dd>`).join("");
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(state.title)}</title><style>
:root{--bg:#fafaf8;--fg:#1d2733;--muted:#68717d;--node:#fff;--line:#c8cdd4;--accent:#1f6feb;--timed:#b45309;--plan:#8a8f98}
@media (prefers-color-scheme:dark){:root{--bg:#14171c;--fg:#e6e9ee;--muted:#98a1ad;--node:#1c2129;--line:#3a4250;--accent:#6aa2ff;--timed:#f0a85c;--plan:#7a828d}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}main{max-width:1200px;margin:0 auto;padding:24px 16px}
h1{font-size:22px;margin:0 0 4px}p.sub{color:var(--muted);margin:0 0 20px}.canvas{overflow-x:auto;border:1px solid var(--line);border-radius:12px;background:var(--node)}
svg text{fill:var(--fg);font:12px system-ui,sans-serif}.node rect{fill:var(--node);stroke:var(--fg);stroke-width:1.4}.node .title{font-size:14px;font-weight:600}.node .id{fill:var(--muted);font-size:11px}
.edge path{fill:none;stroke:var(--line);stroke-width:1.6}.edge.main path{stroke:var(--accent);stroke-width:2.4}
.edge.timed path{stroke:var(--timed);stroke-dasharray:6 4}.edge.planned path{stroke:var(--plan);stroke-dasharray:2 4}
.badge circle{fill:var(--node);stroke:currentColor}.badge text{font-size:11px;font-weight:700}.edge.main .badge{color:var(--accent)}.edge.timed .badge{color:var(--timed)}.edge.planned .badge{color:var(--plan)}.edge .badge{color:var(--muted)}.badge text{fill:currentColor}.birth{fill:var(--fg)}table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}th{color:var(--muted);font-weight:600}.legend{display:flex;flex-wrap:wrap;gap:16px;color:var(--muted);font-size:13px;margin:16px 0}.legend b{color:var(--fg)}
dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 16px}dt{font-weight:600}dd{margin:0;color:var(--muted)}.warn{color:var(--timed)}
</style></head><body><main><h1>${esc(state.title)}</h1><p class="sub">${esc(state.description)} · milik <b>${esc(state.data.entity ?? "?")}</b> · dibaca dari <code>${esc(state.file)}</code></p>
<div class="canvas"><svg viewBox="0 0 ${maxX} ${maxY}" width="${maxX}" height="${maxY}" role="img" aria-label="${esc(state.title)}"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>${svgEdges.join("")}${nodes.join("")}</svg></div>
<div class="legend"><span><b style="color:var(--accent)">━</b> jalur utama</span><span>━ transisi lain</span><span><b style="color:var(--timed)">╍</b> karena waktu (Sistem)</span><span><b style="color:var(--plan)">┈</b> belum dibangun</span></div>
<h2>Transisi</h2><table><thead><tr><th>#</th><th>Dari</th><th>Ke</th><th>Aktor</th><th>Use case atau sebab</th></tr></thead><tbody>${edges.map((e) => `<tr><td>${e.n}</td><td>${esc(e.from === null ? "(lahir)" : label(state, e.from))}</td><td>${esc(label(state, e.to))}</td><td>${esc(e.actor)}</td><td>${esc(e.label)}${e.planned ? " <i>(belum dibangun)</i>" : ""}${e.kind === "usecase" && e.main ? " · jalur utama" : ""}</td></tr>`).join("")}</tbody></table>
<h2>Keterangan keadaan</h2><dl>${notes}</dl>${warnings.length ? `<h2 class="warn">Peringatan</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</main></body></html>`;
}

mkdirSync(outDir, { recursive: true });
for (const state of app.states) {
  const file = `${outDir}/${state.name}.html`;
  writeFileSync(file, page(state));
  console.log(`${file}: ${state.members.length} keadaan, ${edgesOf(state).length} transisi`);
}
for (const w of warnings) console.log(`PERINGATAN ${w}`);
