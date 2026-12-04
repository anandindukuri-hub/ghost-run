// The ghost rules: each turns one wrong idea into a one line change over the TypeScript AST.
// Reads the syntax tree only. No type checking.
import ts from "typescript";
import type { RuleId } from "../src/engine/types.ts";

// One changed spot, in file line numbering (the same numbering as Room.line and Room.code).
export type Splice = { line: number; before: string; after: string };

// A rule reads the function node and the source file and returns one splice or null.
export type Rule = (fn: ts.FunctionLikeDeclaration, source: ts.SourceFile) => Splice | null;

// One place a rule could change: replace text [start, end) with text.
// at is the spot's place in source order (the operator or method name).
export type Edit = { at: number; start: number; end: number; text: string };

function lineText(source: ts.SourceFile, line: number): { start: number; text: string } {
  const starts = source.getLineStarts();
  const start = starts[line];
  const end = line + 1 < starts.length ? starts[line + 1] : source.text.length;
  return { start, text: source.text.slice(start, end).replace(/\r?\n$/, "") };
}

// The splice for an edit, or null when the edit does not sit on one line.
function spliceOf(source: ts.SourceFile, edit: Edit): Splice | null {
  const line = source.getLineAndCharacterOfPosition(edit.start).line;
  if (source.getLineAndCharacterOfPosition(edit.end).line !== line) return null;
  const { start, text } = lineText(source, line);
  const after = text.slice(0, edit.start - start) + edit.text + text.slice(edit.end - start);
  return { line: line + 1, before: text, after };
}

// Every edit the match finds in the function, then the first in source order that fits on one line.
export function firstSplice(
  fn: ts.FunctionLikeDeclaration,
  source: ts.SourceFile,
  match: (node: ts.Node) => Edit | null,
): Splice | null {
  const edits: Edit[] = [];
  const visit = (node: ts.Node): void => {
    const edit = match(node);
    if (edit) edits.push(edit);
    ts.forEachChild(node, visit);
  };
  ts.forEachChild(fn, visit);
  edits.sort((a, b) => a.at - b.at);
  for (const edit of edits) {
    const splice = spliceOf(source, edit);
    if (splice) return splice;
  }
  return null;
}

function isBinary(node: ts.Node, op: ts.SyntaxKind): node is ts.BinaryExpression {
  return ts.isBinaryExpression(node) && node.operatorToken.kind === op;
}

// x.sort() becomes x.sort((a, b) => a - b).
const sortNumeric: Rule = (fn, source) =>
  firstSplice(fn, source, (node) => {
    if (!ts.isCallExpression(node) || node.arguments.length > 0) return null;
    const callee = node.expression;
    if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "sort") return null;
    const args = node.arguments;
    return { at: callee.name.getStart(source), start: args.pos, end: args.end, text: "(a, b) => a - b" };
  });

// a + b + c || d becomes a + b + (c || d).
const orPrecedence: Rule = (fn, source) =>
  firstSplice(fn, source, (node) => {
    if (!isBinary(node, ts.SyntaxKind.BarBarToken)) return null;
    const sum = node.left;
    if (!isBinary(sum, ts.SyntaxKind.PlusToken) || !isBinary(sum.left, ts.SyntaxKind.PlusToken)) return null;
    const start = sum.right.getStart(source);
    const text = `(${source.text.slice(start, node.end)})`;
    return { at: node.operatorToken.getStart(source), start, end: node.end, text };
  });

// A reference to the name, not a property name such as the b in a.b or { b: 1 }.
function isNameUse(node: ts.Node, name: string): boolean {
  if (!ts.isIdentifier(node) || node.text !== name) return false;
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false;
  if (ts.isPropertyAssignment(parent) && parent.name === node) return false;
  return true;
}

function usedAfter(fn: ts.FunctionLikeDeclaration, name: string, pos: number): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (found || node.end <= pos) return;
    if (node.pos >= pos && isNameUse(node, name)) found = true;
    else ts.forEachChild(node, visit);
  };
  if (fn.body) visit(fn.body);
  return found;
}

// x.sort(...) whose result is used, with x used again later, becomes [...x].sort(...).
const sortCopy: Rule = (fn, source) =>
  firstSplice(fn, source, (node) => {
    if (!ts.isCallExpression(node) || ts.isExpressionStatement(node.parent)) return null;
    const callee = node.expression;
    if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "sort") return null;
    const target = callee.expression;
    if (!ts.isIdentifier(target) || !usedAfter(fn, target.text, node.end)) return null;
    const start = target.getStart(source);
    return { at: callee.name.getStart(source), start, end: target.end, text: `[...${target.text}]` };
  });

function negativeNumber(node: ts.Expression): ts.NumericLiteral | null {
  if (!ts.isPrefixUnaryExpression(node) || node.operator !== ts.SyntaxKind.MinusToken) return null;
  return ts.isNumericLiteral(node.operand) ? node.operand : null;
}

// s.slice(a, b) and s.substring(a, b) include the end: -1 drops the end, any other b becomes b + 1.
const sliceInclusive: Rule = (fn, source) =>
  firstSplice(fn, source, (node) => {
    if (!ts.isCallExpression(node) || node.arguments.length !== 2) return null;
    const callee = node.expression;
    if (!ts.isPropertyAccessExpression(callee)) return null;
    if (callee.name.text !== "slice" && callee.name.text !== "substring") return null;
    const [first, end] = node.arguments;
    if (ts.isSpreadElement(first) || ts.isSpreadElement(end)) return null;
    const at = callee.name.getStart(source);
    const negative = negativeNumber(end);
    if (negative && Number(negative.text) === 1) return { at, start: first.end, end: end.end, text: "" };
    const start = end.getStart(source);
    const text = source.text.slice(start, end.end);
    const bare = negative || ts.isIdentifier(end) || ts.isNumericLiteral(end);
    return { at, start, end: end.end, text: `${bare ? text : `(${text})`} + 1` };
  });

function isOrAnd(node: ts.Node): boolean {
  return isBinary(node, ts.SyntaxKind.BarBarToken) || isBinary(node, ts.SyntaxKind.AmpersandAmpersandToken);
}

// v || fallback becomes v ?? fallback. JavaScript rejects ?? mixed with a bare || or &&,
// so a bare || or && operand or parent gets parentheses that keep the original grouping.
const orKeepsZero: Rule = (fn, source) =>
  firstSplice(fn, source, (node) => {
    if (!isBinary(node, ts.SyntaxKind.BarBarToken)) return null;
    const op = node.operatorToken;
    const at = op.getStart(source);
    const wrapNode = isOrAnd(node.parent);
    if (!wrapNode && !isOrAnd(node.left) && !isOrAnd(node.right)) return { at, start: at, end: op.end, text: "??" };
    const side = (part: ts.Expression): string => {
      const text = source.text.slice(part.getStart(source), part.end);
      return isOrAnd(part) ? `(${text})` : text;
    };
    const start = node.left.getStart(source);
    const leftGap = source.text.slice(node.left.end, at);
    const rightGap = source.text.slice(op.end, node.right.getStart(source));
    const text = `${side(node.left)}${leftGap}??${rightGap}${side(node.right)}`;
    return { at, start, end: node.end, text: wrapNode ? `(${text})` : text };
  });

// Every name declared inside the function: variables, nested parameters, functions and classes.
function namesDeclaredIn(fn: ts.FunctionLikeDeclaration): Set<string> {
  const names = new Set<string>();
  const addName = (name: ts.BindingName): void => {
    if (ts.isIdentifier(name)) names.add(name.text);
    else for (const element of name.elements) if (!ts.isOmittedExpression(element)) addName(element.name);
  };
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) || ts.isParameter(node) || ts.isBindingElement(node)) addName(node.name);
    else if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) && node.name) names.add(node.name.text);
    ts.forEachChild(node, visit);
  };
  if (fn.body) visit(fn.body);
  return names;
}

// The function's parameters typed string. A name declared again inside the function does not count,
// so an inner variable or parameter with the same name never passes for the string parameter.
function stringParams(fn: ts.FunctionLikeDeclaration, source: ts.SourceFile): Set<string> {
  const inner = namesDeclaredIn(fn);
  const names = new Set<string>();
  for (const param of fn.parameters) {
    if (!ts.isIdentifier(param.name) || param.type?.getText(source) !== "string") continue;
    if (!inner.has(param.name.text)) names.add(param.name.text);
  }
  return names;
}

function isStringSide(node: ts.Expression, params: Set<string>): boolean {
  if (ts.isIdentifier(node)) return params.has(node.text);
  return ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node);
}

// a + b with a string side becomes Number(a) + Number(b).
const plusAdds: Rule = (fn, source) => {
  const params = stringParams(fn, source);
  return firstSplice(fn, source, (node) => {
    if (!isBinary(node, ts.SyntaxKind.PlusToken)) return null;
    if (!isStringSide(node.left, params) && !isStringSide(node.right, params)) return null;
    const start = node.left.getStart(source);
    const left = source.text.slice(start, node.left.end);
    const right = source.text.slice(node.right.getStart(source), node.right.end);
    const text = `Number(${left}) + Number(${right})`;
    return { at: node.operatorToken.getStart(source), start, end: node.end, text };
  });
};

// The fixed rule order (design Decision 1). Room.ghosts keeps this order.
export const RULES: { id: RuleId; rule: Rule }[] = [
  { id: "sort-numeric", rule: sortNumeric },
  { id: "or-precedence", rule: orPrecedence },
  { id: "sort-copy", rule: sortCopy },
  { id: "slice-inclusive", rule: sliceInclusive },
  { id: "or-keeps-zero", rule: orKeepsZero },
  { id: "plus-adds", rule: plusAdds },
];

// Run every rule on one function in RULES order and return the splices that apply.
export function ghostsFor(
  fn: ts.FunctionLikeDeclaration,
  source: ts.SourceFile,
): { id: RuleId; splice: Splice }[] {
  const found: { id: RuleId; splice: Splice }[] = [];
  for (const { id, rule } of RULES) {
    const splice = rule(fn, source);
    if (splice) found.push({ id, splice });
  }
  return found;
}

// Replace the single line at splice.line (counted from roomLine) with splice.after.
// Room.code may start partway into its first file line, so that line keeps only its tail.
export function applySplice(code: string, roomLine: number, splice: Splice): string {
  if (/[\n\r\u2028\u2029]/.test(splice.after)) {
    throw new Error(`Line ${splice.line} of the change holds a line break.`);
  }
  const lines = code.split("\n");
  const index = splice.line - roomLine;
  if (index < 0 || index >= lines.length) throw new Error(`Line ${splice.line} is not in this function.`);
  const cr = lines[index].endsWith("\r") ? "\r" : "";
  const current = cr ? lines[index].slice(0, -1) : lines[index];
  const cut = splice.before.length - current.length;
  if (cut < 0 || !splice.before.endsWith(current) || (cut > 0 && index > 0)) {
    throw new Error(`Line ${splice.line} does not match the ghost's before text.`);
  }
  if (splice.after.slice(0, cut) !== splice.before.slice(0, cut)) {
    throw new Error(`The ghost changes text before the function starts on line ${splice.line}.`);
  }
  lines[index] = splice.after.slice(cut) + cr;
  return lines.join("\n");
}
