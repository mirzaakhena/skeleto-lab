// View 2: the entities of the app, their fields, the relations between them (@Ref), the rules they keep (invariants), and the states they own.
import { readApp } from "./read.mjs";
import { baseCss } from "./style.mjs";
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
for (const state of app.states) if (!byName.has(state.data.entity)) warnings.push(`${state.name}: @State menyebut entity "${state.data.entity}" yang tidak ada`);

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

const FOLD_ABOVE = 10; // a box with more fields than this starts folded
const slim = app.entities.map((e) => ({ name: e.name, title: e.title, fields: e.fields.map((f) => ({ name: f.name, type: f.type, optional: f.optional, ref: f.ref !== undefined })) }));
const renderSource = readFileSync(new URL("./diagram.mjs", import.meta.url), "utf8").replace("export function", "function");
const initial = app.entities.filter((e) => e.fields.length > FOLD_ABOVE).map((e) => e.name);
const controls = `<p class="tools"><button data-all="open">Buka semua</button> <button data-all="fold">Lipat semua</button> <span class="muted">Klik judul entity untuk melipat atau membuka.</span></p><div class="canvas" id="diagram"></div>
<script>${renderSource}
const entities = ${JSON.stringify(slim).replace(/</g, "\\u003c")}, relations = ${JSON.stringify(relations)};
let folded = ${JSON.stringify(initial)};
const canvas = document.getElementById("diagram");
const draw = () => { canvas.innerHTML = renderDiagram(entities, relations, folded); };
canvas.addEventListener("click", (event) => { const node = event.target.closest(".node"); if (node === null) return; const name = node.dataset.entity; folded = folded.includes(name) ? folded.filter((n) => n !== name) : [...folded, name]; draw(); });
document.querySelectorAll("[data-all]").forEach((b) => b.addEventListener("click", () => { folded = b.dataset.all === "fold" ? entities.map((e) => e.name) : []; draw(); }));
draw();
// Pointing at an entity lights up its relations and fades the rest, so crossing arrows can be followed.
canvas.addEventListener("mouseover", (event) => {
  const svg = canvas.querySelector("svg"); const node = event.target.closest(".node");
  svg.classList.toggle("focus", node !== null);
  svg.querySelectorAll(".edge").forEach((edge) => edge.classList.toggle("on", node !== null && (edge.dataset.from === node.dataset.entity || edge.dataset.to === node.dataset.entity)));
});
canvas.addEventListener("mouseleave", () => { const svg = canvas.querySelector("svg"); svg.classList.remove("focus"); svg.querySelectorAll(".edge.on").forEach((e) => e.classList.remove("on")); });
</script>`;

const css = `${baseCss}svg text{fill:var(--fg);font:12px system-ui,sans-serif}.node rect{fill:var(--node);stroke:var(--fg);stroke-width:1.4}.node .title{font-size:14px;font-weight:600}.node .id{fill:var(--muted);font-size:11px}
.edge path{fill:none;stroke:var(--accent);stroke-width:1.8}.edge .dot{fill:var(--accent)}svg.focus .edge{opacity:.12}svg.focus .edge.on{opacity:1}svg.focus .edge.on path{stroke-width:2.6}.node .sep{stroke:var(--line)}.node .field{font:12px ui-monospace,monospace}.node .field.ref{fill:var(--accent);font-weight:700}.node .type{font:11px ui-monospace,monospace;fill:var(--muted)}.muted{color:var(--muted)}.tools{margin:0 0 8px}button{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:8px;padding:3px 12px;cursor:pointer}.node .head{cursor:pointer}.node .hit{fill:transparent;stroke:none}.node .fold{fill:var(--muted);font-size:13px}h2 .id{font-size:13px;font-weight:400}h3{font-size:15px;margin:16px 0 4px}a{color:var(--accent)}section{margin-top:12px}`;
const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Entity</title><style>${css}</style></head><body><main><h1>Entity</h1><p class="sub">${app.entities.length} entity dan relasinya, dibaca dari kode.</p>${controls}${app.entities.map(card).join("")}${warnings.length ? `<h2 class="warn">Peringatan</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</main></body></html>`;
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/entities.html`, html);
console.log(`${outDir}/entities.html: ${app.entities.length} entity, ${relations.length} relasi`);
for (const w of warnings) console.log(`PERINGATAN ${w}`);
