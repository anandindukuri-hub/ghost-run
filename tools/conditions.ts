// Finds the read conditions in one function's AST. No type checking.
import ts from "typescript";

export type Condition =
  | "jsx"
  | "hooks"
  | "network"
  | "dom"
  | "package"
  | "files"
  | "async"
  | "timers"
  | "random"
  | "crypto"
  | "time"
  | "locale"
  | "bundle";

// The plain reasons shown on screen. They never name a file or a package.
export const REASONS: Record<Condition, string> = {
  jsx: "uses JSX",
  hooks: "uses React hooks or state",
  network: "calls the network",
  dom: "needs a browser",
  package: "uses a package",
  files: "needs files or Node",
  async: "uses async code",
  timers: "uses a timer",
  random: "uses random numbers",
  crypto: "uses crypto",
  time: "uses dates and time zones",
  locale: "uses language and region settings",
  bundle: "could not be bundled",
};

// When a function has several conditions, the first one here wins.
export const PRIORITY: Condition[] = [
  "jsx",
  "hooks",
  "network",
  "dom",
  "package",
  "files",
  "async",
  "timers",
  "random",
  "crypto",
  "time",
  "locale",
  "bundle",
];

const GLOBALS: Record<string, Condition> = {
  window: "dom",
  document: "dom",
  localStorage: "dom",
  sessionStorage: "dom",
  indexedDB: "dom",
  navigator: "dom",
  location: "dom",
  history: "dom",
  screen: "dom",
  alert: "dom",
  confirm: "dom",
  prompt: "dom",
  matchMedia: "dom",
  getComputedStyle: "dom",
  customElements: "dom",
  HTMLElement: "dom",
  MutationObserver: "dom",
  IntersectionObserver: "dom",
  ResizeObserver: "dom",
  fetch: "network",
  XMLHttpRequest: "network",
  WebSocket: "network",
  EventSource: "network",
  setTimeout: "timers",
  setInterval: "timers",
  setImmediate: "timers",
  clearTimeout: "timers",
  clearInterval: "timers",
  requestAnimationFrame: "timers",
  cancelAnimationFrame: "timers",
  requestIdleCallback: "timers",
  queueMicrotask: "timers",
  require: "files",
  process: "files",
  Buffer: "files",
  __dirname: "files",
  __filename: "files",
  Intl: "locale",
  crypto: "crypto",
};
const GLOBAL_OBJECTS = new Set(["globalThis", "self", "window"]);
const LOCAL_GETTERS = new Set(["getMonth", "getDate", "getDay", "getHours", "getFullYear"]);
const HOOK = /^use[A-Z]/;
const SETTER = /^set[A-Z]/;

// A top-level name used as a value, with the member read off it, as in ns.f().
export type Reference = { name: string; member: string | null };
export type Scan = { conditions: Set<Condition>; references: Reference[] };

function bindingNames(name: ts.BindingName, out: Set<string>): void {
  if (ts.isIdentifier(name)) out.add(name.text);
  else for (const el of name.elements) if (!ts.isOmittedExpression(el)) bindingNames(el.name, out);
}

// Every name declared inside the function, at any depth. A rough scope, good enough here.
function localNames(fn: ts.Node): Set<string> {
  const out = new Set<string>();
  const visit = (node: ts.Node): void => {
    if (ts.isParameter(node) || ts.isVariableDeclaration(node)) bindingNames(node.name, out);
    else if (
      (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isClassLike(node)) &&
      node.name
    ) {
      out.add(node.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(fn);
  return out;
}

// The names a file declares at its top level, imports included.
export function topLevelNames(sf: ts.SourceFile): Set<string> {
  const out = new Set<string>();
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st)) {
      const clause = st.importClause;
      if (clause?.name) out.add(clause.name.text);
      const named = clause?.namedBindings;
      if (named && ts.isNamespaceImport(named)) out.add(named.name.text);
      if (named && ts.isNamedImports(named)) for (const el of named.elements) out.add(el.name.text);
    } else if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) bindingNames(d.name, out);
    } else if (
      (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) || ts.isEnumDeclaration(st)) &&
      st.name
    ) {
      out.add(st.name.text);
    }
  }
  return out;
}

// True when the identifier reads a value, not when it names a member, a declaration or a label.
function isValueName(id: ts.Identifier): boolean {
  const p = id.parent;
  if (ts.isShorthandPropertyAssignment(p)) return p.name === id;
  if ("name" in p && p.name === id) return false;
  if (ts.isBindingElement(p) && p.propertyName === id) return false;
  if ((ts.isLabeledStatement(p) || ts.isBreakOrContinueStatement(p)) && p.label === id) return false;
  return !ts.isQualifiedName(p);
}

function memberOf(id: ts.Identifier): string | null {
  const p = id.parent;
  if (ts.isPropertyAccessExpression(p) && p.expression === id) return p.name.text;
  if (ts.isElementAccessExpression(p) && p.expression === id && ts.isStringLiteralLike(p.argumentExpression)) {
    return p.argumentExpression.text;
  }
  return null;
}

function isAsync(node: ts.Node): boolean {
  if (!ts.isFunctionLike(node) || !ts.canHaveModifiers(node)) return false;
  return (ts.getModifiers(node) ?? []).some((m) => m.kind === ts.SyntaxKind.AsyncKeyword);
}

function isJsx(node: ts.Node): boolean {
  return ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node);
}

export function scanFunction(fn: ts.Node, topNames: Set<string>): Scan {
  const locals = localNames(fn);
  const conditions = new Set<Condition>();
  const references: Reference[] = [];
  const seen = new Set<string>();
  const free = (name: string) => !locals.has(name) && !topNames.has(name);

  const member = (name: string) => {
    if (name.startsWith("toLocale") || name === "localeCompare") conditions.add("locale");
    if (LOCAL_GETTERS.has(name)) conditions.add("time");
  };

  const call = (node: ts.CallExpression) => {
    if (node.expression.kind === ts.SyntaxKind.ImportKeyword) conditions.add("async");
    let callee: ts.Expression = node.expression;
    while (ts.isParenthesizedExpression(callee) || ts.isNonNullExpression(callee)) callee = callee.expression;
    const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
    if (HOOK.test(name)) conditions.add("hooks");
    if (ts.isIdentifier(callee) && SETTER.test(name) && !GLOBALS[name] && !topNames.has(name)) {
      conditions.add("hooks");
    }
  };

  const reference = (id: ts.Identifier) => {
    const name = id.text;
    if (locals.has(name)) return;
    const prop = memberOf(id);
    if (topNames.has(name)) {
      const key = `${name}.${prop ?? ""}`;
      if (!seen.has(key)) references.push({ name, member: prop });
      seen.add(key);
      return;
    }
    const global = GLOBALS[name];
    if (global) conditions.add(global);
    if (prop && GLOBAL_OBJECTS.has(name) && GLOBALS[prop]) conditions.add(GLOBALS[prop]);
    if (name === "navigator" && prop === "sendBeacon") conditions.add("network");
    if (name === "Math" && prop === "random") conditions.add("random");
    if (name === "Date" && prop === "parse") conditions.add("time");
  };

  const visit = (node: ts.Node): void => {
    if (ts.isTypeNode(node) && !ts.isExpressionWithTypeArguments(node)) return;
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) return;
    if (isJsx(node)) conditions.add("jsx");
    if (isAsync(node) || ts.isAwaitExpression(node)) conditions.add("async");
    if (ts.isForOfStatement(node) && node.awaitModifier) conditions.add("async");
    if (ts.isCallExpression(node)) call(node);
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "Date") {
      if (free("Date") && (node.arguments?.length ?? 0) > 0) conditions.add("time");
    }
    if (ts.isPropertyAccessExpression(node)) member(node.name.text);
    if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) {
      member(node.argumentExpression.text);
    }
    if (ts.isIdentifier(node) && isValueName(node)) reference(node);
    ts.forEachChild(node, visit);
  };
  visit(fn);
  return { conditions, references };
}
