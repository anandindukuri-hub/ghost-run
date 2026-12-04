// The Expose_Check in design.md. It decides whether one input tells the planted copy from the code.
import { grade } from "./grade.ts";

// One side's run, already decoded. A failure of kind "error" or "memory" is a throw.
export type Side = { ok: true; value: unknown } | { ok: false };
export type ExposeKind = "copyThrew" | "codeThrew" | "differ" | "same" | "bothThrew";
export type ExposeResult = { exposed: boolean; kind: ExposeKind; copy?: unknown; code?: unknown };

// Result words as parts. The screen draws a value with showValue and a code part in the code font.
export type Part = { text: string } | { value: unknown } | { code: string };

export type Span = { before: string; after: string };

export function exposeCheck(copy: Side, code: Side): ExposeResult {
  if (copy.ok && code.ok) {
    const equal = grade(copy.value, code.value).equal;
    return { exposed: !equal, kind: equal ? "same" : "differ", copy: copy.value, code: code.value };
  }
  if (code.ok) return { exposed: true, kind: "copyThrew", code: code.value };
  if (copy.ok) return { exposed: true, kind: "codeThrew", copy: copy.value };
  return { exposed: false, kind: "bothThrew" };
}

export function exposeParts(result: ExposeResult): Part[] {
  switch (result.kind) {
    case "copyThrew":
      return [
        { text: "The copy threw an error. The code returned " },
        { value: result.code },
        { text: "." },
      ];
    case "codeThrew":
      return [
        { text: "The copy returned " },
        { value: result.copy },
        { text: ". The code threw an error." },
      ];
    case "differ":
      return [
        { text: "The copy returned " },
        { value: result.copy },
        { text: ". The code returned " },
        { value: result.code },
        { text: "." },
      ];
    case "same":
      return [{ text: "The copy and the code both returned " }, { value: result.copy }, { text: "." }];
    case "bothThrew":
      return [{ text: "The copy and the code both threw an error." }];
  }
}

const isHigh = (c: number) => c >= 0xd800 && c <= 0xdbff;
const isLow = (c: number) => c >= 0xdc00 && c <= 0xdfff;

// True when a cut at i falls between the two halves of a surrogate pair.
function splitsPair(s: string, i: number): boolean {
  return i > 0 && i < s.length && isHigh(s.charCodeAt(i - 1)) && isLow(s.charCodeAt(i));
}

// The untrimmed cut: a = a.slice(0, start) + a.slice(start, endA) + a.slice(endA), and the same
// start with endB for b, where a.slice(endA) === b.slice(endB).
export function spanBounds(a: string, b: string): { start: number; endA: number; endB: number } {
  const shorter = Math.min(a.length, b.length);
  let p = 0;
  while (p < shorter && a[p] === b[p]) p++;
  if (splitsPair(a, p) || splitsPair(b, p)) p--;
  let s = 0;
  while (s < shorter - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  if (splitsPair(a, a.length - s) || splitsPair(b, b.length - s)) s--;
  let start = p;
  while (start > 0 && a[start - 1] !== " ") start--;
  return { start, endA: toSpace(a, a.length - s), endB: toSpace(b, b.length - s) };
}

// Moves right from i to the nearest space or the line end.
function toSpace(s: string, i: number): number {
  while (i < s.length && s[i] !== " ") i++;
  return i;
}

// Moves left from i past the spaces, then past the word beyond them.
function wordLeft(s: string, i: number): number {
  while (i > 0 && s[i - 1] === " ") i--;
  while (i > 0 && s[i - 1] !== " ") i--;
  return i;
}

// Moves right from i past the spaces, then past the word beyond them.
function wordRight(s: string, i: number): number {
  while (i < s.length && s[i] === " ") i++;
  return toSpace(s, i);
}

// Design Decision 11.
export function changedSpan(a: string, b: string): Span {
  let { start, endA, endB } = spanBounds(a, b);
  let before = a.slice(start, endA).trim();
  let after = b.slice(start, endB).trim();
  while ((before === "" || after === "") && (start > 0 || endA < a.length || endB < b.length)) {
    start = wordLeft(a, start);
    endA = wordRight(a, endA);
    endB = wordRight(b, endB);
    before = a.slice(start, endA).trim();
    after = b.slice(start, endB).trim();
  }
  return { before, after };
}

// The line at fileLine in each code text, both numbered from roomLine.
export function changedLines(roomCode: string, copyCode: string, roomLine: number, fileLine: number): Span {
  const at = fileLine - roomLine;
  const real = roomCode.split(/\r?\n/)[at] ?? "";
  const copy = copyCode.split(/\r?\n/)[at] ?? "";
  return changedSpan(real, copy);
}

export function changeParts(fileLine: number, span: Span): Part[] {
  return [
    { text: `The hidden change is on line ${fileLine}: ` },
    { code: span.before },
    { text: " became " },
    { code: span.after },
    { text: "." },
  ];
}
