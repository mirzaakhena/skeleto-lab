// View 1: the state map of one @State type, drawn from the code alone: members, use case transitions, and timed transitions.
// Layout and wiring are in wires.mjs (ported from scenario-explorer); this file turns the code's data into that model.
import { readApp, actorLabel } from "./read.mjs";
import { baseCss, wireCss, focusScript, panZoomScript } from "./style.mjs";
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

/**
 * The phases a @State declares (`"phases": [{"title", "members": [...]}]`), as a lookup from member to column index.
 * Mistakes are reported, and the members they leave out go to a last column, so the diagram still draws.
 */
function phasesOf(state) {
  const declared = state.data.phases;
  if (declared === undefined) return undefined;
  if (!Array.isArray(declared)) { warnings.push(`${state.name}: phases harus berupa daftar {"title", "members"}`); return undefined; }
  const index = new Map(), titles = [];
  declared.forEach((phase, i) => {
    titles.push(String(phase?.title ?? ""));
    if (typeof phase?.title !== "string" || phase.title === "") warnings.push(`${state.name}: fase ke-${i + 1} tanpa title`);
    for (const m of Array.isArray(phase?.members) ? phase.members : []) {
      if (!state.members.some((x) => x.name === m)) warnings.push(`${state.name}: fase "${phase.title}" menyebut anggota "${m}" yang tidak ada`);
      else if (index.has(m)) warnings.push(`${state.name}: anggota "${m}" ada di lebih dari satu fase`);
      else index.set(m, i);
    }
  });
  for (const m of state.members) if (!index.has(m.name)) { warnings.push(`${state.name}: anggota "${m.name}" belum masuk fase mana pun`); index.set(m.name, titles.length); }
  return { indexOf: (name) => index.get(name), titles };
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
  // Declared phases are the columns; without them a column is the distance from the start.
  const phases = phasesOf(state);
  if (phases !== undefined) for (const name of orderNames) depth.set(name, phases.indexOf(name));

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
  const columns = Array.from({ length: last + 1 }, (_, i) => ({ title: phases !== undefined ? phases.titles[i] ?? "Lainnya" : nodes.filter((n) => n.col === i).map((n) => n.title).join(" / ") }));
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
  const css = `${baseCss}${wireCss}
.legend{display:flex;flex-wrap:wrap;gap:16px;color:var(--muted);font-size:13px;margin:16px 0}.legend i{display:inline-block;width:22px;border-top:3px solid;vertical-align:middle;margin-right:6px}
.muted{color:var(--muted)}`;
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(state.title)}</title><style>${css}</style></head><body><main><h1>${esc(state.title)}</h1><p class="sub">${esc(state.description)} · milik <b>${esc(state.data.entity ?? "?")}</b> · dibaca dari <code>${esc(state.file)}</code></p>
<div class="canvas"><div class="stage">${svg}</div></div>
<div class="legend"><span><i style="color:var(--k-main)"></i>jalur utama</span><span><i style="color:var(--k-use)"></i>transisi lain</span><span><i style="color:var(--k-timed);border-top-style:dashed"></i>karena waktu (Sistem)</span><span><i style="color:var(--k-planned);border-top-style:dotted"></i>belum dibangun</span><span>angka pada garis = nomor di tabel · arahkan kursor ke keadaan untuk menyorot jalurnya · seret untuk menggeser, +/− atau cubit untuk zoom</span></div>
<h2>Transisi</h2><table><thead><tr><th>#</th><th>Dari</th><th>Ke</th><th>Aktor</th><th>Use case atau sebab</th></tr></thead><tbody>${rows}</tbody></table>
<h2>Keterangan keadaan</h2><dl>${notes}</dl>${warnings.length ? `<h2 class="warn">Peringatan</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}<script>${focusScript}${panZoomScript}</script></main></body></html>`;
}

mkdirSync(outDir, { recursive: true });
for (const state of app.states) {
  const html = page(state);
  if (html === "") continue;
  writeFileSync(`${outDir}/${state.name}.html`, html);
  console.log(`${outDir}/${state.name}.html: ${state.members.length} keadaan, ${transitionsOf(state).length} transisi`);
}
for (const w of warnings) console.log(`PERINGATAN ${w}`);
