// The Flip_Writer in design.md: finds the inputs the student's ghost explains and names the files.
import { decode } from "./encode.ts";
import type { Attempt } from "./fit.ts";
import { grade } from "./grade.ts";
import { holdsFunction, printString, printValue } from "./literal.ts";
import type { Ghost, Room, RuleId } from "./types.ts";

// The bodies the page sends. Shared by the page and the Local_Server.
export type FlipRequest = {
  roomId: string;
  rule: string;
  answers: { index: number; answer: string }[]; // answer in the Tagged encoding
  write: boolean;
};
export type FlipFile = { path: string; text: string; exists: boolean };
export type FlipReply = {
  files: FlipFile[]; // write false: each file it would write. write true: empty
  written: string[]; // write true: each file it wrote, repo relative
  message?: string; // the not exported message or the function value message
  install?: string; // "npm install --save-dev vitest"
};
export type StateBody = { roomId: string; attempts: Attempt[]; ghosts: RuleId[]; beaten: RuleId[] };

export const FUNCTION_VALUE = "A test cannot check a function value.";

export type Split = { matched: number[]; unchanged: number[] };

export type FlipFacts = {
  room: Room;
  ghost: Ghost;
  answers: Map<number, unknown>; // decoded, by input index
  args: Map<number, unknown[]>; // decoded argument arrays for every index in split
  split: Split;
};
export type FlipTexts = { ok: true; test: string; handoff: string } | { ok: false; message: string };

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const TEST_DIR = ["tests", "ghost-run"];

export function isIdentifier(name: string): boolean {
  return IDENTIFIER.test(name);
}

export function testPath(name: string): string {
  return TEST_DIR.join("/") + "/" + name + ".test.ts";
}

export function handoffPath(name: string): string {
  return ".ghost-run/bugs/" + name + ".md";
}

// Drops the last extension of the last part. A name like ".env" has no extension.
function dropExtension(part: string): string {
  const dot = part.lastIndexOf(".");
  return dot > 0 ? part.slice(0, dot) : part;
}

// The path from tests/ghost-run/ to Room.file, without its extension.
export function importPath(file: string): string {
  const parts = file.split("/");
  parts[parts.length - 1] = dropExtension(parts[parts.length - 1]);
  let shared = 0;
  while (shared < TEST_DIR.length && shared < parts.length - 1 && parts[shared] === TEST_DIR[shared]) {
    shared++;
  }
  const ups: string[] = TEST_DIR.slice(shared).map(() => "..");
  const rel = [...ups, ...parts.slice(shared)].join("/");
  return rel.startsWith(".") ? rel : "./" + rel;
}

export function inputText(args: unknown[]): string {
  return args.map(printValue).join(", ");
}

function stored(list: (string | null)[] | undefined, index: number, what: string): string | null {
  if (list === undefined || list[index] === undefined) {
    throw new Error("The stored " + what + " for input " + index + " is missing.");
  }
  return list[index];
}

// Matched: answered, the ghost ran, the answer equals the ghost's result and not the code's.
// Unchanged: not Matched, the ghost ran and its result equals the code's.
export function splitInputs(room: Room, ghost: Ghost, answers: Map<number, unknown>): Split {
  const matched: number[] = [];
  const unchanged: number[] = [];
  for (let i = 0; i < room.inputs.length; i++) {
    const ghostText = stored(ghost.outputs, i, "ghost result");
    if (ghostText === null) continue;
    const realText = stored(room.outputs, i, "real result");
    if (realText === null) throw new Error("The stored real result for input " + i + " is missing.");
    const ghostValue = decode(ghostText);
    const realValue = decode(realText);
    if (answers.has(i)) {
      const answer = answers.get(i);
      if (grade(ghostValue, answer).equal && !grade(realValue, answer).equal) {
        matched.push(i);
        continue;
      }
    }
    if (grade(realValue, ghostValue).equal) unchanged.push(i);
  }
  return { matched, unchanged };
}

// One input's decoded values, read from the facts. Throws when one is missing.
type Row = { args: unknown[]; real: unknown; answer?: unknown };

function rowOf(facts: FlipFacts, index: number, matched: boolean): Row {
  const args = facts.args.get(index);
  if (args === undefined) throw new Error("The arguments for input " + index + " are missing.");
  const realText = stored(facts.room.outputs, index, "real result");
  if (realText === null) throw new Error("The stored real result for input " + index + " is missing.");
  const row: Row = { args, real: decode(realText) };
  if (matched) {
    if (!facts.answers.has(index)) throw new Error("The answer for input " + index + " is missing.");
    row.answer = facts.answers.get(index);
  }
  return row;
}

function rowHoldsFunction(row: Row): boolean {
  return row.args.some((arg) => holdsFunction(arg)) || holdsFunction(row.real) || holdsFunction(row.answer);
}

function isFraction(value: unknown): boolean {
  return typeof value === "number" && Number.isFinite(value) && !Number.isInteger(value);
}

function expectLine(name: string, row: Row): string {
  const call = "expect(" + name + "(" + inputText(row.args) + "))";
  const answer = printValue(row.answer);
  return isFraction(row.answer) ? call + ".toBeCloseTo(" + answer + ", 9);" : call + ".toEqual(" + answer + ");";
}

function itBlock(name: string, row: Row): string {
  return [
    "  it(" + printString(name + " gets " + inputText(row.args)) + ", () => {",
    "    " + expectLine(name, row),
    "  });",
  ].join("\n");
}

// Template literals keep the engine guard from reading these generated lines as imports.
function testText(room: Room, rows: Row[]): string {
  const name = room.name;
  const head = [
    `import { describe, expect, it } from ${printString("vitest")};`,
    `import { ${name} } from ${printString(importPath(room.file))};`,
    "",
    "describe(" + printString(name) + ", () => {",
  ].join("\n");
  const blocks = rows.map((row) => itBlock(name, row)).join("\n\n");
  return head + "\n" + blocks + "\n});\n";
}

// At least three backticks and one more than the longest run in either text.
export function fenceFor(before: string, after: string): string {
  let longest = 0;
  for (const run of (before + "\n" + after).match(/`+/g) ?? []) longest = Math.max(longest, run.length);
  return "`".repeat(Math.max(3, longest + 1));
}

// The file uses only line feeds, so a carriage return in the code becomes one.
function lineFeeds(text: string): string {
  return text.replace(/\r\n?/g, "\n");
}

function numbered(section: number, lines: string[]): string {
  return lines.map((line, i) => section + "." + (i + 1) + " " + line).join("\n\n");
}

// The Handoff_File text in Kiro's Bugfix form. Numbered lines are separated by blank lines.
function handoffText(room: Room, ghost: Ghost, matched: Row[], unchanged: Row[]): string {
  const name = room.name;
  const when = (row: Row) => "WHEN " + name + " gets " + inputText(row.args) + " THEN the system ";
  const current = matched.map((row) => when(row) + "returns " + printValue(row.real) + ".");
  const expected = matched.map((row) => when(row) + "SHALL return " + printValue(row.answer) + ".");
  const kept =
    unchanged.length > 0
      ? unchanged.map((row) => when(row) + "SHALL CONTINUE TO return " + printValue(row.real) + ".")
      : ["WHEN " + name + " gets an input whose result is already correct THEN the system SHALL CONTINUE TO return that result."];
  const before = lineFeeds(ghost.before);
  const after = lineFeeds(ghost.after);
  const fence = fenceFor(before, after);
  return [
    "# Bugfix Requirements Document",
    "",
    "## Introduction",
    "",
    name + " in " + room.file + " does not return what its author meant on the inputs below. Ghost Run wrote this from the author's answers.",
    "",
    "## Bug Analysis",
    "",
    "### Current Behavior (Defect)",
    "",
    numbered(1, current),
    "",
    "### Expected Behavior (Correct)",
    "",
    numbered(2, expected),
    "",
    "### Unchanged Behavior (Regression Prevention)",
    "",
    numbered(3, kept),
    "",
    "## Suggested Fix",
    "",
    "- File: " + room.file,
    "- Ghost rule: " + ghost.rule,
    "- Change line " + ghost.line + " from:",
    "",
    fence,
    before,
    fence,
    "",
    "- to:",
    "",
    fence,
    after,
    fence,
    "",
  ].join("\n");
}

// The Test_File text and the Handoff_File text, or the function value message.
export function buildFlip(facts: FlipFacts): FlipTexts {
  const matched = facts.split.matched.map((i) => rowOf(facts, i, true));
  const unchanged = facts.split.unchanged.map((i) => rowOf(facts, i, false));
  if ([...matched, ...unchanged].some(rowHoldsFunction)) return { ok: false, message: FUNCTION_VALUE };
  return {
    ok: true,
    test: testText(facts.room, matched),
    handoff: handoffText(facts.room, facts.ghost, matched, unchanged),
  };
}
