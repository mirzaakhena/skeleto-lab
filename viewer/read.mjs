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
      useCases.push({ name: fn.getName(), file: path, ...describe(docs), data: useCase.value ?? {}, error: useCase.error, planned: /TechDebt Planned/.test(fn.getText()), params, calls });
    }
    for (const fn of file.getFunctions()) {
      const docs = fn.getJsDocs();
      const gateway = marker(docs, "Gateway");
      if (!gateway.present) continue;
      gateways.push({ name: fn.getName(), file: path, ...describe(docs), data: gateway.value ?? {}, error: gateway.error, returns: fn.getReturnTypeNode()?.getText() ?? "?" });
    }
  }
  return { states, entities, useCases, gateways, valueTypes };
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
