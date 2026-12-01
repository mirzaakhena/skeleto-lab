// Styles shared by every view: colour tokens (light and dark), page frame, table, and definition list.
export const baseCss = `
:root{--bg:#fafaf8;--fg:#1d2733;--muted:#68717d;--node:#fff;--line:#c8cdd4;--accent:#1f6feb;--timed:#b45309;--plan:#8a8f98}
@media (prefers-color-scheme:dark){:root{--bg:#14171c;--fg:#e6e9ee;--muted:#98a1ad;--node:#1c2129;--line:#3a4250;--accent:#6aa2ff;--timed:#f0a85c;--plan:#7a828d}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}main{max-width:1200px;margin:0 auto;padding:24px 16px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:18px;margin:28px 0 8px}p.sub{color:var(--muted);margin:0 0 20px}
.canvas{overflow-x:auto;border:1px solid var(--line);border-radius:12px;background:var(--node)}
table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid var(--line);padding:6px 10px;text-align:left;vertical-align:top}th{color:var(--muted);font-weight:600}
dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 16px}dt{font-weight:600}dd{margin:0;color:var(--muted)}.warn{color:var(--timed)}code{font-size:13px}
`;

/** The look of a wired diagram (wires.mjs): paper with a grid, boxes with a hard shadow, and the four wire kinds. */
export const wireCss = `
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
