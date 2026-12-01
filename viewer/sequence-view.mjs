// View 4: the sequence of every use case: who calls it, which gateways it calls in the order they are written, and the state it leaves behind.
import { actorLabel, readApp } from "./read.mjs";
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

const outcome = (useCase) => (useCase.data.transitions ?? []).map((t) => `${t.state}: ${t.from === null || t.from === undefined ? "(lahir)" : [].concat(t.from).join("/")} → ${t.to}`).join("; ");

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

const section = (u) => `<section id="${esc(u.name)}"><h2>${esc(u.title)} <span class="muted id">${esc(u.name)}</span></h2><p class="sub">${esc(u.description)}${u.planned ? ' <b class="plan">(belum dibangun)</b>' : ""}</p><div class="canvas">${sequence(u)}</div>${u.calls.length === 0 && !u.planned ? '<p class="muted">Tidak memanggil gateway.</p>' : ""}</section>`;

const css = `${baseCss}svg text{fill:var(--fg);font:12px system-ui,sans-serif}.node rect{fill:var(--node);stroke:var(--fg);stroke-width:1.4}.node .title{font-size:13px;font-weight:600}.node .id{fill:var(--muted);font-size:11px}
.life{stroke:var(--line);stroke-width:1.4;stroke-dasharray:4 4}.msg path{fill:none;stroke:var(--accent);stroke-width:1.8}.msg text{fill:var(--accent)}.msg.ret path{stroke:var(--muted);stroke-dasharray:5 4}.msg.ret text{fill:var(--muted)}
.muted{color:var(--muted)}h2 .id{font-size:13px;font-weight:400}.plan{color:var(--plan)}section{margin-top:12px}`;
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/sequence.html`, `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Sequence use case</title><style>${css}</style></head><body><main><h1>Sequence use case</h1><p class="sub">Dibaca dari kode: panggilan ke gateway menurut urutan tulisnya. Percabangan tidak diikuti.</p>${app.useCases.map(section).join("")}${warnings.length ? `<h2 class="warn">Peringatan</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</main></body></html>`);
console.log(`${outDir}/sequence.html: ${app.useCases.length} use case`);
for (const w of warnings) console.log(`PERINGATAN ${w}`);
