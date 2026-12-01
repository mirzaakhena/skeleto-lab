// The bar at the top of every page, so that moving between views never depends on the browser's Back button.
import { readMarkers } from "./read.mjs";

const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** @param current which page this is: "index", "queue", "entities", "sequence", or the name of a state type */
export function navBar(root, app, current) {
  const { markers } = readMarkers(root);
  const waiting = markers.filter((m) => ["Gap", "Assumption", "Recommendation"].includes(m.kind)).length;
  const link = (href, text, key, extra = "") => `<a href="${href}" class="${current === key ? "on" : ""}">${esc(text)}${extra}</a>`;
  const active = app.states.find((s) => s.name === current);
  const states = app.states.map((s) => `<a href="${esc(s.name)}.html" class="${current === s.name ? "on" : ""}">${esc(s.title)}<span class="muted"> · ${esc(s.data.entity ?? "?")}</span></a>`).join("");
  return `<nav class="top"><a class="brand ${current === "index" ? "on" : ""}" href="index.html">Viewer</a>${link("queue.html", "Antrean", "queue", waiting ? `<span class="pill">${waiting}</span>` : "")}${link("entities.html", "Entity", "entities")}${link("sequence.html", "Sequence", "sequence")}${app.states.length ? `<details class="menu ${active ? "on" : ""}"><summary>${active ? esc(active.title) : "Keadaan"}</summary><div>${states}</div></details>` : ""}</nav>
<script>document.addEventListener("click", (e) => { document.querySelectorAll("nav.top details[open]").forEach((d) => { if (!d.contains(e.target)) d.removeAttribute("open"); }); });</script>`;
}
