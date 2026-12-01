// Reads the planned markers from TypeScript source. Only this file knows TypeScript; views take the plain data it returns.
import { Project, SyntaxKind } from "ts-morph";
import { relative, resolve } from "node:path";

/** The first line of a JSDoc description is the display title; the rest is the explanation (TEMUAN 21, item 9). */
export function splitDescription(text) {
  const lines = text.split("\n").map((line) => line.replace(/^\s*\*? ?/, "").trimEnd());
  while (lines.length > 0 && lines[0] === "") lines.shift();
  const title = lines.shift() ?? "";
  return { title: title.trim(), description: lines.join("\n").trim() };
}

function parseData(text) {
  const trimmed = (text ?? "").trim();
  if (trimmed === "") return { present: true, value: undefined };
  try { return { present: true, value: JSON.parse(trimmed) }; } catch (error) { return { present: true, value: undefined, error: String(error.message) }; }
}

/** The data of the marker `name` in these JSDoc blocks: `{present:false}` when there is none. */
function marker(jsDocs, name) {
  for (const doc of jsDocs) for (const tag of doc.getTags()) if (tag.getTagName() === name) return parseData(tag.getCommentText());
  return { present: false };
}

function describe(jsDocs) {
  return splitDescription(jsDocs.map((doc) => doc.getDescription()).join("\n"));
}

/** Whether a type node is a union of string literals, such as `"A" | "B"`. */
function isLiteralUnion(node) {
  if (node === undefined || node.getKindName() !== "UnionType") return false;
  return node.getTypeNodes().length > 1 && node.getTypeNodes().every((t) => t.getKindName() === "LiteralType" && t.getLiteral().getKindName() === "StringLiteral");
}

/** The members of a string-literal union, each with the JSDoc comment written before it. */
function unionMembers(alias) {
  const node = alias.getTypeNode();
  if (node === undefined) return [];
  const members = [];
  const pattern = /(?:(\/\*\*[\s\S]*?\*\/)\s*)?\|?\s*"(\w+)"/g;
  for (const match of node.getFullText().matchAll(pattern)) {
    const text = match[1] === undefined ? "" : match[1].replace(/^\/\*\*/, "").replace(/\*\/$/, "");
    members.push({ name: match[2], ...splitDescription(text) });
  }
  return members;
}

export function readApp(root) {
  const project = new Project({ skipAddingFilesFromTsConfig: true });
  project.addSourceFilesAtPaths(`${root}/**/*.ts`);
  // Plain top-level functions (not components): the domain logic a use case may call, such as `approve(loan, now)` in an entity file.
  const domainFns = [];
  for (const file of project.getSourceFiles()) {
    const path = relative(resolve(root), file.getFilePath());
    const entityTitle = file.getTypeAliases().map((a) => ({ a, docs: a.getJsDocs() })).find(({ docs }) => marker(docs, "Entity").present);
    for (const fn of file.getFunctions()) {
      const docs = fn.getJsDocs();
      if (fn.getName() === undefined || ["UseCase", "Gateway", "Config", "Wrapper"].some((m) => marker(docs, m).present)) continue;
      domainFns.push({ name: fn.getName(), file: path, ...describe(docs), module: entityTitle ? describe(entityTitle.docs).title || entityTitle.a.getName() : path.replace(/^.*\//, "").replace(/\.ts$/, ""), isEntity: entityTitle !== undefined });
    }
  }
  const domainNames = domainFns.map((d) => d.name);
  const states = [];
  const entities = [];
  const valueTypes = [];
  const useCases = [];
  const gateways = [];
  for (const file of project.getSourceFiles()) {
    const path = relative(resolve(root), file.getFilePath());
    for (const alias of file.getTypeAliases()) {
      const docs = alias.getJsDocs();
      const state = marker(docs, "State");
      if (state.present) states.push({ name: alias.getName(), file: path, ...describe(docs), data: state.value ?? {}, error: state.error, members: unionMembers(alias) });
    }
    // A union of string literals without @State is a value type: a named set of values a field may hold.
    for (const alias of file.getTypeAliases()) {
      const docs = alias.getJsDocs();
      if (marker(docs, "State").present || !isLiteralUnion(alias.getTypeNode())) continue;
      valueTypes.push({ name: alias.getName(), file: path, ...describe(docs), members: unionMembers(alias) });
    }
    for (const alias of file.getTypeAliases()) {
      const docs = alias.getJsDocs();
      const entity = marker(docs, "Entity");
      if (!entity.present) continue;
      const literal = alias.getTypeNode();
      const fields = literal?.getKindName() === "TypeLiteral" ? literal.getMembers().filter((m) => m.getKindName() === "PropertySignature").map((m) => {
        const fieldDocs = m.getJsDocs();
        const ref = marker(fieldDocs, "Ref");
        return { name: m.getName(), type: m.getTypeNode()?.getText() ?? "?", inlineLiterals: isLiteralUnion(m.getTypeNode()), optional: m.hasQuestionToken(), ...describe(fieldDocs), ref: ref.present ? (ref.value ?? {}) : undefined, refError: ref.error };
      }) : [];
      entities.push({ name: alias.getName(), file: path, ...describe(docs), data: entity.value ?? {}, error: entity.error, fields });
    }
    for (const fn of file.getFunctions()) {
      const docs = fn.getJsDocs();
      const useCase = marker(docs, "UseCase");
      if (!useCase.present) continue;
      const params = fn.getParameters().map((p) => ({ name: p.getName(), type: p.getTypeNode()?.getText() ?? "?" }));
      // The calls a use case makes on its dependencies, in the order they are written (branches are not followed).
      const calls = fn.getDescendantsOfKind(SyntaxKind.CallExpression)
        .map((call) => ({ call, target: call.getExpression() }))
        .filter(({ target }) => target.getKindName() === "PropertyAccessExpression" && params.some((p) => p.name === target.getExpression().getText()))
        .sort((a, b) => a.call.getStart() - b.call.getStart())
        .map(({ call, target }) => ({ param: target.getExpression().getText(), method: target.getName(), line: call.getStartLineNumber() }));
      const { flow, unusedSteps } = flowOfUseCase(fn, params.map((p) => p.name), domainNames);
      useCases.push({ name: fn.getName(), file: path, ...describe(docs), data: useCase.value ?? {}, error: useCase.error, planned: /TechDebt Planned/.test(fn.getText()), params, calls, flow, unusedSteps });
    }
    for (const fn of file.getFunctions()) {
      const docs = fn.getJsDocs();
      const gateway = marker(docs, "Gateway");
      if (!gateway.present) continue;
      gateways.push({ name: fn.getName(), file: path, ...describe(docs), data: gateway.value ?? {}, error: gateway.error, returns: fn.getReturnTypeNode()?.getText() ?? "?" });
    }
  }
  return { states, entities, useCases, gateways, valueTypes, domainFns };
}

const COMMENT = /^(\s*)\/\/\s*(Assumption|Recommendation|Decision|TechDebt)\s+(.*)$/;

/**
 * The comment markers of the plan: `// Assumption|Recommendation|Decision <id>: text`, and the debts
 * `// TechDebt <id>: question`, `// TechDebt Planned <layer>: reason`, `// TechDebt Shortcut: reason`.
 * Only the first line of a comment is read; a marker is one line.
 */
export function readMarkers(root) {
  const project = new Project({ skipAddingFilesFromTsConfig: true });
  project.addSourceFilesAtPaths(`${root}/**/*.ts`);
  const markers = [];
  const mentions = new Map();
  for (const file of project.getSourceFiles()) {
    const path = relative(resolve(root), file.getFilePath());
    const lines = file.getFullText().split("\n");
    lines.forEach((line, index) => {
      for (const id of line.match(/\b\d{12}\b/g) ?? []) mentions.set(id, [...(mentions.get(id) ?? []), { file: path, line: index + 1 }]);
      const match = COMMENT.exec(line);
      if (match === null) return;
      const [, , kind, rest] = match;
      const pos = file.compilerNode.getPositionOfLineAndCharacter(index, line.length);
      const node = file.getDescendantAtPos(pos);
      const owner = node?.getAncestors().find((a) => ["FunctionDeclaration", "TypeAliasDeclaration"].includes(a.getKindName()));
      const where = { file: path, line: index + 1, owner: owner?.getName?.() };
      if (kind === "TechDebt") {
        const planned = /^Planned\s+(\S+?):\s*(.*)$/.exec(rest), shortcut = /^Shortcut:\s*(.*)$/.exec(rest), gap = /^(\S+?):\s*(.*)$/.exec(rest);
        if (planned) markers.push({ kind: "Planned", layer: planned[1], text: planned[2], ...where });
        else if (shortcut) markers.push({ kind: "Shortcut", text: shortcut[1], ...where });
        else if (gap) markers.push({ kind: "Gap", id: gap[1], text: gap[2], ...where });
        else markers.push({ kind: "Malformed", text: rest, ...where });
      } else {
        const m = /^(\S+?):\s*(.*)$/.exec(rest);
        markers.push(m ? { kind, id: m[1], text: m[2], ...where } : { kind: "Malformed", text: `${kind} ${rest}`, ...where });
      }
    });
  }
  return { markers, mentions };
}

/** `anyone` is the one reserved actor: a use case that does not tell roles apart. Every other actor is shown as written. */
export const actorLabel = (actor) => (actor === "anyone" ? "Siapa saja" : actor ?? "?");

/** Actors with their use case counts, and the likely mistakes: a non-text actor, one used once (a typo?), or two spellings of one name. */
export function actorsOf(useCases) {
  const warnings = [];
  const counts = new Map();
  for (const u of useCases) {
    const actor = u.data.actor;
    if (typeof actor !== "string" || actor.trim() === "") { warnings.push(`${u.name}: actor harus satu teks, bukan ${actor === undefined ? "kosong" : JSON.stringify(actor)}`); continue; }
    counts.set(actor, (counts.get(actor) ?? 0) + 1);
  }
  const normal = (name) => name.toLowerCase().replace(/\s+/g, " ").trim();
  const byNormal = new Map();
  for (const name of counts.keys()) byNormal.set(normal(name), [...(byNormal.get(normal(name)) ?? []), name]);
  for (const names of byNormal.values()) if (names.length > 1) warnings.push(`aktor ditulis dengan beberapa ejaan: ${names.map((n) => `"${n}"`).join(", ")}`);
  if (counts.size > 1) for (const [name, n] of counts) if (n === 1 && name !== "anyone") warnings.push(`aktor "${name}" hanya dipakai satu use case; salah ketik?`);
  return { counts, warnings };
}

/**
 * Every transition of one state type, as the diagram and the sequence draw them. `from: null` is a birth.
 * A state that declares `"derivedFrom": {"state", "map"}` is computed from the other state: each transition of the source becomes
 * the transition between the mapped members, and is left out when both ends map to the same member. Nothing is written twice,
 * so the derived state cannot be forgotten by a use case. Mistakes come back in `warnings`.
 */
export function transitionsOf(app, state) {
  const warnings = [];
  const list = [];
  const push = (t) => list.push({ planned: false, main: false, timed: false, ...t });
  const explicit = (target) => {
    const out = [];
    for (const useCase of app.useCases) {
      for (const t of useCase.data.transitions ?? []) {
        if (t.state !== target.name) continue;
        for (const from of Array.isArray(t.from) ? t.from : [t.from ?? null]) {
          out.push({ from, to: t.to, label: useCase.title, useCase: useCase.name, actor: actorLabel(useCase.data.actor), kind: useCase.planned ? "planned" : t.main === true ? "main" : "use", planned: useCase.planned, main: t.main === true, timed: false });
        }
      }
    }
    for (const t of target.data.timed ?? []) out.push({ from: t.from, to: t.to, label: t.when, actor: "Sistem", kind: "timed", planned: false, main: false, timed: true });
    return out;
  };
  const derived = state.data.derivedFrom;
  if (derived === undefined) { explicit(state).forEach(push); return { list, warnings }; }

  const source = app.states.find((x) => x.name === derived?.state);
  const map = derived?.map;
  if (source === undefined || typeof map !== "object" || map === null) {
    warnings.push(`${state.name}: derivedFrom harus berbentuk {"state": "<tipe keadaan>", "map": {"<anggota sumber>": "<anggota ini>"}}${derived?.state ? `; keadaan sumber "${derived.state}" tidak ada` : ""}`);
    return { list, warnings };
  }
  for (const m of source.members) if (!(m.name in map)) warnings.push(`${state.name}: anggota ${source.name}.${m.name} belum dipetakan di derivedFrom`);
  for (const [from, to] of Object.entries(map)) {
    if (!source.members.some((m) => m.name === from)) warnings.push(`${state.name}: derivedFrom memetakan "${from}" yang bukan anggota ${source.name}`);
    if (!state.members.some((m) => m.name === to)) warnings.push(`${state.name}: derivedFrom memetakan ke "${to}" yang bukan anggota ${state.name}`);
  }
  for (const t of explicit(state).filter((x) => !x.timed)) warnings.push(`${state.name}: transisi "${t.label}" tidak perlu ditulis, keadaan ini dihitung dari ${source.name}`);
  const seen = new Set();
  for (const t of explicit(source)) {
    if (t.from === null) continue; // a birth of the source does not move the derived state
    const from = map[t.from], to = map[t.to];
    if (from === undefined || to === undefined || from === to) continue;
    const key = `${t.useCase ?? t.label}|${from}|${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    push({ ...t, from, to, label: t.label, via: source.name });
  }
  return { list, warnings };
}

// ---- the flow inside a use case: its basic control structure, read from the code, worded by `// Step:` comments ----

const STEP_COMMENT = /^\/\/\s*Step:\s*(.*?)\s*$/;
const squash = (text, max = 70) => { const t = text.replace(/\s+/g, " ").trim(); return t.length > max ? `${t.slice(0, max - 1)}…` : t; };

/**
 * The `// Step: <words>` comment directly above a statement (no blank line between), or undefined.
 * The structure always comes from the code; the comment only supplies the words a business reader would use for it.
 */
function stepOf(stmt, used) {
  const text = stmt.getSourceFile().getFullText();
  let boundary = stmt.getStart();
  const ranges = stmt.getLeadingCommentRanges();
  for (let i = ranges.length - 1; i >= 0; i--) {
    const range = ranges[i];
    if (/\n\s*\n/.test(text.slice(range.getEnd(), boundary))) return undefined; // a blank line: the comment is not about this statement
    const m = STEP_COMMENT.exec(range.getText());
    if (m !== null) { used.count++; return m[1]; }
    boundary = range.getPos(); // other comments (Decision, TechDebt) may sit between the Step and its statement
  }
  return undefined;
}

/**
 * Calls on the dependencies (`loans.findLoan(...)`) and on domain functions (`approve(loan, now)`) inside a node, in the order they run:
 * an inner call finishes before the call it is an argument of, so they are ordered by where they end. Nested functions are not followed.
 */
function dependencyCalls(node, params, domainNames) {
  const inNestedFunction = (call) => { if (call === node) return false; for (let at = call.getParent(); at !== undefined && at !== node; at = at.getParent()) if (["ArrowFunction", "FunctionExpression"].includes(at.getKindName())) return true; return false; };
  const found = [];
  for (const call of [...(node.getKindName() === "CallExpression" ? [node] : []), ...node.getDescendantsOfKind(SyntaxKind.CallExpression)]) { // the node may itself be the call, as in `switch (stageOf(x))`
    if (inNestedFunction(call)) continue;
    const callee = call.getExpression();
    if (callee.getKindName() === "PropertyAccessExpression" && params.includes(callee.getExpression().getText())) found.push({ call, node: { kind: "call", param: callee.getExpression().getText(), method: callee.getName(), line: call.getStartLineNumber() } });
    else if (callee.getKindName() === "Identifier" && domainNames.includes(callee.getText())) found.push({ call, node: { kind: "call", domain: true, method: callee.getText(), line: call.getStartLineNumber() } });
  }
  return found.sort((a, b) => a.call.getEnd() - b.call.getEnd()).map((f) => f.node);
}

const LOOPS = ["ForStatement", "ForOfStatement", "ForInStatement", "WhileStatement", "DoStatement"];

function flowOf(statements, params, used, depth, domainNames) {
  const nodes = [];
  for (const stmt of statements) {
    const kind = stmt.getKindName();
    const step = stepOf(stmt, used);
    if (kind === "IfStatement") {
      nodes.push(...dependencyCalls(stmt.getExpression(), params, domainNames)); // the condition runs before either branch
      const branches = [];
      for (let cur = stmt, first = true; cur !== undefined;) {
        const then = cur.getThenStatement();
        const label = first ? step ?? squash(cur.getExpression().getText()) : stepOf(cur, used) ?? squash(cur.getExpression().getText());
        const elseCalls = first ? [] : dependencyCalls(cur.getExpression(), params, domainNames);
        branches.push({ label, body: [...elseCalls, ...flowOf(then.getKindName() === "Block" ? then.getStatements() : [then], params, used, depth + 1, domainNames)] });
        first = false;
        const other = cur.getElseStatement();
        if (other === undefined) break;
        if (other.getKindName() === "IfStatement") { cur = other; continue; }
        branches.push({ label: "selain itu", body: flowOf(other.getKindName() === "Block" ? other.getStatements() : [other], params, used, depth + 1, domainNames) });
        break;
      }
      nodes.push({ kind: "alt", branches });
    } else if (LOOPS.includes(kind)) {
      const body = stmt.getStatement();
      const header = squash(stmt.getText().slice(0, body.getStart() - stmt.getStart()));
      nodes.push({ kind: "loop", label: step ?? header, body: [...dependencyCalls(stmt, params, domainNames).filter((c) => c.line < body.getStartLineNumber()), ...flowOf(body.getKindName() === "Block" ? body.getStatements() : [body], params, used, depth + 1, domainNames)] });
    } else if (kind === "ThrowStatement") {
      const arg = stmt.getExpression().getKindName() === "NewExpression" ? stmt.getExpression().getArguments()[0] : undefined;
      nodes.push({ kind: "throw", text: step ?? `galat: ${arg ? squash(arg.getText().replace(/^[`"']|[`"']$/g, ""), 50) : squash(stmt.getExpression().getText(), 50)}` });
    } else if (kind === "ContinueStatement") nodes.push({ kind: "jump", text: step ?? "lanjut ke berikutnya" });
    else if (kind === "BreakStatement") nodes.push({ kind: "jump", text: step ?? "keluar dari perulangan" });
    else if (kind === "Block") nodes.push(...flowOf(stmt.getStatements(), params, used, depth, domainNames));
    else if (kind === "TryStatement") {
      // try/catch is a frame with two branches; a try with only a finally is just its statements, followed by the finally
      const tried = flowOf(stmt.getTryBlock().getStatements(), params, used, depth + 1, domainNames);
      const caught = stmt.getCatchClause();
      if (caught) nodes.push({ kind: "alt", frameKind: "try", branches: [{ label: step ?? "coba", body: tried }, { label: "jika gagal", body: flowOf(caught.getBlock().getStatements(), params, used, depth + 1, domainNames) }] });
      else nodes.push(...tried);
      if (stmt.getFinallyBlock()) nodes.push(...flowOf(stmt.getFinallyBlock().getStatements(), params, used, depth, domainNames));
    } else if (kind === "SwitchStatement") {
      // one branch per case; cases that fall through to the next share its branch; the `break` that ends a case is not a jump
      const expr = squash(stmt.getExpression().getText(), 40);
      nodes.push(...dependencyCalls(stmt.getExpression(), params, domainNames));
      const branches = [];
      let pending = [];
      for (const clause of stmt.getClauses()) {
        pending.push(clause.getKindName() === "DefaultClause" ? "selain itu" : `${branches.length === 0 && pending.length === 0 ? `${expr} = ` : ""}${squash(clause.getExpression().getText(), 30)}`); // the expression is named once, on the first case
        const body = clause.getStatements().filter((x, i, all) => !(i === all.length - 1 && x.getKindName() === "BreakStatement"));
        if (clause.getStatements().length === 0) continue;
        branches.push({ label: pending.join(" atau "), body: flowOf(body, params, used, depth + 1, domainNames) });
        pending = [];
      }
      if (pending.length > 0) branches.push({ label: pending.join(" atau "), body: [] });
      if (step !== undefined && branches.length > 0) branches[0].label = `${step}: ${branches[0].label}`;
      nodes.push({ kind: "alt", frameKind: "switch", branches });
    } else if (["ExpressionStatement", "VariableStatement", "ReturnStatement"].includes(kind)) {
      const calls = dependencyCalls(stmt, params, domainNames);
      if (calls.length > 0) calls.forEach((c, i) => nodes.push(i === 0 && step !== undefined ? { ...c, step } : c));
      else if (step !== undefined) nodes.push({ kind: "note", text: step });
      if (kind === "ReturnStatement" && depth > 0) nodes.push({ kind: "jump", text: "selesai" });
    }
  }
  return nodes;
}

/** The flow of a use case: the statements of the function it returns. `unusedSteps` counts `// Step:` comments that did not land on a statement. */
export function flowOfUseCase(fn, params, domainNames = []) {
  const returned = fn.getBody()?.getStatements().find((s) => s.getKindName() === "ReturnStatement" && ["ArrowFunction", "FunctionExpression"].includes(s.getExpression()?.getKindName()));
  const inner = returned?.getExpression().getBody();
  if (inner === undefined || inner.getKindName() !== "Block") return { flow: [], unusedSteps: 0 };
  const used = { count: 0 };
  const flow = flowOf(inner.getStatements(), params, used, 0, domainNames);
  const total = (fn.getText().match(/\/\/\s*Step:/g) ?? []).length;
  return { flow, unusedSteps: total - used.count };
}
