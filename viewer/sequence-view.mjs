// View 4: the sequence of every use case: who calls it, which gateways it calls in the order they are written, and the state it leaves behind.
import { actorLabel, readApp, transitionsOf } from "./read.mjs";
import { baseCss, panZoomCss, panZoomScript } from "./style.mjs";
import { navBar } from "./nav.mjs";
import { mkdirSync, writeFileSync } from "node:fs";

const [root = "src", outDir = "viewer/out"] = process.argv.slice(2);
const app = readApp(root);
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const warnings = [];
for (const u of app.useCases) if (u.unusedSteps > 0) warnings.push(`${u.name}: ${u.unusedSteps} komentar // Step: tidak melekat pada pernyataan (harus tepat di atas pernyataannya, tanpa baris kosong)`);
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

/** Every call in a flow, in order, wherever it sits: the lifelines of the diagram come from these. */
const callsOf = (flow) => flow.flatMap((n) => (n.kind === "call" ? [n] : n.kind === "alt" ? n.branches.flatMap((b) => callsOf(b.body)) : n.kind === "loop" ? callsOf(n.body) : []));

/** The flow without the calls on domain functions, for readers who only want the dependencies. */
const withoutDomain = (flow) => flow.filter((n) => !(n.kind === "call" && n.domain)).map((n) => (n.kind === "alt" ? { ...n, branches: n.branches.map((b) => ({ ...b, body: withoutDomain(b.body) })) } : n.kind === "loop" ? { ...n, body: withoutDomain(n.body) } : n));
const domainOf = (call) => app.domainFns.find((d) => d.name === call.method);

function sequence(useCase, flow) {
  const used = [];
  for (const call of callsOf(flow)) {
    if (call.domain) {
      const d = domainOf(call), key = `mod:${d?.file ?? call.method}`;
      if (!used.some((u) => u.key === key)) used.push({ key, label: d?.module ?? "domain", sub: d?.isEntity ? "entity" : "logika domain", domain: true });
      continue;
    }
    const gateway = gatewayOf(useCase, call.param);
    const key = gateway?.name ?? `?${call.param}`;
    if (!used.some((u) => u.key === key)) used.push({ key, gateway, label: gateway?.title ?? call.param, system: gateway?.data.system });
  }
  const people = [{ key: "actor", label: actorLabel(useCase.data.actor), sub: "aktor" }, { key: "usecase", label: useCase.name.replace(/^impl/, ""), sub: "use case" }, ...used.map((u) => ({ key: u.key, label: u.label, sub: u.domain ? u.sub : u.system ? `sistem: ${u.system}` : u.key }))];
  const x = new Map(people.map((p, i) => [p.key, PAD + i * COL + COL / 2 - 20]));
  const keyOf = (call) => (call.domain ? `mod:${domainOf(call)?.file ?? call.method}` : gatewayOf(useCase, call.param)?.name ?? `?${call.param}`);
  const left = x.get("usecase") - 100, right = Math.max(...[...x.values()]) + 100;

  // Walk the flow once, giving every message, note and frame its place from top to bottom.
  const msgs = [], notes = [], frames = [], seps = [];
  let y = TOP + BOX_H;
  const row = () => (y += STEP);
  const walk = (nodes, depth) => {
    for (const n of nodes) {
      if (n.kind === "call") msgs.push({ from: "usecase", to: keyOf(n), text: n.step ? `${n.step} · ${n.method}()` : `${n.method}()`, tip: n.domain ? [domainOf(n)?.title, domainOf(n)?.description].filter(Boolean).join(" ") : undefined, domain: n.domain === true, y: row(), solid: true });
      else if (n.kind === "throw") msgs.push({ from: "usecase", to: "actor", text: n.text, y: row(), error: true });
      else if (n.kind === "note") notes.push({ text: n.text, y: row() });
      else if (n.kind === "jump") notes.push({ text: `↻ ${n.text}`, y: row(), jump: true });
      else if (n.kind === "alt" || n.kind === "loop") {
        const branches = n.kind === "alt" ? n.branches : [{ label: n.label, body: n.body }];
        const frame = { kind: n.kind === "alt" ? (n.frameKind ?? (branches.length > 1 ? "alt" : "opt")) : "loop", top: y + 14, depth, label: branches[0].label };
        y += 30;
        branches.forEach((b, i) => {
          if (i > 0) { y += 14; seps.push({ y, depth, label: b.label }); y += 14; }
          const before = y;
          walk(b.body, depth + 1);
          if (y === before) y += STEP / 2; // an empty branch still takes a little room
        });
        frame.bottom = y + 18;
        frames.push(frame);
        y += 28;
      }
    }
  };
  msgs.push({ from: "actor", to: "usecase", text: useCase.title, y: row(), solid: true });
  walk(flow, 0);
  msgs.push({ from: "usecase", to: "actor", text: outcome(useCase) || "hasil", y: row(), solid: false });
  const height = y + 40, width = PAD * 2 + people.length * COL - 40;

  const boxes = people.map((p) => `<g class="node ${p.domain ? "dom" : ""}"><rect x="${x.get(p.key) - 100}" y="${TOP}" width="200" height="${BOX_H}" rx="10"/><text x="${x.get(p.key)}" y="${TOP + 22}" text-anchor="middle" class="title">${esc(p.label.length > 28 ? `${p.label.slice(0, 27)}…` : p.label)}</text><text x="${x.get(p.key)}" y="${TOP + 39}" text-anchor="middle" class="id">${esc(p.sub)}</text></g><line x1="${x.get(p.key)}" y1="${TOP + BOX_H}" x2="${x.get(p.key)}" y2="${height - 10}" class="life"/>`);
  const inset = (d) => d * 10;
  const frameSvg = frames.map((f) => {
    const l = left + inset(f.depth), r = right - inset(f.depth), tab = `${f.kind}`, tabW = tab.length * 7 + 14;
    return `<g class="frame ${f.kind}"><rect x="${l}" y="${f.top}" width="${r - l}" height="${f.bottom - f.top}" rx="4"/><path d="M${l},${f.top} h${tabW} v14 l-6,6 h${-(tabW - 6)} z" class="tab"/><text x="${l + 7}" y="${f.top + 14}" class="tabtext">${tab}</text><text x="${l + tabW + 8}" y="${f.top + 15}" class="cond">[${esc(f.label)}]</text></g>`;
  });
  const sepSvg = seps.map((sp) => `<g class="sep"><line x1="${left + inset(sp.depth)}" y1="${sp.y}" x2="${right - inset(sp.depth)}" y2="${sp.y}"/><text x="${left + inset(sp.depth) + 8}" y="${sp.y + 13}" class="cond">[${esc(sp.label)}]</text></g>`);
  const noteSvg = notes.map((nt) => { const w = Math.min(380, nt.text.length * 6.8 + 24), cx = x.get("usecase"); return `<g class="note ${nt.jump ? "jump" : ""}"><rect x="${cx - w / 2}" y="${nt.y - 16}" width="${w}" height="24" rx="6"/><text x="${cx}" y="${nt.y}" text-anchor="middle">${esc(nt.text)}</text></g>`; });
  const arrows = msgs.map((m) => {
    const a = x.get(m.from), b = x.get(m.to);
    return `<g class="msg ${m.solid ? "" : "ret"} ${m.error ? "err" : ""} ${m.domain ? "dom" : ""}">${m.tip ? `<title>${esc(m.tip)}</title>` : ""}<path d="M${a},${m.y} L${b + (b > a ? -2 : 2)},${m.y}" marker-end="url(#arrow)"/><text x="${(a + b) / 2}" y="${m.y - 7}" text-anchor="middle">${esc(m.text)}</text></g>`;
  });
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(useCase.title)}"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker></defs>${boxes.join("")}${frameSvg.join("")}${sepSvg.join("")}${noteSvg.join("")}${arrows.join("")}</svg>`;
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
const filters = `<div class="filters"><button id="prev" title="Use case sebelumnya">←</button><select id="pick" title="Pilih use case"></select><button id="next" title="Use case berikutnya">→</button><details class="filterbox"><summary id="filter-label">Saring</summary><div><input id="q" type="search" placeholder="Cari use case"><select id="f-actor"><option value="">Semua aktor</option>${distinct((f) => [f.actor]).map((a) => option(a)).join("")}</select><select id="f-entity"><option value="">Semua entity</option>${distinct((f) => f.entities).map((e) => option(e, entityTitle(e))).join("")}</select><select id="f-state"><option value="">Semua keadaan</option>${distinct((f) => f.states).map((v) => option(v, stateTitle(v))).join("")}</select><select id="f-system"><option value="">Semua sistem luar</option>${distinct((f) => f.systems).map((v) => option(v)).join("")}</select><select id="f-status"><option value="">Semua status</option><option value="built">Sudah dibangun</option><option value="planned">Belum dibangun</option></select></div></details><label class="muted"><input id="f-domain" type="checkbox" checked> logika domain</label><span id="count" class="muted"></span></div>`;
const script = `(() => {
  const sections = [...document.querySelectorAll("section[data-actor]")], q = document.getElementById("q"), count = document.getElementById("count");
  const pick = document.getElementById("pick"), prev = document.getElementById("prev"), next = document.getElementById("next");
  const val = (id) => document.getElementById(id).value, has = (list, v) => v === "" || list.split("|").includes(v);
  const passes = (el) => (q.value === "" || (el.dataset.text || "").toLowerCase().includes(q.value.toLowerCase())) && (val("f-actor") === "" || el.dataset.actor === val("f-actor")) && has(el.dataset.entities, val("f-entity")) && has(el.dataset.states, val("f-state")) && has(el.dataset.systems, val("f-system")) && (val("f-status") === "" || el.dataset.status === val("f-status"));
  const wanted = () => decodeURIComponent(location.hash.slice(1));
  let current = sections.some((el) => el.id === wanted()) ? wanted() : sections[0]?.id;
  const clearFilters = () => { q.value = ""; document.querySelectorAll(".filters select:not(#pick)").forEach((e) => { e.value = ""; }); };
  // One use case at a time: the list above decides which ones can be picked, and the diagram shows the picked one.
  const render = () => {
    const list = sections.filter(passes);
    if (!list.some((el) => el.id === current)) current = list[0]?.id;
    count.textContent = list.length + " dari " + sections.length + " use case";
    const on = [...document.querySelectorAll(".filters select:not(#pick)")].filter((e) => e.value !== "").length + (q.value !== "" ? 1 : 0);
    document.getElementById("filter-label").textContent = on ? "Saring · " + on : "Saring"; document.querySelector(".filterbox").classList.toggle("active", on > 0);
    pick.replaceChildren(...list.map((el) => { const o = document.createElement("option"); o.value = el.id; o.textContent = el.dataset.title; return o; }));
    pick.value = current ?? "";
    const i = list.findIndex((el) => el.id === current);
    prev.disabled = i <= 0; next.disabled = i < 0 || i >= list.length - 1;
    sections.forEach((el) => { el.hidden = el.id !== current; });
    document.querySelectorAll(".canvas").forEach((h) => h._fit && h._fit());
    document.dispatchEvent(new Event("sequence-shown"));
  };
  const go = (id) => { if (id) location.hash = id; };
  const neighbour = (d) => { const list = sections.filter(passes), i = list.findIndex((el) => el.id === current); return list[i + d]?.id; };
  document.querySelectorAll(".filters select:not(#pick), #q").forEach((el) => el.addEventListener("input", render));
  pick.addEventListener("input", () => go(pick.value));
  prev.addEventListener("click", () => go(neighbour(-1)));
  next.addEventListener("click", () => go(neighbour(1)));
  document.getElementById("f-domain").addEventListener("input", (e) => { document.body.classList.toggle("nodomain", !e.target.checked); document.querySelectorAll(".canvas").forEach((h) => h._fit && h._fit()); });
  // a link from the menu or from another page picks a use case; if the filters hide it, they are cleared
  window.addEventListener("hashchange", () => { const id = wanted(); const el = sections.find((x) => x.id === id); if (!el) return; if (!passes(el)) clearFilters(); current = id; render(); window.scrollTo(0, 0); });
  document.addEventListener("click", (e) => { const d = document.querySelector(".filterbox"); if (d.open && !d.contains(e.target)) d.removeAttribute("open"); });
  render();
})();`;

const section = (u) => `<section id="${esc(u.name)}" data-actor="${esc(facts.get(u.name).actor)}" data-entities="${esc(facts.get(u.name).entities.join("|"))}" data-states="${esc(facts.get(u.name).states.join("|"))}" data-systems="${esc(facts.get(u.name).systems.join("|"))}" data-status="${u.planned ? "planned" : "built"}" data-title="${esc(u.title)}" data-text="${esc(`${u.title} ${u.name}`)}"><h2>${esc(u.title)} <span class="muted id">${esc(u.name)}</span></h2><p class="sub">${esc(u.description)}${u.planned ? ' <b class="plan">(belum dibangun)</b>' : ""}</p><div class="canvas" data-maxh="1100"><div class="stage"><div class="v-domain">${sequence(u, u.flow)}</div>${callsOf(u.flow).some((c) => c.domain) ? `<div class="v-plain">${sequence(u, withoutDomain(u.flow))}</div>` : ""}</div></div>${u.calls.length === 0 && !u.planned ? '<p class="muted">Tidak memanggil gateway.</p>' : ""}</section>`;

const css = `${baseCss}${panZoomCss}:root{--dom:#7a5fb0}@media (prefers-color-scheme:dark){:root{--dom:#b79cf0}}svg text{fill:var(--fg);font:12px system-ui,sans-serif}.node rect{fill:var(--node);stroke:var(--fg);stroke-width:1.4}.node .title{font-size:13px;font-weight:600}.node .id{fill:var(--muted);font-size:11px}
.frame rect{fill:none;stroke:var(--muted);stroke-width:1.2}.frame .tab{fill:var(--node);stroke:var(--muted);stroke-width:1.2}.frame .tabtext{font-weight:700;font-size:11px}.cond{fill:var(--muted);font-size:11.5px}.sep line{stroke:var(--muted);stroke-width:1.2;stroke-dasharray:6 4}.note rect{fill:var(--node);stroke:var(--line);stroke-width:1.2}.note text{font-size:11.5px}.note.jump rect{stroke-dasharray:3 3}.life{stroke:var(--line);stroke-width:1.4;stroke-dasharray:4 4}.msg path{fill:none;stroke:var(--accent);stroke-width:1.8}.msg text{fill:var(--accent)}.msg.ret path{stroke:var(--muted);stroke-dasharray:5 4}.msg.ret text{fill:var(--muted)}
.node.dom rect{stroke:var(--dom)}.msg.dom path{stroke:var(--dom)}.msg.dom text{fill:var(--dom)}.stage .v-plain{display:none}body.nodomain .v-plain{display:block}body.nodomain .v-domain:not(:only-child){display:none}.msg.ret.err path,.msg.err path{stroke:var(--timed)}.msg.ret.err text,.msg.err text{fill:var(--timed)}.muted{color:var(--muted)}.filters{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 16px;position:sticky;top:var(--nav-h);background:var(--bg);padding:8px 0;z-index:3}.filters input,.filters select{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:8px;padding:4px 10px}.filters input[type=search]{min-width:200px}.filters #pick{min-width:260px;max-width:420px}.filterbox{position:relative}.filterbox summary{font:inherit;border:1px solid var(--line);background:var(--node);border-radius:8px;padding:4px 12px;cursor:pointer;list-style:none}.filterbox summary::-webkit-details-marker{display:none}.filterbox.active summary{border-color:var(--accent);color:var(--accent)}.filterbox>div{position:absolute;top:calc(100% + 6px);left:0;z-index:5;display:flex;flex-direction:column;gap:8px;padding:12px;min-width:260px;border:1px solid var(--line);border-radius:10px;background:var(--node);box-shadow:0 6px 20px rgba(0,0,0,.12)}.filterbox>div select,.filterbox>div input{width:100%}.filters button{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:8px;padding:4px 10px;cursor:pointer}.filters button:disabled{opacity:.4;cursor:default}section[hidden]{display:none}h2 .id{font-size:13px;font-weight:400}.plan{color:var(--plan)}section{margin-top:12px}`;
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/sequence.html`, `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sequence use case</title><style>${css}</style></head><body>${navBar(root, app, "sequence")}<main><h1>Sequence use case</h1><p class="sub">Dibaca dari kode: panggilan ke gateway, percabangan (<code>if</code>, <code>else</code>) dan perulangan (<code>for</code>, <code>while</code>), dengan kata-kata dari komentar <code>// Step:</code>. Panggilan ke fungsi domain (di entity) tampil sebagai pesan berwarna ungu, dan bisa disembunyikan. <code>try</code>/<code>catch</code> dan <code>switch</code> tampil sebagai bingkai bercabang. Pola lain (<code>Promise.all</code>, <code>.map</code>) belum diikuti.</p>${filters}${app.useCases.map(section).join("")}${warnings.length ? `<h2 class="warn">Peringatan</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}<script>${script}${panZoomScript}</script></main></body></html>`);
console.log(`${outDir}/sequence.html: ${app.useCases.length} use case`);
for (const w of warnings) console.log(`PERINGATAN ${w}`);
