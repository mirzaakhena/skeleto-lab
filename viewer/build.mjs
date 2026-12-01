// Builds every view and the index that links them. Usage: node viewer/build.mjs <src dir> <out dir>
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { actorLabel, actorsOf, readApp, readMarkers } from "./read.mjs";
import { baseCss } from "./style.mjs";
import { navBar } from "./nav.mjs";

const [root = "src", outDir = "viewer/out"] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
for (const view of ["state-map", "entity-view", "sequence-view", "queue-view"]) {
  execFileSync("node", [new URL(`./${view}.mjs`, import.meta.url).pathname, root, outDir], { stdio: "inherit" });
}

const app = readApp(root);
const { markers } = readMarkers(root);
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const count = (kinds) => markers.filter((m) => kinds.includes(m.kind)).length;
const waiting = count(["Gap", "Assumption", "Recommendation"]);
const { counts, warnings: actorWarnings } = actorsOf(app.useCases);
const actors = [...counts.keys()].sort();

const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Viewer</title><style>${baseCss}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px}.card{display:block;border:1px solid var(--line);border-radius:12px;padding:14px 16px;background:var(--node);color:inherit;text-decoration:none}.card:hover{border-color:var(--accent)}.card b{display:block;font-size:16px}.card span{color:var(--muted);font-size:13px}.hot{border-color:var(--timed)}a{color:var(--accent)}.muted{color:var(--muted)}ul.plain{margin:4px 0 12px;padding-left:20px}
</style></head><body>${navBar(root, app, "index")}<main><h1>Viewer</h1><p class="sub">Semua tampilan dibaca dari kode. ${app.entities.length} entity, ${app.states.length} keadaan, ${app.useCases.length} use case, ${app.gateways.length} gateway.</p>
<h2>Tampilan</h2><div class="grid">
<a class="card ${waiting ? "hot" : ""}" href="queue.html"><b>Antrean menunggu pemilik</b><span>${waiting} menunggu · ${count(["Planned"])} kerangka · ${count(["Decision"])} keputusan</span></a>
<a class="card" href="entities.html"><b>Entity</b><span>${app.entities.map((e) => esc(e.title || e.name)).join(", ")}</span></a>
<a class="card" href="sequence.html"><b>Sequence use case</b><span>${app.useCases.length} use case</span></a>
${app.states.map((s) => `<a class="card" href="${esc(s.name)}.html"><b>${esc(s.title)}</b><span>keadaan milik ${esc(s.data.entity ?? "?")} · ${s.members.length} keadaan</span></a>`).join("")}
</div>
<h2>Use case per aktor</h2>${actors.map((a) => `<h3>${esc(actorLabel(a))} <span class="muted">${counts.get(a)}</span></h3><ul class="plain">${app.useCases.filter((u) => u.data.actor === a).map((u) => `<li><a href="sequence.html#${esc(u.name)}">${esc(u.title)}</a>${u.planned ? ' <span class="muted">(belum dibangun)</span>' : ""}</li>`).join("")}</ul>`).join("")}
${actorWarnings.length ? `<h2 class="warn">Peringatan aktor</h2><ul>${actorWarnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</main></body></html>`;
writeFileSync(`${outDir}/index.html`, html);
console.log(`${outDir}/index.html`);
