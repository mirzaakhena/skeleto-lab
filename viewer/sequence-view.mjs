// View 4: the sequence of every use case: who calls it, which gateways it calls in the order they are written, and the state it leaves behind.
import { actorLabel, readApp, transitionsOf } from "./read.mjs";
import { baseCss } from "./style.mjs";
import { mkdirSync, writeFileSync } from "node:fs";

const [root = "src", outDir = "viewer/out"] = process.argv.slice(2);
const app = readApp(root);
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const warnings = [];
const COL = 260, PAD = 40, TOP = 24, BOX_H = 50, STEP = 44;

const gatewayOf = (useCase, param) => {
  const type = useCase.params.find((p) => p.name === param)?.type;
  const gateway = app.gateways.find((g) => g.returns === type);
  if (gateway === undefined) warnings.push(`${useCase.name}: parameter "${param}" (${type}) tidak cocok dengan @Gateway mana pun`);
  return gateway;
};

const derivedEffects = app.states.filter((st) => st.data.derivedFrom !== undefined).flatMap((st) => transitionsOf(app, st).list.filter((t) => t.useCase !== undefined).map((t) => ({ ...t, state: st.name })));
const outcome = (useCase) => [
  ...(useCase.data.transitions ?? []).map((t) => `${t.state}: ${t.from === null || t.from === undefined ? "(lahir)" : [].concat(t.from).join("/")} → ${t.to}`),
  ...derivedEffects.filter((t) => t.useCase === useCase.name).map((t) => `${t.state}: ${t.from} → ${t.to} (turunan)`),
].join("; ");

function sequence(useCase) {
  const used = [];
  const messages = [{ from: "actor", to: "usecase", text: useCase.title, solid: true }];
  for (const call of useCase.calls) {
    const gateway = gatewayOf(useCase, call.param);
    const key = gateway?.name ?? `?${call.param}`;
    if (!used.some((u) => u.key === key)) used.push({ key, gateway, label: gateway?.title ?? call.param, system: gateway?.data.system });
    messages.push({ from: "usecase", to: key, text: `${call.method}()`, solid: true });
  }
  messages.push({ from: "usecase", to: "actor", text: outcome(useCase) || "hasil", solid: false });
  const people = [{ key: "actor", label: actorLabel(useCase.data.actor), sub: "aktor" }, { key: "usecase", label: useCase.name.replace(/^impl/, ""), sub: "use case" }, ...used.map((u) => ({ key: u.key, label: u.label, sub: u.system ? `sistem: ${u.system}` : u.key }))];
  const x = new Map(people.map((p, i) => [p.key, PAD + i * COL + COL / 2 - 20]));
  const height = TOP + BOX_H + (messages.length + 1) * STEP + 20, width = PAD * 2 + people.length * COL - 40;
  const boxes = people.map((p) => `<g class="node"><rect x="${x.get(p.key) - 100}" y="${TOP}" width="200" height="${BOX_H}" rx="10"/><text x="${x.get(p.key)}" y="${TOP + 22}" text-anchor="middle" class="title">${esc(p.label.length > 28 ? `${p.label.slice(0, 27)}…` : p.label)}</text><text x="${x.get(p.key)}" y="${TOP + 39}" text-anchor="middle" class="id">${esc(p.sub)}</text></g><line x1="${x.get(p.key)}" y1="${TOP + BOX_H}" x2="${x.get(p.key)}" y2="${height - 10}" class="life"/>`);
  const arrows = messages.map((m, i) => {
    const y = TOP + BOX_H + (i + 1) * STEP, a = x.get(m.from), b = x.get(m.to);
    return `<g class="msg ${m.solid ? "" : "ret"}"><path d="M${a},${y} L${b + (b > a ? -2 : 2)},${y}" marker-end="url(#arrow)"/><text x="${(a + b) / 2}" y="${y - 7}" text-anchor="middle">${esc(m.text)}</text></g>`;
  });
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(useCase.title)}"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>${boxes.join("")}${arrows.join("")}</svg>`;
}

/** What a use case touches, so the page can be filtered by it: its actor, the entities whose states it moves, and the gateways and systems it calls. */
function factsOf(u) {
  const entities = new Set(), states = new Set(), gateways = new Set(), systems = new Set();
  for (const t of u.data.transitions ?? []) { states.add(t.state); const state = app.states.find((x) => x.name === t.state); if (state?.data.entity) entities.add(state.data.entity); }
  for (const c of u.calls) { const g = app.gateways.find((x) => x.returns === u.params.find((p) => p.name === c.param)?.type); if (g) { gateways.add(g.title || g.name); if (g.data.system) systems.add(g.data.system); } }
  return { actor: actorLabel(u.data.actor), entities: [...entities], states: [...states], gateways: [...gateways], systems: [...systems] };
}
const facts = new Map(app.useCases.map((u) => [u.name, factsOf(u)]));
const distinct = (pick) => [...new Set(app.useCases.flatMap((u) => pick(facts.get(u.name))))].sort();
const entityTitle = (name) => app.entities.find((e) => e.name === name)?.title || name;
const stateTitle = (name) => app.states.find((s) => s.name === name)?.title || name;
const option = (value, text) => `<option value="${esc(value)}">${esc(text ?? value)}</option>`;
const filters = `<div class="filters"><input id="q" type="search" placeholder="Cari use case"><select id="f-actor"><option value="">Semua aktor</option>${distinct((f) => [f.actor]).map((a) => option(a)).join("")}</select><select id="f-entity"><option value="">Semua entity</option>${distinct((f) => f.entities).map((e) => option(e, entityTitle(e))).join("")}</select><select id="f-state"><option value="">Semua keadaan</option>${distinct((f) => f.states).map((v) => option(v, stateTitle(v))).join("")}</select><select id="f-system"><option value="">Semua sistem luar</option>${distinct((f) => f.systems).map((v) => option(v)).join("")}</select><select id="f-status"><option value="">Semua status</option><option value="built">Sudah dibangun</option><option value="planned">Belum dibangun</option></select><span id="count" class="muted"></span></div>`;
const script = `(() => {
  const sections = [...document.querySelectorAll("section[data-actor]")], q = document.getElementById("q"), count = document.getElementById("count");
  const val = (id) => document.getElementById(id).value, has = (list, v) => v === "" || list.split("|").includes(v);
  const apply = () => {
    let n = 0;
    for (const el of sections) {
      const text = (el.dataset.text || "").toLowerCase();
      const ok = (q.value === "" || text.includes(q.value.toLowerCase())) && (val("f-actor") === "" || el.dataset.actor === val("f-actor")) && has(el.dataset.entities, val("f-entity")) && has(el.dataset.states, val("f-state")) && has(el.dataset.systems, val("f-system")) && (val("f-status") === "" || el.dataset.status === val("f-status"));
      el.hidden = !ok; if (ok) n++;
    }
    count.textContent = n + " dari " + sections.length + " use case";
  };
  document.querySelectorAll(".filters select, #q").forEach((el) => el.addEventListener("input", apply));
  apply();
  // a link to one use case must not land on a hidden one
  if (location.hash) { const t = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (t && t.hidden) { q.value = ""; document.querySelectorAll(".filters select").forEach((e) => { e.value = ""; }); apply(); t.scrollIntoView(); } }
})();`;

const section = (u) => `<section id="${esc(u.name)}" data-actor="${esc(facts.get(u.name).actor)}" data-entities="${esc(facts.get(u.name).entities.join("|"))}" data-states="${esc(facts.get(u.name).states.join("|"))}" data-systems="${esc(facts.get(u.name).systems.join("|"))}" data-status="${u.planned ? "planned" : "built"}" data-text="${esc(`${u.title} ${u.name}`)}"><h2>${esc(u.title)} <span class="muted id">${esc(u.name)}</span></h2><p class="sub">${esc(u.description)}${u.planned ? ' <b class="plan">(belum dibangun)</b>' : ""}</p><div class="canvas">${sequence(u)}</div>${u.calls.length === 0 && !u.planned ? '<p class="muted">Tidak memanggil gateway.</p>' : ""}</section>`;

const css = `${baseCss}svg text{fill:var(--fg);font:12px system-ui,sans-serif}.node rect{fill:var(--node);stroke:var(--fg);stroke-width:1.4}.node .title{font-size:13px;font-weight:600}.node .id{fill:var(--muted);font-size:11px}
.life{stroke:var(--line);stroke-width:1.4;stroke-dasharray:4 4}.msg path{fill:none;stroke:var(--accent);stroke-width:1.8}.msg text{fill:var(--accent)}.msg.ret path{stroke:var(--muted);stroke-dasharray:5 4}.msg.ret text{fill:var(--muted)}
.muted{color:var(--muted)}.filters{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 16px;position:sticky;top:0;background:var(--bg);padding:8px 0;z-index:3}.filters input,.filters select{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:8px;padding:4px 10px}.filters input{min-width:220px}section[hidden]{display:none}h2 .id{font-size:13px;font-weight:400}.plan{color:var(--plan)}section{margin-top:12px}`;
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/sequence.html`, `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sequence use case</title><style>${css}</style></head><body><main><h1>Sequence use case</h1><p class="sub">Dibaca dari kode: panggilan ke gateway menurut urutan tulisnya. Percabangan tidak diikuti.</p>${filters}${app.useCases.map(section).join("")}${warnings.length ? `<h2 class="warn">Peringatan</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}<script>${script}</script></main></body></html>`);
console.log(`${outDir}/sequence.html: ${app.useCases.length} use case`);
for (const w of warnings) console.log(`PERINGATAN ${w}`);
