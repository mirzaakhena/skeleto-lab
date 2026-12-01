// Reads the planned markers from TypeScript source. Only this file knows TypeScript; views take the plain data it returns.
import { Project } from "ts-morph";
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
  const useCases = [];
  for (const file of project.getSourceFiles()) {
    const path = relative(resolve(root), file.getFilePath());
    for (const alias of file.getTypeAliases()) {
      const docs = alias.getJsDocs();
      const state = marker(docs, "State");
      if (state.present) states.push({ name: alias.getName(), file: path, ...describe(docs), data: state.value ?? {}, error: state.error, members: unionMembers(alias) });
    }
    for (const alias of file.getTypeAliases()) {
      const docs = alias.getJsDocs();
      const entity = marker(docs, "Entity");
      if (!entity.present) continue;
      const literal = alias.getTypeNode();
      const fields = literal?.getKindName() === "TypeLiteral" ? literal.getMembers().filter((m) => m.getKindName() === "PropertySignature").map((m) => {
        const fieldDocs = m.getJsDocs();
        const ref = marker(fieldDocs, "Ref");
        return { name: m.getName(), type: m.getTypeNode()?.getText() ?? "?", optional: m.hasQuestionToken(), ...describe(fieldDocs), ref: ref.present ? (ref.value ?? {}) : undefined, refError: ref.error };
      }) : [];
      entities.push({ name: alias.getName(), file: path, ...describe(docs), data: entity.value ?? {}, error: entity.error, fields });
    }
    for (const fn of file.getFunctions()) {
      const docs = fn.getJsDocs();
      const useCase = marker(docs, "UseCase");
      if (!useCase.present) continue;
      useCases.push({ name: fn.getName(), file: path, ...describe(docs), data: useCase.value ?? {}, error: useCase.error, planned: /TechDebt Planned/.test(fn.getText()) });
    }
  }
  return { states, entities, useCases };
}
