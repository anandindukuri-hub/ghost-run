// Finds the functions in one source file with the TypeScript compiler API. No type checking.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export const PLANTED_MARKER = "// ghost-run: planted";

// f() is plain. x.f(), x.a.f() and x["f"]() are member calls; object is the leftmost
// name (x), or null when that is not a plain name, as in g().f() or this.f().
export type Call =
  | { kind: "plain"; name: string }
  | { kind: "member"; object: string | null; name: string };

export type Param = { name: string; type: string };

export type FunctionNode = ts.FunctionDeclaration | ts.ArrowFunction | ts.FunctionExpression;

export type ParsedFunction = {
  name: string;
  line: number; // 1-based line of the statement start
  code: string; // statement text from its start to its end, leading comments left out
  params: Param[];
  returns: string; // return type text or "unknown"
  planted?: true;
  exportName: string | null; // the exported name, "default" for a default export, null when not exported
  calls: Call[]; // unique, outer calls before inner ones, nested functions included
  node: FunctionNode;
  statement: ts.Statement;
};

// imported is "default", "*" for a namespace import, or the original export name.
export type ImportBinding = { local: string; imported: string };
export type ParsedImport = { specifier: string; bindings: ImportBinding[] };

// export { a as b } from "m" and export * from "m". exported is "*" for export *.
export type ReExport = { specifier: string; bindings: { exported: string; imported: string }[] };

export type ParsedFile = {
  file: string; // repo relative, with forward slashes
  sourceFile: ts.SourceFile;
  functions: ParsedFunction[]; // top-level functions only
  imports: ParsedImport[]; // type-only imports left out
  reExports: ReExport[];
  loadTimeCalls: Call[]; // calls that run while the file loads, outside any function
  functionsFound: number; // every function with a body anywhere in the file
};

function scriptKind(file: string): ts.ScriptKind {
  const ext = path.extname(file).toLowerCase();
  if (ext === ".tsx") return ts.ScriptKind.TSX;
  if (ext === ".jsx") return ts.ScriptKind.JSX;
  if (ext === ".js" || ext === ".mjs" || ext === ".cjs") return ts.ScriptKind.JS;
  return ts.ScriptKind.TS;
}

// Functions, arrows, function expressions, methods, accessors and constructors that have a body.
function isFunctionWithBody(node: ts.Node): boolean {
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return true;
  const withBody =
    ts.isFunctionDeclaration(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node) ||
    ts.isConstructorDeclaration(node);
  return withBody && node.body !== undefined;
}

function unwrap(e: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e)) e = e.expression;
  return e;
}

function rootName(e: ts.Expression): string | null {
  e = unwrap(e);
  while (ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e)) e = unwrap(e.expression);
  return ts.isIdentifier(e) ? e.text : null;
}

function callOf(callee: ts.Expression): Call | null {
  const e = unwrap(callee);
  if (ts.isIdentifier(e)) return { kind: "plain", name: e.text };
  if (ts.isPropertyAccessExpression(e)) {
    return { kind: "member", object: rootName(e.expression), name: e.name.text };
  }
  if (ts.isElementAccessExpression(e) && ts.isStringLiteralLike(e.argumentExpression)) {
    return { kind: "member", object: rootName(e.expression), name: e.argumentExpression.text };
  }
  return null;
}

function addCall(calls: Call[], seen: Set<string>, call: Call | null): void {
  if (!call) return;
  const key = call.kind === "plain" ? call.name : `${call.object ?? ""}.${call.name}`;
  if (seen.has(`${call.kind}:${key}`)) return;
  seen.add(`${call.kind}:${key}`);
  calls.push(call);
}

function callsIn(root: ts.Node): Call[] {
  const calls: Call[] = [];
  const seen = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) addCall(calls, seen, callOf(node.expression));
    ts.forEachChild(node, visit);
  };
  visit(root);
  return calls;
}

// Calls outside every function. An IIFE's body runs at load time, so it is walked too.
function loadTimeCallsIn(sf: ts.SourceFile): Call[] {
  const calls: Call[] = [];
  const seen = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (isFunctionWithBody(node)) return;
    if (ts.isCallExpression(node)) {
      addCall(calls, seen, callOf(node.expression));
      const callee = unwrap(node.expression);
      if (ts.isFunctionExpression(callee) || ts.isArrowFunction(callee)) ts.forEachChild(callee, visit);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return calls;
}

function countFunctions(sf: ts.SourceFile): number {
  let count = 0;
  const visit = (node: ts.Node): void => {
    if (isFunctionWithBody(node)) count++;
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return count;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  if (!ts.canHaveModifiers(node)) return false;
  return (ts.getModifiers(node) ?? []).some((m) => m.kind === kind);
}

// Local name to exported name from export { a, b as c } and export default a.
function exportList(sf: ts.SourceFile): Map<string, string> {
  const names = new Map<string, string>();
  for (const st of sf.statements) {
    if (ts.isExportDeclaration(st) && !st.moduleSpecifier && !st.isTypeOnly && st.exportClause) {
      if (!ts.isNamedExports(st.exportClause)) continue;
      for (const el of st.exportClause.elements) {
        const local = (el.propertyName ?? el.name).text;
        if (!el.isTypeOnly && !names.has(local)) names.set(local, el.name.text);
      }
    } else if (ts.isExportAssignment(st) && !st.isExportEquals && ts.isIdentifier(st.expression)) {
      if (!names.has(st.expression.text)) names.set(st.expression.text, "default");
    }
  }
  return names;
}

function importsOf(sf: ts.SourceFile): ParsedImport[] {
  const out: ParsedImport[] = [];
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const clause = st.importClause;
    if (clause?.isTypeOnly) continue;
    const bindings: ImportBinding[] = [];
    if (clause?.name) bindings.push({ local: clause.name.text, imported: "default" });
    const named = clause?.namedBindings;
    if (named && ts.isNamespaceImport(named)) bindings.push({ local: named.name.text, imported: "*" });
    if (named && ts.isNamedImports(named)) {
      for (const el of named.elements) {
        if (!el.isTypeOnly) bindings.push({ local: el.name.text, imported: (el.propertyName ?? el.name).text });
      }
    }
    out.push({ specifier: st.moduleSpecifier.text, bindings });
  }
  return out;
}

function reExportsOf(sf: ts.SourceFile): ReExport[] {
  const out: ReExport[] = [];
  for (const st of sf.statements) {
    if (!ts.isExportDeclaration(st) || st.isTypeOnly || !st.moduleSpecifier) continue;
    if (!ts.isStringLiteral(st.moduleSpecifier)) continue;
    const clause = st.exportClause;
    const bindings: ReExport["bindings"] = [];
    if (!clause) bindings.push({ exported: "*", imported: "*" });
    else if (ts.isNamespaceExport(clause)) bindings.push({ exported: clause.name.text, imported: "*" });
    else {
      for (const el of clause.elements) {
        if (!el.isTypeOnly) bindings.push({ exported: el.name.text, imported: (el.propertyName ?? el.name).text });
      }
    }
    out.push({ specifier: st.moduleSpecifier.text, bindings });
  }
  return out;
}

// The top-level function a statement holds, or null.
function functionOf(st: ts.Statement): { name: string; node: FunctionNode } | null {
  if (ts.isFunctionDeclaration(st)) {
    return st.name && st.body ? { name: st.name.text, node: st } : null;
  }
  if (!ts.isVariableStatement(st)) return null;
  const list = st.declarationList;
  if (!(list.flags & ts.NodeFlags.Const) || list.declarations.length !== 1) return null;
  const decl = list.declarations[0];
  if (!ts.isIdentifier(decl.name) || !decl.initializer) return null;
  const init = unwrap(decl.initializer);
  if (!ts.isArrowFunction(init) && !ts.isFunctionExpression(init)) return null;
  return { name: decl.name.text, node: init };
}

function paramsOf(node: FunctionNode, sf: ts.SourceFile): Param[] {
  return node.parameters.map((p) => ({
    name: (p.dotDotDotToken ? "..." : "") + p.name.getText(sf),
    type: p.type ? p.type.getText(sf) : "unknown",
  }));
}

function isPlanted(sf: ts.SourceFile, line: number): boolean {
  if (line === 0) return false;
  const starts = sf.getLineStarts();
  return sf.text.slice(starts[line - 1], starts[line]).trim() === PLANTED_MARKER;
}

export function parseFile(file: string, text: string): ParsedFile {
  const rel = file.split(path.sep).join("/");
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, scriptKind(rel));
  const exported = exportList(sf);
  const functions: ParsedFunction[] = [];

  for (const st of sf.statements) {
    const found = functionOf(st);
    if (!found) continue;
    const start = st.getStart(sf);
    const line = sf.getLineAndCharacterOfPosition(start).line;
    let exportName = exported.get(found.name) ?? null;
    if (hasModifier(st, ts.SyntaxKind.ExportKeyword)) {
      exportName = hasModifier(st, ts.SyntaxKind.DefaultKeyword) ? "default" : found.name;
    }
    const fn: ParsedFunction = {
      name: found.name,
      line: line + 1,
      code: text.slice(start, st.end),
      params: paramsOf(found.node, sf),
      returns: found.node.type ? found.node.type.getText(sf) : "unknown",
      exportName,
      calls: callsIn(found.node),
      node: found.node,
      statement: st,
    };
    if (isPlanted(sf, line)) fn.planted = true;
    functions.push(fn);
  }

  return {
    file: rel,
    sourceFile: sf,
    functions,
    imports: importsOf(sf),
    reExports: reExportsOf(sf),
    loadTimeCalls: loadTimeCallsIn(sf),
    functionsFound: countFunctions(sf),
  };
}

// Reads and parses repo relative files under root. Repo code is read as text only.
export function parseFiles(root: string, files: string[]): { files: ParsedFile[]; functionsFound: number } {
  const parsed = files.map((file) => parseFile(file, fs.readFileSync(path.join(root, file), "utf8")));
  return { files: parsed, functionsFound: parsed.reduce((sum, f) => sum + f.functionsFound, 0) };
}
