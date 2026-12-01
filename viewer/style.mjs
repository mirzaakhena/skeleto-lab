// Styles shared by every view: colour tokens (light and dark), page frame, table, and definition list.
export const baseCss = `
:root{--bg:#fafaf8;--fg:#1d2733;--muted:#68717d;--node:#fff;--line:#c8cdd4;--accent:#1f6feb;--timed:#b45309;--plan:#8a8f98}
@media (prefers-color-scheme:dark){:root{--bg:#14171c;--fg:#e6e9ee;--muted:#98a1ad;--node:#1c2129;--line:#3a4250;--accent:#6aa2ff;--timed:#f0a85c;--plan:#7a828d}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}main{max-width:1200px;margin:0 auto;padding:24px 16px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:18px;margin:28px 0 8px}p.sub{color:var(--muted);margin:0 0 20px}
.canvas{overflow-x:auto;border:1px solid var(--line);border-radius:12px;background:var(--node)}
table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}th{color:var(--muted);font-weight:600}
dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 16px}dt{font-weight:600}dd{margin:0;color:var(--muted)}.warn{color:var(--timed)}code{font-size:13px}
:root{--nav-h:48px}
nav.top{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:2px;min-height:var(--nav-h);flex-wrap:wrap;padding:0 16px;background:var(--bg);border-bottom:1px solid var(--line);font-size:14px}
nav.top a,nav.top summary{color:var(--fg);text-decoration:none;padding:6px 12px;border-radius:8px;cursor:pointer;white-space:nowrap;list-style:none}
nav.top summary::-webkit-details-marker{display:none}
nav.top summary::after{content:" ▾";color:var(--muted)}
nav.top a:hover,nav.top summary:hover{background:var(--line)}
nav.top .brand{font-weight:700;margin-right:8px}
nav.top a.on,nav.top details.on>summary{background:var(--line);font-weight:600}
nav.top .pill{display:inline-block;margin-left:6px;min-width:18px;padding:0 6px;border-radius:9px;background:var(--timed);color:#fff;font-size:11px;font-weight:700;text-align:center}
nav.top details{position:relative}
nav.top details>div{position:absolute;top:calc(100% + 4px);left:0;min-width:240px;padding:6px;border:1px solid var(--line);border-radius:10px;background:var(--node);box-shadow:0 6px 20px rgba(0,0,0,.12);display:flex;flex-direction:column}
nav.top details>div a{display:block}
nav.top details>div.tall{max-height:70vh;overflow-y:auto;min-width:300px}
nav.top details>div h4{margin:8px 12px 2px;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
nav.top details>div h4:first-child{margin-top:4px}
section{scroll-margin-top:calc(var(--nav-h) + 70px)}
`;

/** The look of a wired diagram (wires.mjs): paper with a grid, boxes with a hard shadow, and the four wire kinds. */
/** The frame that pans and zooms (panZoomScript): a stage inside a canvas, and the toolbar over it. */
export const panZoomCss = `
.canvas{position:relative;overflow:hidden;cursor:grab;user-select:none;touch-action:none}.canvas.dragging{cursor:grabbing}.stage{transform-origin:0 0;width:max-content}.stage svg{display:block}
.toolbar{position:absolute;top:8px;right:8px;display:flex;gap:4px;z-index:2;cursor:default}.toolbar button{font:12px system-ui,sans-serif;min-width:30px;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:8px;padding:3px 9px;cursor:pointer}
`;

export const wireCss = `${panZoomCss}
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
svg.focus .e{opacity:.13}svg.focus .e.on{opacity:1}svg.focus .e.on .wire{stroke-width:2.8}svg.focus .snode{opacity:.45}svg.focus .snode.hot{opacity:1}
`;

/** Pointing at a box lights up its wires and the boxes at their other ends. Runs in the page, so it is text. */
export const focusScript = `
(() => {
  const host = document.querySelector(".canvas"); if (host === null) return;
  const clear = () => { const svg = host.querySelector("svg"); if (svg === null) return; svg.classList.remove("focus"); svg.querySelectorAll(".hot,.on").forEach((el) => el.classList.remove("hot", "on")); };
  // the listener sits on the frame, not on the svg, because folding a box replaces the svg
  host.addEventListener("mouseover", (event) => {
    const svg = host.querySelector("svg"); const node = event.target.closest(".snode"); clear(); if (node === null || svg === null) return;
    svg.classList.add("focus"); node.classList.add("hot"); const key = node.dataset.key;
    svg.querySelectorAll(".e").forEach((e) => { if (e.dataset.from !== key && e.dataset.to !== key) return; e.classList.add("on"); svg.querySelectorAll(".snode").forEach((n) => { if (n.dataset.key === e.dataset.from || n.dataset.key === e.dataset.to) n.classList.add("hot"); }); });
  });
  host.addEventListener("mouseleave", clear);
})();`;

/**
 * Pan by dragging, zoom with the buttons or pinch (ctrl/cmd + wheel), and start fitted to the frame. Works on every `.canvas` of the page.
 * A frame that is hidden when the page loads (a filtered-out section) fits itself when it first gets a width; one the reader has panned or zoomed stays as left.
 * `data-maxh` on the canvas caps its height (default 720). Runs in the page, so it is text.
 */
export const panZoomScript = `
(() => {
  const init = (host) => {
    const stage = host.querySelector(".stage"); if (!stage) return;
    let s = 1, x = 0, y = 0, moved = false, drag = null, touched = false;
    host.insertAdjacentHTML("beforeend", '<div class="toolbar"><button data-z="out" title="Perkecil">−</button><button data-z="pct" title="Ukuran asli (100%)">100%</button><button data-z="in" title="Perbesar">+</button><button data-z="fit" title="Pas dengan bingkai">pas</button></div>');
    const bar = host.querySelector(".toolbar"), pct = bar.querySelector('[data-z="pct"]');
    const size = () => { const svg = [...stage.querySelectorAll("svg")].find((v) => v.getClientRects().length > 0); return svg ? { w: +svg.getAttribute("width"), h: +svg.getAttribute("height") } : { w: 1, h: 1 }; };
    const apply = () => { stage.style.transform = "translate(" + x + "px," + y + "px) scale(" + s + ")"; pct.textContent = Math.round(s * 100) + "%"; };
    const zoomAt = (factor, px, py) => { touched = true; const ns = Math.min(3, Math.max(0.2, s * factor)); x = px - (px - x) * (ns / s); y = py - (py - y) * (ns / s); s = ns; apply(); };
    const fit = () => { if (host.clientWidth < 50) return; touched = false; const { w, h } = size(); s = Math.min(1, (host.clientWidth - 8) / w); x = 4; y = 4; host.style.height = Math.min(Math.max(h * s + 8, 220), +(host.dataset.maxh || 720)) + "px"; apply(); };
    host._fit = () => { if (!touched) fit(); };
    bar.addEventListener("pointerdown", (e) => e.stopPropagation());
    bar.addEventListener("click", (e) => {
      const z = e.target.dataset.z; if (!z) return; const cx = host.clientWidth / 2, cy = host.clientHeight / 2;
      if (z === "in") zoomAt(1.25, cx, cy); else if (z === "out") zoomAt(0.8, cx, cy); else if (z === "pct") zoomAt(1 / s, cx, cy); else fit();
    });
    host.addEventListener("pointerdown", (e) => { if (e.button !== 0) return; drag = { px: e.clientX, py: e.clientY, x, y }; moved = false; });
    window.addEventListener("pointermove", (e) => {
      if (drag === null) return; const dx = e.clientX - drag.px, dy = e.clientY - drag.py;
      if (!moved && Math.hypot(dx, dy) < 4) return; moved = true; touched = true; host.classList.add("dragging"); x = drag.x + dx; y = drag.y + dy; apply();
    });
    window.addEventListener("pointerup", () => { drag = null; host.classList.remove("dragging"); });
    // a drag is not a click: without this, letting go over a box head would fold it
    host.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
    host.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = host.getBoundingClientRect(); zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    new ResizeObserver(() => host._fit()).observe(host);
    fit();
  };
  document.querySelectorAll(".canvas").forEach(init);
})();`;

/** The bar above one-at-a-time sections: previous, a picker, next. */
export const pickBar = '<div class="pickbar"><button id="prev" title="Sebelumnya">←</button><select id="pick" title="Pilih"></select><button id="next" title="Berikutnya">→</button></div>';
export const pickCss = `.pickbar{display:flex;gap:8px;align-items:center;margin:24px 0 8px}.pickbar select{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:8px;padding:4px 10px;min-width:260px;max-width:420px}.pickbar button{font:inherit;border:1px solid var(--line);background:var(--node);color:var(--fg);border-radius:8px;padding:4px 10px;cursor:pointer}.pickbar button:disabled{opacity:.4;cursor:default}`;

/**
 * Shows one `section[data-pick]` at a time: the one named by the address (#Name), chosen from the picker, or stepped with the buttons.
 * `window.pickSection(id)` picks one from elsewhere on the page (the diagram uses it). Runs in the page, so it is text.
 */
export const pickScript = `
(() => {
  const sections = [...document.querySelectorAll("section[data-pick]")], pick = document.getElementById("pick"), prev = document.getElementById("prev"), next = document.getElementById("next");
  if (sections.length === 0 || pick === null) return;
  const wanted = () => decodeURIComponent(location.hash.slice(1));
  let current = sections.some((el) => el.id === wanted()) ? wanted() : sections[0].id;
  pick.replaceChildren(...sections.map((el) => { const o = document.createElement("option"); o.value = el.id; o.textContent = el.dataset.title; return o; }));
  const render = () => {
    sections.forEach((el) => { el.hidden = el.id !== current; });
    pick.value = current; const i = sections.findIndex((el) => el.id === current);
    prev.disabled = i <= 0; next.disabled = i >= sections.length - 1;
  };
  const go = (id) => { if (id) location.hash = id; };
  pick.addEventListener("input", () => go(pick.value));
  prev.addEventListener("click", () => go(sections[sections.findIndex((el) => el.id === current) - 1]?.id));
  next.addEventListener("click", () => go(sections[sections.findIndex((el) => el.id === current) + 1]?.id));
  window.addEventListener("hashchange", () => { if (sections.some((el) => el.id === wanted())) { current = wanted(); render(); } });
  window.pickSection = go;
  render();
})();`;
