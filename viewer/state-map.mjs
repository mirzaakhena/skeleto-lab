// View 1: the state map of one @State type, drawn from the code alone: members, use case transitions, and timed transitions.
// Layout and wiring are in wires.mjs (ported from scenario-explorer); this file turns the code's data into that model.
import { readApp, actorLabel } from "./read.mjs";
import { baseCss } from "./style.mjs";
import { renderStateDiagram } from "./wires.mjs";
import { mkdirSync, writeFileSync } from "node:fs";

const [root = "src", outDir = "viewer/out"] = process.argv.slice(2);
const app = readApp(root);
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const warnings = [];
const RANK = { main: 3, use: 2, timed: 1, planned: 0 };

/** Transitions of one state type: from use cases and timed ones. `from: null` is a birth. */
function transitionsOf(state) {
  const list = [];
  for (const useCase of app.useCases) {
    for (const t of useCase.data.transitions ?? []) {
      if (t.state !== state.name) continue;
      for (const from of Array.isArray(t.from) ? t.from : [t.from ?? null]) {
        list.push({ from, to: t.to, label: useCase.title, actor: actorLabel(useCase.data.actor), kind: useCase.planned ? "planned" : t.main === true ? "main" : "use", planned: useCase.planned, main: t.main === true, timed: false });
      }
    }
  }
  for (const t of state.data.timed ?? []) list.push({ from: t.from, to: t.to, label: t.when, actor: "Sistem", kind: "timed", planned: false, main: false, timed: true });
  return list;
}

/** The model for the diagram: boxes in discovery order, one wire per pair of different states, and a number on each wire. */
function modelOf(state, transitions) {
  const names = new Set(state.members.map((m) => m.name));
  const usable = transitions.filter((t) => names.has(t.to) && (t.from === null || names.has(t.from)));
  const depth = new Map(), queue = [];
  for (const t of usable) if (t.from === null && !depth.has(t.to)) { depth.set(t.to, 0); queue.push(t.to); }
  if (queue.length === 0 && state.members.length > 0) { depth.set(state.members[0].name, 0); queue.push(state.members[0].name); }
  const found = [...queue];
  while (queue.length > 0) {
    const at = queue.shift();
    for (const t of usable) if (t.from === at && !depth.has(t.to)) { depth.set(t.to, depth.get(at) + 1); queue.push(t.to); found.push(t.to); }
  }
  const widest = Math.max(0, ...depth.values());
  const unseen = state.members.map((m) => m.name).filter((n) => !depth.has(n));
  unseen.forEach((n) => depth.set(n, widest + 1));
  const orderNames = [...found, ...unseen];

  const wires = new Map(), loops = {}, births = new Set(), incoming = new Set();
  for (const t of usable) {
    incoming.add(t.to);
    if (t.from === null) { births.add(t.to); continue; }
    if (t.from === t.to) { loops[t.from] = (loops[t.from] ?? 0) + 1; continue; }
    const key = `${t.from}>${t.to}`;
    const w = wires.get(key) ?? { from: t.from, to: t.to, kind: t.kind, labels: [] };
    w.labels.push(`${t.actor}: ${t.label}`);
    if (RANK[t.kind] > RANK[w.kind]) w.kind = t.kind;
    wires.set(key, w);
  }
  [...wires.values()].forEach((w, i) => { w.no = i + 1; });
  const title = (name) => state.members.find((m) => m.name === name)?.title || name;
  const nodes = orderNames.map((name) => ({
    key: name, title: title(name), sub: name, col: depth.get(name),
    badges: [...(births.has(name) ? [{ text: "mulai", cls: "start" }] : []), ...(loops[name] ? [{ text: `↺ ${loops[name]}`, cls: "loop" }] : []), ...(!incoming.has(name) ? [{ text: "tidak dicapai", cls: "warn" }] : [])],
  }));
  const last = Math.max(...nodes.map((n) => n.col));
  const columns = Array.from({ length: last + 1 }, (_, i) => ({ title: nodes.filter((n) => n.col === i).map((n) => n.title).join(" / ") }));
  return { nodes, edges: [...wires.values()], columns, wireNo: (t) => (t.from === null ? "mulai" : t.from === t.to ? "↺" : wires.get(`${t.from}>${t.to}`)?.no ?? ""), usable };
}

const label = (state, name) => state.members.find((m) => m.name === name)?.title || name;

function page(state) {
  const transitions = transitionsOf(state);
  const names = new Set(state.members.map((m) => m.name));
  for (const t of transitions) for (const n of [t.from, t.to]) if (n !== null && !names.has(n)) warnings.push(`${state.name}: transisi menyebut keadaan "${n}" yang tidak ada di tipe`);
  for (const m of state.members) if (m.title === "") warnings.push(`${state.name}.${m.name}: anggota tanpa judul (baris pertama JSDoc)`);
  const model = modelOf(state, transitions);
  if (model.nodes.length === 0) return "";
  for (const n of model.nodes) if (n.badges.some((b) => b.cls === "warn")) warnings.push(`${state.name}.${n.key}: tidak pernah dicapai oleh transisi mana pun`);
  const { svg } = renderStateDiagram(model);
  const rows = model.usable.map((t) => `<tr><td>${esc(model.wireNo(t))}</td><td>${esc(t.from === null ? "(lahir)" : label(state, t.from))}</td><td>${esc(label(state, t.to))}</td><td>${esc(t.actor)}</td><td>${esc(t.label)}${t.planned ? " <i>(belum dibangun)</i>" : ""}${t.main ? " · jalur utama" : ""}</td></tr>`).join("");
  const notes = state.members.filter((m) => m.description !== "").map((m) => `<dt>${esc(m.title)}</dt><dd>${esc(m.description)}</dd>`).join("");
  const css = `${baseCss}
:root{--paper:#f3efe6;--grid:#e4dfd3;--k-main:#5d9a3a;--k-use:#4a72b8;--k-timed:#b45309;--k-planned:#8a8f98}
@media (prefers-color-scheme:dark){:root{--paper:#1a1e25;--grid:#232831;--k-main:#8cc66a;--k-use:#7fa4e6;--k-timed:#f0a85c;--k-planned:#7a828d}}
.canvas{background-color:var(--paper);background-image:linear-gradient(var(--grid) 1px,transparent 1px),linear-gradient(90deg,var(--grid) 1px,transparent 1px);background-size:24px 24px}
svg text{fill:var(--fg);font:12px ui-monospace,SFMono-Regular,Menlo,monospace}.colhead{font-size:12px;font-weight:700;fill:var(--muted);text-transform:uppercase;letter-spacing:.03em}.colno{fill:var(--fg)}
.snode .shadow{fill:var(--fg)}.snode .box{fill:var(--node);stroke:var(--fg);stroke-width:1.6}.snode .nm{font-size:13px;font-weight:700}.snode .sb{fill:var(--muted);font-size:11px}
.bd rect{fill:var(--paper);stroke:var(--fg);stroke-width:1.2}.bd text{font-size:10.5px;font-weight:700}.bd.warn rect{stroke:var(--k-timed)}.bd.warn text{fill:var(--k-timed)}
.e .ins{fill:none;stroke:var(--paper);stroke-width:7;stroke-linecap:round}.e .wire{fill:none;stroke-width:2}
.k-main .wire{stroke:var(--k-main)}.k-use .wire{stroke:var(--k-use)}.k-timed .wire{stroke:var(--k-timed);stroke-dasharray:6 4}.k-planned .wire{stroke:var(--k-planned);stroke-dasharray:2 4}
.m-main{fill:var(--k-main)}.m-use{fill:var(--k-use)}.m-timed{fill:var(--k-timed)}.m-planned{fill:var(--k-planned)}
.e .no{fill:var(--node);stroke-width:1.5}.k-main .no{stroke:var(--k-main)}.k-use .no{stroke:var(--k-use)}.k-timed .no{stroke:var(--k-timed)}.k-planned .no{stroke:var(--k-planned)}.notext{font-size:10px;font-weight:800}
svg.focus .e{opacity:.13}svg.focus .e.on{opacity:1}svg.focus .snode{opacity:.45}svg.focus .snode.hot{opacity:1}
.legend{display:flex;flex-wrap:wrap;gap:16px;color:var(--muted);font-size:13px;margin:16px 0}.legend i{display:inline-block;width:22px;border-top:3px solid;vertical-align:middle;margin-right:6px}
.muted{color:var(--muted)}`;
  const script = `const svg = document.querySelector(".canvas svg");
svg.addEventListener("mouseover", (event) => {
  const node = event.target.closest(".snode"); svg.classList.toggle("focus", node !== null);
  svg.querySelectorAll(".hot").forEach((el) => el.classList.remove("hot")); svg.querySelectorAll(".e.on").forEach((el) => el.classList.remove("on"));
  if (node === null) return; const key = node.dataset.key; node.classList.add("hot");
  svg.querySelectorAll(".e").forEach((e) => { if (e.dataset.from !== key && e.dataset.to !== key) return; e.classList.add("on"); svg.querySelectorAll(".snode").forEach((n) => { if (n.dataset.key === e.dataset.from || n.dataset.key === e.dataset.to) n.classList.add("hot"); }); });
});
svg.addEventListener("mouseleave", () => { svg.classList.remove("focus"); svg.querySelectorAll(".hot,.on").forEach((el) => el.classList.remove("hot", "on")); });`;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(state.title)}</title><style>${css}</style></head><body><main><h1>${esc(state.title)}</h1><p class="sub">${esc(state.description)} · milik <b>${esc(state.data.entity ?? "?")}</b> · dibaca dari <code>${esc(state.file)}</code></p>
<div class="canvas">${svg}</div>
<div class="legend"><span><i style="color:var(--k-main)"></i>jalur utama</span><span><i style="color:var(--k-use)"></i>transisi lain</span><span><i style="color:var(--k-timed);border-top-style:dashed"></i>karena waktu (Sistem)</span><span><i style="color:var(--k-planned);border-top-style:dotted"></i>belum dibangun</span><span>angka pada garis = nomor di tabel · arahkan kursor ke keadaan untuk menyorot jalurnya</span></div>
<h2>Transisi</h2><table><thead><tr><th>#</th><th>Dari</th><th>Ke</th><th>Aktor</th><th>Use case atau sebab</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Keterangan keadaan</h2><dl>${notes}</dl>${warnings.length ? `<h2 class="warn">Peringatan</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}<script>${script}</script></main></body></html>`;
}

mkdirSync(outDir, { recursive: true });
for (const state of app.states) {
  const html = page(state);
  if (html === "") continue;
  writeFileSync(`${outDir}/${state.name}.html`, html);
  console.log(`${outDir}/${state.name}.html: ${state.members.length} keadaan, ${transitionsOf(state).length} transisi`);
}
for (const w of warnings) console.log(`PERINGATAN ${w}`);
