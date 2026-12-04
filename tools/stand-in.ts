// Stand-in modules for packages and skipped files. Every export is a function that
// throws "needs <package>" only when called, so importing one does nothing.
import ts from "typescript";
import type { ParsedFile } from "./parse.ts";

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

// Members read from a namespace import, as ns.x or ns["x"].
function membersOf(sf: ts.SourceFile, locals: Set<string>): Set<string> {
  const out = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
      if (locals.has(node.expression.text)) out.add(node.name.text);
    } else if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression)) {
      const arg = node.argumentExpression;
      if (locals.has(node.expression.text) && ts.isStringLiteralLike(arg)) out.add(arg.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

// Every name any file imports from each stand-in. keyOf names the stand-in an import
// gets, or null for an own file or an empty module.
export function standInNames(
  files: ParsedFile[],
  keyOf: (from: string, specifier: string) => string | null,
): Map<string, Set<string>> {
  const names = new Map<string, Set<string>>();
  const add = (key: string, name: string) => {
    if (!names.has(key)) names.set(key, new Set());
    if (name !== "*" && name !== "default") names.get(key)!.add(name);
  };

  for (const f of files) {
    for (const imp of f.imports) {
      const key = keyOf(f.file, imp.specifier);
      if (key === null) continue;
      add(key, "*");
      const namespaces = new Set<string>();
      for (const b of imp.bindings) {
        if (b.imported === "*") namespaces.add(b.local);
        else add(key, b.imported);
      }
      if (namespaces.size > 0) for (const m of membersOf(f.sourceFile, namespaces)) add(key, m);
    }
    for (const re of f.reExports) {
      const key = keyOf(f.file, re.specifier);
      if (key === null) continue;
      for (const b of re.bindings) add(key, b.imported);
    }
  }
  return names;
}

// The default export is a Proxy: calling it, or any of its properties, throws.
export function standInCode(message: string, names: Iterable<string>): string {
  const lines = [
    `const message = ${JSON.stringify(message)};`,
    "const fail = function () { throw new Error(message); };",
    "const standIn = new Proxy(fail, { get: () => fail });",
    "export default standIn;",
  ];
  for (const name of names) {
    if (name === "default") continue;
    lines.push(`export { fail as ${IDENTIFIER.test(name) ? name : JSON.stringify(name)} };`);
  }
  return lines.join("\n") + "\n";
}
