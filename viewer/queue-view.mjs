// View 3: what waits for the owner (open assumptions, recommendations, gaps), the debts that are counted, and the decisions with who refers to them.
import { readApp, readMarkers } from "./read.mjs";
import { baseCss } from "./style.mjs";
import { navBar } from "./nav.mjs";
import { mkdirSync, writeFileSync } from "node:fs";

const [root = "src", outDir = "viewer/out"] = process.argv.slice(2);
const app = readApp(root);
const { markers, mentions } = readMarkers(root);
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const warnings = [];

/** The id is the moment it was made (YYMMDDHHMM + 2-digit sequence), so its age needs nothing else. */
function ageOf(id) {
  const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\d{2}$/.exec(id);
  if (m === null) return undefined;
  const made = new Date(2000 + Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return Math.max(0, Math.floor((Date.now() - made.getTime()) / 86400000));
}

const seen = new Map();
for (const m of markers) {
  if (m.kind === "Malformed") warnings.push(`${m.file}:${m.line}: penanda tidak berbentuk salah satu bentuk tetap: ${m.text}`);
  if (m.id === undefined) continue;
  if (!/^\d{12}$/.test(m.id)) warnings.push(`${m.file}:${m.line}: id "${m.id}" bukan 12 digit (YYMMDDHHMM + urutan)`);
  if (seen.has(m.id)) warnings.push(`${m.file}:${m.line}: id ${m.id} ganda, sudah dipakai di ${seen.get(m.id)}`);
  else seen.set(m.id, `${m.file}:${m.line}`);
}
for (const [id, places] of mentions) if (!seen.has(id)) for (const p of places) warnings.push(`${p.file}:${p.line}: rujukan ${id} tidak punya Decision, TechDebt, Assumption, atau Recommendation`);

const titleOf = (name) => app.useCases.find((u) => u.name === name)?.title ?? app.entities.find((e) => e.name === name)?.title ?? app.states.find((s) => s.name === name)?.title;
const whereOf = (m) => `${m.owner ? `${titleOf(m.owner) ? `${esc(titleOf(m.owner))} · ` : ""}<code>${esc(m.owner)}</code><br>` : ""}<span class="muted"><code>${esc(m.file)}:${m.line}</code></span>`;
const refsOf = (m) => (mentions.get(m.id) ?? []).filter((p) => !(p.file === m.file && p.line === m.line));
const rows = (list, extra) => list.map((m) => `<tr><td><code>${esc(m.id ?? "")}</code>${ageOf(m.id ?? "") !== undefined ? `<br><span class="muted">${ageOf(m.id)} hari</span>` : ""}</td><td>${esc(m.text)}${extra ? extra(m) : ""}</td><td>${whereOf(m)}</td></tr>`).join("");

const of = (kind) => markers.filter((m) => m.kind === kind);
const gaps = of("Gap"), assumptions = of("Assumption"), recommendations = of("Recommendation"), decisions = of("Decision"), planned = of("Planned"), shortcuts = of("Shortcut");
const waiting = gaps.length + assumptions.length + recommendations.length;
const table = (head, body) => `<table><thead><tr><th>Id</th><th>${head}</th><th>Di mana</th></tr></thead><tbody>${body}</tbody></table>`;
const section = (title, list, body) => (list.length === 0 ? "" : `<h2>${title} <span class="muted">${list.length}</span></h2>${body}`);
const layers = [...new Set(planned.map((m) => m.layer))];

const html = `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Antrean menunggu pemilik</title><style>${baseCss}.muted{color:var(--muted)}.summary{display:flex;flex-wrap:wrap;gap:12px;margin:0 0 8px}.chip{border:1px solid var(--line);border-radius:999px;padding:4px 14px;background:var(--node)}.chip b{font-size:18px;margin-right:6px}.chip.hot{border-color:var(--timed)}</style></head><body>${navBar(root, app, "queue")}<main>
<h1>Antrean menunggu pemilik</h1><p class="sub">Dibaca dari komentar di kode. Tidak ada daftar lain yang perlu dirawat.</p>
<div class="summary"><span class="chip ${waiting ? "hot" : ""}"><b>${waiting}</b>menunggu pemilik</span><span class="chip"><b>${planned.length}</b>kerangka belum dibangun</span><span class="chip"><b>${shortcuts.length}</b>jalan pintas</span><span class="chip"><b>${decisions.length}</b>keputusan tercatat</span></div>
${section("Celah terbuka", gaps, table("Pertanyaan", rows(gaps)))}
${section("Asumsi menunggu konfirmasi", assumptions, table("Asumsi", rows(assumptions)))}
${section("Rekomendasi menunggu keputusan", recommendations, table("Rekomendasi", rows(recommendations)))}
${section("Kerangka belum dibangun", planned, `<table><thead><tr><th>Lapis</th><th>Alasan</th><th>Di mana</th></tr></thead><tbody>${planned.map((m) => `<tr><td>${esc(m.layer)}</td><td>${esc(m.text)}</td><td>${whereOf(m)}</td></tr>`).join("")}</tbody></table>${layers.length > 1 ? `<p class="muted">${layers.length} lapis berbeda.</p>` : ""}`)}
${section("Jalan pintas", shortcuts, `<table><thead><tr><th></th><th>Alasan</th><th>Di mana</th></tr></thead><tbody>${shortcuts.map((m) => `<tr><td></td><td>${esc(m.text)}</td><td>${whereOf(m)}</td></tr>`).join("")}</tbody></table>`)}
${section("Keputusan", decisions, table("Keputusan", rows(decisions, (m) => { const r = refsOf(m); return r.length ? `<br><span class="muted">dirujuk ${r.length}×: ${r.map((p) => `<code>${esc(p.file)}:${p.line}</code>`).join(", ")}</span>` : `<br><span class="muted">tidak dirujuk</span>`; })))}
${warnings.length ? `<h2 class="warn">Peringatan</h2><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}</main></body></html>`;

mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/queue.html`, html);
console.log(`${outDir}/queue.html: ${waiting} menunggu, ${planned.length} Planned, ${shortcuts.length} Shortcut, ${decisions.length} Decision`);
for (const w of warnings) console.log(`PERINGATAN ${w}`);
