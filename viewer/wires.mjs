// The state diagram, drawn like a circuit board: straight runs, rounded corners, one lane per wire, and a bridge where two wires cross.
// Ported from scenario-explorer's `drawState` (engine/app.js), with the DOM measuring replaced by fixed box sizes so it runs in Node too.
// Pure: model in, svg text out. Boxes arrive in discovery order and each says which column it sits in.

const RANK = { main: 3, use: 2, timed: 1, planned: 0 };
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * @param nodes   [{key, title, sub, col, badges: [{text, cls}]}] in discovery order
 * @param edges   [{from, to, kind: "main"|"use"|"timed"|"planned", no, labels: [text]}] one per pair of different states
 * @param columns [{title}] one header per column
 */
export function renderStateDiagram({ nodes, edges: edgeList, columns }) {
  const showHeads = columns.some((c) => c.title !== "");
  const COL_W = 220, COL_GAP = 250, ROW_GAP = 40, LEFT = 60, HEAD = showHeads ? 56 : 4, PORT_GAP = 24, R = 9, H = 5, INSET = 36, NEAR = 8;
  const byKey = new Map(nodes.map((n) => [n.key, n]));
  const order = new Map(nodes.map((n, i) => [n.key, i]));
  const colOf = (key) => byKey.get(key).col;
  const colX = (i) => LEFT + i * (COL_W + COL_GAP);
  const gutter = (g) => (g < 0 ? [10, LEFT] : [colX(g) + COL_W, colX(g) + COL_W + COL_GAP]); // the free strip right of column g
  const edges = edgeList.map((e) => ({ ...e }));
  for (const e of edges) {
    const a = colOf(e.from), b = colOf(e.to);
    // inside one column the boxes stack in discovery order, so whether a wire goes down or up is known before they are placed
    e.route = b === a + 1 ? "next" : b > a ? "far" : b === a - 1 ? "prev" : b < a ? "back" : order.get(e.to) > order.get(e.from) ? "down" : "up";
  }
  const corridor = (r) => r === "far" || r === "back";

  // Wires that skip a column run above the boxes, wires that go back run below them; one lane each,
  // shorter runs nearer the boxes, so that runs nest instead of crossing.
  const runLanes = (route) => {
    const lanes = [];
    edges.filter((e) => e.route === route).map((e) => {
      const [ga, gb] = route === "far" ? [colOf(e.from), colOf(e.to) - 1] : [colOf(e.from) - 1, colOf(e.to)];
      e.ga = ga; e.gb = gb;
      return { e, lo: Math.min(gutter(ga)[0], gutter(gb)[0]), hi: Math.max(gutter(ga)[1], gutter(gb)[1]) };
    }).sort((p, q) => (p.hi - p.lo) - (q.hi - q.lo)).forEach((run) => {
      let lane = lanes.findIndex((taken) => taken.every((t) => run.hi < t.lo - 8 || run.lo > t.hi + 8));
      if (lane < 0) { lane = lanes.length; lanes.push([]); }
      lanes[lane].push(run);
      run.e.lane = lane;
    });
    return lanes.length;
  };
  const topLanes = runLanes("far"), bottomLanes = runLanes("back");
  const top = HEAD + (showHeads ? 20 : 24) + topLanes * 15;

  // A box is tall enough to give every wire on its busiest side room of its own.
  const SIDES = { next: ["r", "l"], far: ["r", "l"], prev: ["l", "r"], back: ["l", "r"], down: ["r", "r"], up: ["l", "l"] };
  const sideCount = {};
  for (const e of edges) {
    const [so, si] = SIDES[e.route];
    (sideCount[e.from] ||= { l: 0, r: 0 })[so]++;
    (sideCount[e.to] ||= { l: 0, r: 0 })[si]++;
  }
  const pos = {};
  const colY = columns.map(() => top);
  for (const n of nodes) {
    const c = sideCount[n.key] || { l: 0, r: 0 };
    const h = Math.max((Math.max(c.l, c.r) + 1) * PORT_GAP, n.h ?? (n.badges.length ? 76 : 58));
    pos[n.key] = { x: colX(n.col), y: colY[n.col], w: COL_W, h };
    colY[n.col] += h + ROW_GAP;
  }
  const bottom = Math.max(...colY);
  for (const e of edges) {
    if (e.route === "far") e.y = top - 20 - e.lane * 15;
    if (e.route === "back") e.y = bottom + 10 + e.lane * 15;
  }

  // Ports: wires spread along a side, ordered by where they head; wires for the upper run leave highest, for the lower run lowest.
  const ports = {};
  for (const e of edges) {
    const [so, si] = SIDES[e.route], toward = e.route === "far" ? -1e9 : e.route === "back" ? 1e9 : null;
    if (e.outDy === undefined) ((ports[e.from] ||= {})[so] ||= []).push({ e, end: "out", y: toward ?? pos[e.to].y });
    ((ports[e.to] ||= {})[si] ||= []).push({ e, end: "in", y: toward ?? pos[e.from].y });
  }
  for (const [key, sides] of Object.entries(ports)) for (const [side, list] of Object.entries(sides)) {
    const r = pos[key];
    list.sort((p, q) => p.y - q.y);
    list.forEach((p, i) => { p.e[p.end] = [side === "r" ? r.x + r.w : r.x, r.y + r.h * (i + 1) / (list.length + 1)]; });
  }

  // A wire that names where it leaves (a field row of an entity box) leaves exactly there.
  for (const e of edges) if (e.outDy !== undefined) {
    const r = pos[e.from];
    e.out = [SIDES[e.route][0] === "r" ? r.x + r.w : r.x, r.y + Math.min(e.outDy, r.h - 6)];
  }

  // Each gutter holds vertical stretches, one lane each. A stretch meets the gutter's edges in stubs: on the left (L) or right (R) side, at a height.
  const stretches = {};
  const stretch = (g, e, key, stubs) => {
    const ys = stubs.map((s) => s.y);
    (stretches[g] ||= []).push({ e, key, stubs, lo: Math.min(...ys), hi: Math.max(...ys) });
  };
  for (const e of edges) {
    const o = e.out[1], i = e.in[1];
    if (e.route === "next") stretch(colOf(e.from), e, "x", [{ s: "L", y: o }, { s: "R", y: i }]);
    else if (e.route === "down") stretch(colOf(e.from), e, "x", [{ s: "L", y: o }, { s: "L", y: i }]);
    else if (e.route === "up") stretch(colOf(e.from) - 1, e, "x", [{ s: "R", y: o }, { s: "R", y: i }]);
    else if (e.route === "prev") stretch(colOf(e.to), e, "x", [{ s: "R", y: o }, { s: "L", y: i }]); // one column back: straight through the gutter, no detour below the boxes
    else if (e.route === "far") { stretch(e.ga, e, "xa", [{ s: "L", y: o }, { s: "R", y: e.y }]); stretch(e.gb, e, "xb", [{ s: "L", y: e.y }, { s: "R", y: i }]); }
    else { stretch(e.ga, e, "xa", [{ s: "R", y: o }, { s: "L", y: e.y }]); stretch(e.gb, e, "xb", [{ s: "R", y: e.y }, { s: "L", y: i }]); }
  }
  // A stub on the left crosses every lane left of its own that spans its height; on the right, every lane right of it.
  const crossings = (lanes) => {
    let n = 0;
    lanes.forEach((a, i) => { for (const st of a.stubs) for (let j = 0; j < lanes.length; j++) {
      if (j === i || (st.s === "L") !== (j < i)) continue;
      // a lane that ends within NEAR of this stub's height counts too: the two would run side by side and look like one wire
      if (st.y > lanes[j].lo - NEAR && st.y < lanes[j].hi + NEAR) n++;
    } });
    return n;
  };
  for (const [g, list] of Object.entries(stretches)) {
    // from a few sensible starting orders, swap neighbours while that removes crossings; keep the best result
    const improve = (lanes) => {
      let best = crossings(lanes), better = true, rounds = 0;
      while (better && rounds++ < 60) {
        better = false;
        for (let i = 0; i < lanes.length - 1; i++) {
          [lanes[i], lanes[i + 1]] = [lanes[i + 1], lanes[i]];
          const n = crossings(lanes);
          if (n < best) { best = n; better = true; } else [lanes[i], lanes[i + 1]] = [lanes[i + 1], lanes[i]];
        }
      }
      return { lanes, best };
    };
    const starts = [(p, q) => p.lo - q.lo || p.hi - q.hi, (p, q) => q.hi - p.hi || q.lo - p.lo, (p, q) => (p.hi - p.lo) - (q.hi - q.lo), (p, q) => (q.hi - q.lo) - (p.hi - p.lo)];
    const { lanes } = starts.map((f) => improve([...list].sort(f))).reduce((a, b) => (b.best < a.best ? b : a));
    // No lane runs close to a box: every wire keeps a straight run of INSET before its arrow head or after leaving the box.
    const [l, r] = gutter(+g), step = Math.min(15, (r - l - 2 * INSET) / Math.max(1, lanes.length - 1));
    lanes.forEach((st, i) => { st.e[st.key] = l + INSET + i * step; });
  }

  // Corner points of every wire.
  for (const e of edges) {
    const [x1, y1] = e.out, [x2, y2] = e.in;
    e.pts = corridor(e.route) ? [[x1, y1], [e.xa, y1], [e.xa, e.y], [e.xb, e.y], [e.xb, y2], [x2, y2]] : [[x1, y1], [e.x, y1], [e.x, y2], [x2, y2]];
  }

  // Drawing order: the main path on top, then the rest.
  const wires = [...edges].sort((p, q) => RANK[p.kind] - RANK[q.kind]);
  const segs = (e) => e.pts.slice(1).map((b, i) => ({ i, a: e.pts[i], b }));
  // Where a wire crosses one drawn before it, the later wire jumps over: a bridge at that point of its own segment.
  wires.forEach((topWire, j) => {
    topWire.hops = new Map();
    for (const under of wires.slice(0, j)) for (const s of segs(topWire)) for (const u of segs(under)) {
      const sh = s.a[1] === s.b[1], uh = u.a[1] === u.b[1];
      if (sh === uh) continue;
      const [hx, hy] = sh ? [u.a[0], s.a[1]] : [s.a[0], u.a[1]];
      const inside = (p, q, v) => v > Math.min(p, q) + 3 && v < Math.max(p, q) - 3;
      if (sh ? inside(s.a[0], s.b[0], hx) && inside(u.a[1], u.b[1], hy) : inside(s.a[1], s.b[1], hy) && inside(u.a[0], u.b[0], hx)) {
        const t = Math.abs(sh ? hx - s.a[0] : hy - s.a[1]);
        (topWire.hops.get(s.i) || topWire.hops.set(s.i, []).get(s.i)).push(t);
      }
    }
  });

  function wirePath(pts, hops) {
    const len = (i) => Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    const corner = (k) => (k <= 0 || k >= pts.length - 1 ? 0 : Math.min(R, len(k - 1) / 2, len(k) / 2));
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const L = len(i);
      if (L < 0.5) continue;
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1], ux = (bx - ax) / L, uy = (by - ay) / L;
      const r0 = corner(i), r1 = corner(i + 1), sweep = ux > 0 || uy > 0 ? 1 : 0;
      // crossings close together share one long bridge instead of a row of small ones
      const spans = [];
      const guard = i === pts.length - 2 ? 16 : 0; // the last run ends in an arrow head: no bridge right behind it
      for (const t of (hops.get(i) || []).filter((t) => t >= r0 + H + 1 && t <= L - r1 - H - 1 - guard).sort((p, q) => p - q)) {
        const last = spans[spans.length - 1];
        if (last && t - H <= last[1] + 4) last[1] = t + H; else spans.push([t - H, t + H]);
      }
      for (const [t0, t1] of spans) d += ` L${ax + ux * t0},${ay + uy * t0} A${(t1 - t0) / 2},${H} 0 0 ${sweep} ${ax + ux * t1},${ay + uy * t1}`;
      if (r1) {
        const [cx, cy] = pts[i + 2], L2 = Math.hypot(cx - bx, cy - by);
        d += ` L${bx - ux * r1},${by - uy * r1} Q${bx},${by} ${bx + (cx - bx) / L2 * r1},${by + (cy - by) / L2 * r1}`;
      } else d += ` L${bx - ux * 3},${by - uy * 3}`;
    }
    return d;
  }

  let out = `<defs>${Object.keys(RANK).map((k) => `<marker id="sa-${k}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" class="m-${k}"/></marker>`).join("")}</defs>`;
  if (showHeads) columns.forEach((c, i) => {
    const room = Math.floor(COL_W / 7.2), t = c.title.length > room ? `${c.title.slice(0, room - 1)}…` : c.title;
    out += `<text x="${colX(i)}" y="${30}" class="colhead"><tspan class="colno">${String(i + 1).padStart(2, "0")}</tspan> ${esc(t)}<title>${esc(c.title)}</title></text>`;
  });
  for (const e of wires) {
    const d = wirePath(e.pts, e.hops);
    const longest = segs(e).reduce((m, s) => (Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) ? s : m));
    const mid = [(longest.a[0] + longest.b[0]) / 2, (longest.a[1] + longest.b[1]) / 2];
    // the wide stroke in the canvas colour is the insulation that makes a wire on top hide the one below
    out += `<g class="e k-${e.kind}" data-from="${esc(e.from)}" data-to="${esc(e.to)}"><title>${esc(e.labels.join("\n"))}</title>
      <path d="${d}" class="ins"/><path d="${d}" class="wire" marker-end="url(#sa-${e.kind})"/>
      ${e.no ? `<circle cx="${mid[0]}" cy="${mid[1]}" r="9.5" class="no"/><text x="${mid[0]}" y="${mid[1] + 3.5}" text-anchor="middle" class="notext">${e.no}</text>` : ""}</g>`;
  }
  for (const n of nodes) {
    if (n.body !== undefined) {
      const p = pos[n.key];
      out += `<g class="snode" data-key="${esc(n.key)}" transform="translate(${p.x},${p.y})"><rect x="3" y="4" width="${p.w}" height="${p.h}" rx="10" class="shadow"/><rect width="${p.w}" height="${p.h}" rx="10" class="box"/>${n.body}</g>`;
      continue;
    }
    const p = pos[n.key], room = Math.floor((COL_W - 24) / 7.4), t = n.title.length > room ? `${n.title.slice(0, room - 1)}…` : n.title;
    let bx = p.x + 12;
    const badges = n.badges.map((b) => { const w = b.text.length * 6.6 + 14; const g = `<g class="bd ${b.cls}"><rect x="${bx}" y="${p.y + p.h - 26}" width="${w}" height="18" rx="9"/><text x="${bx + w / 2}" y="${p.y + p.h - 13}" text-anchor="middle">${esc(b.text)}</text></g>`; bx += w + 6; return g; }).join("");
    out += `<g class="snode" data-key="${esc(n.key)}"><rect x="${p.x + 3}" y="${p.y + 4}" width="${p.w}" height="${p.h}" rx="10" class="shadow"/><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="10" class="box"/>
      <text x="${p.x + 12}" y="${p.y + 22}" class="nm">${esc(t)}<title>${esc(n.title)}</title></text><text x="${p.x + 12}" y="${p.y + 38}" class="sb">${esc(n.sub)}</text>${badges}</g>`;
  }
  const width = colX(columns.length - 1) + COL_W + COL_GAP, height = bottom + 40 + bottomLanes * 15;
  return { svg: `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Peta keadaan">${out}</svg>`, width, height };
}
