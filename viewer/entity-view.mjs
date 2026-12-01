// View 2: the entities of the app, their fields, the relations between them (@Ref), the rules they keep (invariants), and the states they own.
import { readApp } from "./read.mjs";
import { baseCss } from "./style.mjs";
import { mkdirSync, writeFileSync } from "node:fs";

const [root = "src", outDir = "viewer/out"] = process.argv.slice(2);
const app = readApp(root);
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const warnings = [];
const W = 220, GAP = 130, PAD = 40;

const byName = new Map(app.entities.map((e) => [e.name, e]));
const relations = [];
for (const entity of app.entities) {
  if (entity.title === "") warnings.push(`${entity.name}: entity tanpa judul (baris pertama JSDoc)`);
  for (const field of entity.fields) {
    if (field.title === "") warnings.push(`${entity.name}.${field.name}: field tanpa judul`);
    if (field.ref === undefined) continue;
    const target = field.ref.entity;
    if (!byName.has(target)) warnings.push(`${entity.name}.${field.name}: @Ref menunjuk entity "${target}" yang tidak ada`);
    else relations.push({ from: entity.name, to: target, field: field.name });
  }
}
for (const state of app.states) if (!byName.has(state.data.entity)) warnings.push(`${state.name}: @State menyebut entity "${state.data.entity}" yang tidak ada`);

/** The entity with most outgoing relations sits in the middle, so arrows stay short and rarely cross. */
function order() {
  const degree = (name) => relations.filter((r) => r.from === name).length;
  const sorted = [...app.entities].sort((a, b) => degree(b.name) - degree(a.name));
  const out = [];
  sorted.forEach((entity, i) => (i % 2 === 0 ? out.push(entity) : out.unshift(entity)));
  return out;
}

const ROW = 22, HEAD = 46;
const boxHeight = (entity) => HEAD + Math.max(1, entity.fields.length) * ROW + 8;

/** ER-style boxes: the fields are listed in the box, and a relation leaves from the row of its @Ref field. */
function diagram() {
  const list = order();
  const pos = new Map(list.map((e, i) => [e.name, { x: PAD + i * (W + GAP) + W / 2, top: PAD, h: boxHeight(e), entity: e }]));
  const arrows = relations.map((r) => {
    const a = pos.get(r.from), b = pos.get(r.to);
    const row = a.entity.fields.findIndex((f) => f.name === r.field);
    const dir = b.x > a.x ? 1 : -1;
    const y1 = a.top + HEAD + row * ROW + ROW / 2, y2 = b.top + HEAD / 2;
    const x1 = a.x + dir * (W / 2), x2 = b.x - dir * (W / 2 + 3);
    const mx = (x1 + x2) / 2;
    return `<g class="edge"><path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" marker-end="url(#arrow)"/><circle cx="${x1}" cy="${y1}" r="3.5" class="dot"/></g>`;
  });
  const boxes = list.map((e) => {
    const p = pos.get(e.name), left = p.x - W / 2;
    const rows = e.fields.map((f, i) => {
      const y = p.top + HEAD + i * ROW + ROW / 2 + 4;
      return `<text x="${left + 12}" y="${y}" class="field ${f.ref ? "ref" : ""}">${esc(f.name)}${f.optional ? "?" : ""}</text><text x="${left + W - 12}" y="${y}" text-anchor="end" class="type">${esc(f.type)}</text>`;
    }).join("");
    return `<g class="node"><rect x="${left}" y="${p.top}" width="${W}" height="${p.h}" rx="10"/><text x="${p.x}" y="${p.top + 20}" text-anchor="middle" class="title">${esc(e.title || e.name)}</text><text x="${p.x}" y="${p.top + 35}" text-anchor="middle" class="id">${esc(e.name)}</text><line x1="${left}" y1="${p.top + HEAD - 2}" x2="${left + W}" y2="${p.top + HEAD - 2}" class="sep"/>${rows}</g>`;
  });
  const width = PAD * 2 + list.length * W + (list.length - 1) * GAP, height = PAD * 2 + Math.max(...list.map(boxHeight));
  return `<div class="canvas"><svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Relasi antar entity"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>${arrows.join("")}${boxes.join("")}</svg></div>`;
}

function card(entity) {
  const refsIn = relations.filter((r) => r.to === entity.name);
  const owned = app.states.filter((s) => s.data.entity === entity.name);
  const rows = entity.fields.map((f) => {
    const link = f.ref && byName.has(f.ref.entity) ? ` → <a href="#${esc(f.ref.entity)}">${esc(byName.get(f.ref.entity).title || f.ref.entity)}</a>` : "";
    return `<tr><td><code>${esc(f.name)}${f.optional ? "?" : ""}</code></td><td><code>${esc(f.type)}</code></td><td>${esc(f.title)}${link}${f.description ? `<br><span class="muted">${esc(f.description)}</span>` : ""}</td></tr>`;
  }).join("");
  const rules = (entity.data.invariants ?? []).map((rule) => `<li>${esc(rule)}</li>`).join("");
  const states = owned.map((s) => `<li><a href="${esc(s.name)}.html">${esc(s.title)}</a> <span class="muted">(${esc(s.members.map((m) => m.title || m.name).join(", "))})</span></li>`).join("");
  const usedBy = refsIn.map((r) => `<li>${esc(byName.get(r.from).title || r.from)} lewat <code>${esc(r.field)}</code></li>`).join("");
  return `<section id="${esc(entity.name)}"><h2>${esc(entity.title || entity.name)} <span class="muted id">${esc(entity.name)}</span></h2><p class="sub">${esc(entity.description)} <span class="muted">· <code>${esc(entity.file)}</code></span></p>
<table><thead><tr><th>Field</th><th>Tipe</th><th>Arti</th></tr></thead><tbody>${rows}</tbody></table>
${rules ? `<h3>Aturan yang dijaga</h3><ul>${rules}</ul>` : ""}${states ? `<h3>Keadaan</h3><ul>${states}</ul>` : ""}${usedBy ? `<h3>Dirujuk oleh</h3><ul>${usedBy}</ul>` : ""}</section>`;
}

const css = `${baseCss}svg text{fill:var(--fg);font:12px system-ui,sans-serif}.node rect{fill:var(--node);stroke:var(--fg);stroke-width:1.4}.node .title{font-size:14px;font-weight:600}.node .id{fill:var(--muted);font-size:11px}
.edge path{fill:none;stroke:var(--accent);stroke-width:1.8}.edge .dot{fill:var(--accent)}.node .sep{stroke:var(--line)}.node .field{font:12px ui-monospace,monospace}.node .field.ref{fill:var(--accent);font-weight:700}.node .type{font:11px ui-monospace,monospace;fill:var(--muted)}.muted{color:var(--muted)}h2 .id{font-size:13px;font-weight:400}h3{font-size:15px;margin:16px 0 4px}a{color:var(--accent)}section{margin-top:12px}`;
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Entity</title><style>${css}</style></head><body><main><h1>Entity</h1><p class="sub">${app.entities.length} entity dan relasinya, dibaca dari kode.</p>${diagram()}${app.entities.map(card).join("")}${warnings.length ? `<h2 class="warn">Peringatan</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</main></body></html>`;
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/entities.html`, html);
console.log(`${outDir}/entities.html: ${app.entities.length} entity, ${relations.length} relasi`);
for (const w of warnings) console.log(`PERINGATAN ${w}`);
