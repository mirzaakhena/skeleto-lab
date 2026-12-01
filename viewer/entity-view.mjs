// View 2: the entities of the app, their fields, the relations between them (@Ref), the rules they keep (invariants), and the states they own.
import { readApp } from "./read.mjs";
import { baseCss, wireCss, focusScript, panZoomScript, pickBar, pickCss, pickScript } from "./style.mjs";
import { navBar } from "./nav.mjs";
import { readFileSync } from "node:fs";
import { renderDiagram } from "./diagram.mjs";
import { mkdirSync, writeFileSync } from "node:fs";

const [root = "src", outDir = "viewer/out"] = process.argv.slice(2);
const app = readApp(root);
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const warnings = [];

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
const errors = [];
const seenTypes = new Map();
for (const v of app.valueTypes) {
  if (seenTypes.has(v.name)) errors.push(`tipe nilai ${v.name} ada di dua tempat: ${seenTypes.get(v.name)} dan ${v.file}`); else seenTypes.set(v.name, v.file);
  if (v.title === "") warnings.push(`${v.name}: tipe nilai tanpa judul (baris pertama JSDoc)`);
  for (const m of v.members) if (m.title === "") warnings.push(`${v.name}.${m.name}: nilai tanpa judul`);
}
for (const entity of app.entities) for (const f of entity.fields) if (f.inlineLiterals) errors.push(`${entity.name}.${f.name}: gabungan nilai literal (${f.type}) harus diberi nama sebagai tipe sendiri, lalu dipakai di field`);
for (const state of app.states) if (!byName.has(state.data.entity)) warnings.push(`${state.name}: @State menyebut entity "${state.data.entity}" yang tidak ada`);

function valueTypesSection() {
  if (app.valueTypes.length === 0) return "";
  const users = (name) => app.entities.flatMap((e) => e.fields.filter((f) => f.type === name).map((f) => `${esc(e.title || e.name)}.<code>${esc(f.name)}</code>`)).join(", ") || '<span class="muted">tidak dipakai</span>';
  const rows = app.valueTypes.map((v) => `<tr id="vt-${esc(v.name)}"><td><b>${esc(v.title || v.name)}</b><br><code>${esc(v.name)}</code></td><td>${v.members.map((m) => `<code>${esc(m.name)}</code> ${esc(m.title)}${m.description ? ` <span class="muted">· ${esc(m.description)}</span>` : ""}`).join("<br>")}</td><td>${users(v.name)}</td></tr>`).join("");
  return `<h2>Tipe nilai</h2><p class="sub">Himpunan nilai yang boleh dipegang sebuah field.</p><table><thead><tr><th>Tipe</th><th>Nilai</th><th>Dipakai oleh</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function card(entity) {
  const refsIn = relations.filter((r) => r.to === entity.name);
  const owned = app.states.filter((s) => s.data.entity === entity.name);
  const rows = entity.fields.map((f) => {
    const link = f.ref && byName.has(f.ref.entity) ? ` → <a href="#${esc(f.ref.entity)}">${esc(byName.get(f.ref.entity).title || f.ref.entity)}</a>` : "";
    return `<tr><td><code>${esc(f.name)}${f.optional ? "?" : ""}</code></td><td><code>${valueTypeByName.has(f.type) ? `<a href="#vt-${esc(f.type)}">${esc(f.type)}</a>` : esc(f.type)}</code></td><td>${esc(f.title)}${link}${f.description ? `<br><span class="muted">${esc(f.description)}</span>` : ""}</td></tr>`;
  }).join("");
  const rules = (entity.data.invariants ?? []).map((rule) => `<li>${esc(rule)}</li>`).join("");
  const states = owned.map((s) => `<li><a href="${esc(s.name)}.html">${esc(s.title)}</a> <span class="muted">(${esc(s.members.map((m) => m.title || m.name).join(", "))})</span></li>`).join("");
  const usedBy = refsIn.map((r) => `<li>${esc(byName.get(r.from).title || r.from)} lewat <code>${esc(r.field)}</code></li>`).join("");
  return `<section id="${esc(entity.name)}" data-pick data-title="${esc(entity.title || entity.name)}"><h2>${esc(entity.title || entity.name)} <span class="muted id">${esc(entity.name)}</span></h2><p class="sub">${esc(entity.description)} <span class="muted">· <code>${esc(entity.file)}</code></span></p>
<table><thead><tr><th>Field</th><th>Tipe</th><th>Arti</th></tr></thead><tbody>${rows}</tbody></table>
${rules ? `<h3>Aturan yang dijaga</h3><ul>${rules}</ul>` : ""}${states ? `<h3>Keadaan</h3><ul>${states}</ul>` : ""}${usedBy ? `<h3>Dirujuk oleh</h3><ul>${usedBy}</ul>` : ""}</section>`;
}

const FOLD_ABOVE = 10; // a box with more fields than this starts folded
const valueTypeByName = new Map(app.valueTypes.map((v) => [v.name, v]));
const slim = app.entities.map((e) => ({ name: e.name, title: e.title, fields: e.fields.map((f) => ({ name: f.name, type: f.type, optional: f.optional, ref: f.ref !== undefined, values: valueTypeByName.get(f.type)?.members.map((m) => m.title || m.name) })) }));
const source = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8").replace(/^import .*$/gm, "").replace(/^export function/gm, "function");
const renderSource = `${source("wires.mjs")}\n${source("diagram.mjs")}`;
const initial = app.entities.filter((e) => e.fields.length > FOLD_ABOVE).map((e) => e.name);
const controls = `<p class="tools"><button data-all="open">Buka semua</button> <button data-all="fold">Lipat semua</button> <span class="muted">Klik judul entity untuk melipat atau membuka, klik isinya untuk membuka kartunya · seret untuk menggeser, +/− atau cubit untuk zoom.</span></p><div class="canvas" id="diagram"><div class="stage" id="stage"></div></div>
<script>${renderSource}
const entities = ${JSON.stringify(slim).replace(/</g, "\\u003c")}, relations = ${JSON.stringify(relations)};
let folded = ${JSON.stringify(initial)};
const canvas = document.getElementById("diagram");
const stage = document.getElementById("stage");
const draw = () => { stage.innerHTML = renderDiagram(entities, relations, folded); };
canvas.addEventListener("click", (event) => {
  const body = event.target.closest(".snode"); if (body !== null && event.target.closest(".head") === null && window.pickSection) { window.pickSection(body.dataset.key); return; } if (event.target.closest(".head") === null) return; const node = event.target.closest(".snode"); if (node === null) return; const name = node.dataset.key; folded = folded.includes(name) ? folded.filter((n) => n !== name) : [...folded, name]; draw(); });
document.querySelectorAll("[data-all]").forEach((b) => b.addEventListener("click", () => { folded = b.dataset.all === "fold" ? entities.map((e) => e.name) : []; draw(); }));
draw();
${focusScript}
${panZoomScript}
</script>`;

const css = `${baseCss}${wireCss}${pickCss}.snode .title{font:700 14px system-ui,sans-serif;text-anchor:middle}.snode .id{fill:var(--muted);font-size:11px}.snode .sep{stroke:var(--line)}.snode .field{font:12px ui-monospace,monospace}.snode .field.ref{fill:var(--k-use);font-weight:700}.snode .type{font:11px ui-monospace,monospace;fill:var(--muted)}.snode .fold{fill:var(--muted);font-size:13px}.snode .head{cursor:pointer}.snode .hit{fill:transparent;stroke:none}
.muted{color:var(--muted)}.tools{margin:0 0 8px}button{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:8px;padding:3px 12px;cursor:pointer}h2 .id{font-size:13px;font-weight:400}h3{font-size:15px;margin:16px 0 4px}a{color:var(--accent)}section{margin-top:12px}`;
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Entity</title><style>${css}</style></head><body>${navBar(root, app, "entities")}<main><h1>Entity</h1><p class="sub">${app.entities.length} entity dan relasinya, dibaca dari kode.</p>${controls}${pickBar}${app.entities.map(card).join("")}${valueTypesSection()}${errors.length ? `<h2 class="warn">Kesalahan</h2><ul>${errors.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}${warnings.length ? `<h2 class="warn">Peringatan</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}<script>${pickScript}</script></main></body></html>`;
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/entities.html`, html);
console.log(`${outDir}/entities.html: ${app.entities.length} entity, ${relations.length} relasi`);
for (const w of errors) console.log(`KESALAHAN ${w}`);
for (const w of warnings) console.log(`PERINGATAN ${w}`);
