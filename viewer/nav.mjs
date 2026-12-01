// The bar at the top of every page, so that moving between views never depends on the browser's Back button.
import { actorLabel, readMarkers } from "./read.mjs";

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The Entity entry is a menu of every entity; a click opens its card. */
function entityMenu(app, current) {
  if (app.entities.length === 0) return `<a href="entities.html" class="${current === "entities" ? "on" : ""}">Entity</a>`;
  return `<details class="menu ent ${current === "entities" ? "on" : ""}"><summary>Entity</summary><div class="tall">${app.entities.map((e) => `<a href="entities.html#${esc(e.name)}">${esc(e.title || e.name)}<span class="muted"> · ${esc(e.name)}</span></a>`).join("")}</div></details>`;
}

/** The Sequence entry is a menu of every use case, grouped by actor, so one diagram opens in one click. */
function sequenceMenu(app, current) {
  if (app.useCases.length === 0) return `<a href="sequence.html" class="${current === "sequence" ? "on" : ""}">Sequence</a>`;
  const actors = [...new Set(app.useCases.map((u) => actorLabel(u.data.actor)))].sort();
  const groups = actors.map((a) => `<h4>${esc(a)}</h4>${app.useCases.filter((u) => actorLabel(u.data.actor) === a).map((u) => `<a href="sequence.html#${esc(u.name)}">${esc(u.title)}${u.planned ? '<span class="muted"> · belum dibangun</span>' : ""}</a>`).join("")}`).join("");
  return `<details class="menu seq ${current === "sequence" ? "on" : ""}"><summary>Sequence</summary><div class="tall">${groups}</div></details>`;
}

/** @param current which page this is: "index", "queue", "entities", "sequence", or the name of a state type */
export function navBar(root, app, current) {
  const { markers } = readMarkers(root);
  const waiting = markers.filter((m) => ["Gap", "Assumption", "Recommendation"].includes(m.kind)).length;
  const link = (href, text, key, extra = "") => `<a href="${href}" class="${current === key ? "on" : ""}">${esc(text)}${extra}</a>`;
  const active = app.states.find((s) => s.name === current);
  const states = app.states.map((s) => `<a href="${esc(s.name)}.html" class="${current === s.name ? "on" : ""}">${esc(s.title)}<span class="muted"> · ${esc(s.data.entity ?? "?")}</span></a>`).join("");
  return `<nav class="top"><a class="brand ${current === "index" ? "on" : ""}" href="index.html">Viewer</a>${link("queue.html", "Antrean", "queue", waiting ? `<span class="pill">${waiting}</span>` : "")}${entityMenu(app, current)}${sequenceMenu(app, current)}${app.states.length ? `<details class="menu ${active ? "on" : ""}"><summary>${active ? esc(active.title) : "Keadaan"}</summary><div>${states}</div></details>` : ""}</nav>
<script>const markMenu = () => document.querySelectorAll("nav.top details a[href*='#']").forEach((a) => a.classList.toggle("on", a.getAttribute("href") === location.pathname.split("/").pop() + location.hash)); window.addEventListener("hashchange", markMenu); markMenu();
document.addEventListener("click", (e) => { document.querySelectorAll("nav.top details[open]").forEach((d) => { if (!d.contains(e.target) || e.target.closest("a")) d.removeAttribute("open"); }); });</script>`;
}
