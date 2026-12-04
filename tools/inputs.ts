// The input generator: builds candidate argument lists from a function's parameter types,
// runs the real function and each ghost on them inside QuickJS and stores the results.
import fc from "fast-check";
import type { QuickJSWASMModule } from "quickjs-emscripten-core";
import { readAnswer } from "../src/engine/answer.ts";
import { decode } from "../src/engine/encode.ts";
import { grade } from "../src/engine/grade.ts";
import { runInSandbox } from "../src/engine/sandbox.ts";
import type { RunOptions, RunResult } from "../src/engine/sandbox.ts";
import type { Ghost, Room } from "../src/engine/types.ts";

// The fixed candidates (Requirements 10.2 through 10.5).
export const NUMBER_CANDIDATES: readonly number[] = [0, 1, -1, 2, 9, 10, 0.5];
export const STRING_CANDIDATES: readonly string[] = ["", "a", "Ana", "wait...", "7 PM"];
export const BOOLEAN_CANDIDATES: readonly boolean[] = [true, false];
export const ARRAY_CANDIDATES: readonly (readonly number[])[] = [
  [],
  [1],
  [10, 9, 2],
  [100, 25, 3],
  [5, 40, 300],
  [1, 10, 2],
  [3, 1, 2],
  [0, 5],
];

export const MAX_GENERATED = 64;

type Kind = "number" | "string" | "boolean" | "array";
type Scalar = "number" | "string" | "boolean";
type Candidate = number | string | boolean | readonly (number | string | boolean)[];

const SCALAR = /^(number|string|boolean)$/;
const ARRAY_FORMS = [
  /^(?:readonly\s+)?\(?\s*(number|string|boolean)\s*\)?\s*\[\]$/,
  /^(?:Readonly)?Array\s*<\s*(number|string|boolean)\s*>$/,
];

// The kind of a declared type text, or null when it is not one the generator handles (Requirement 10.1).
export function kindOf(type: string): Kind | null {
  const text = type.trim();
  const scalar = SCALAR.exec(text);
  if (scalar) return scalar[1] as Kind;
  return ARRAY_FORMS.some((form) => form.test(text)) ? "array" : null;
}

// The element kind of an array type text, or null when it is not an array kindOf accepts.
function elementOf(type: string): Scalar | null {
  const text = type.trim();
  for (const form of ARRAY_FORMS) {
    const match = form.exec(text);
    if (match) return match[1] as Scalar;
  }
  return null;
}

function candidatesOf(kind: Kind): readonly Candidate[] {
  if (kind === "number") return NUMBER_CANDIDATES;
  if (kind === "string") return STRING_CANDIDATES;
  if (kind === "boolean") return BOOLEAN_CANDIDATES;
  return ARRAY_CANDIDATES;
}

// JavaScript literal text for one candidate value. Numbers are finite here. JSON would
// write -0 as 0, so -0 is written as is.
function literal(value: Candidate): string {
  if (Array.isArray(value)) return `[${value.map((v) => literal(v)).join(", ")}]`;
  if (Object.is(value, -0)) return "-0";
  return JSON.stringify(value);
}

function argsLiteral(args: readonly Candidate[]): string {
  return `[${args.map((a) => literal(a)).join(", ")}]`;
}

// Every combination of one value from each list, in order, the first list varying slowest.
function combinations(lists: readonly (readonly Candidate[])[]): Candidate[][] {
  let rows: Candidate[][] = [[]];
  for (const list of lists) rows = rows.flatMap((row) => list.map((value) => [...row, value]));
  return rows;
}

// Candidate argument lists from the parameter types (Requirement 10). Null when the function
// does not meet the one to three parameter rule (Requirement 11).
export function candidates(params: { name: string; type: string }[]): string[] | null {
  if (params.length < 1 || params.length > 3) return null;
  const kinds = params.map((p) => kindOf(p.type));
  if (kinds.some((k) => k === null)) return null;
  const lists = (kinds as Kind[]).map((k) => candidatesOf(k));
  const chosen = lists.length === 1 ? lists : lists.map((list) => list.slice(0, 4));
  return combinations(chosen).slice(0, MAX_GENERATED).map(argsLiteral);
}

// The seeded draw (Requirement 13.3).
export const DRAW_RUNS = 200;
export const DRAW_SEED = 20261204;

// Finite numbers only, so every drawn value has literal text that reads back the same.
function scalarArb(kind: Scalar): fc.Arbitrary<number | string | boolean> {
  if (kind === "number") {
    return fc.oneof(fc.integer(), fc.double({ noNaN: true, noDefaultInfinity: true }));
  }
  return kind === "string" ? fc.string() : fc.boolean();
}

function paramArb(type: string): fc.Arbitrary<Candidate> {
  const element = elementOf(type);
  if (element !== null) return fc.array(scalarArb(element));
  return scalarArb(kindOf(type) as Scalar);
}

// The 200 drawn argument lists in sample order, written as argument list literals.
// Null when the function does not meet the parameter rule (Requirement 13.6).
export function drawArgs(params: { name: string; type: string }[]): string[] | null {
  if (candidates(params) === null) return null;
  const arb = fc.tuple(...params.map((p) => paramArb(p.type)));
  return fc.sample(arb, { numRuns: DRAW_RUNS, seed: DRAW_SEED }).map(argsLiteral);
}

// A function the Analyzer passes in: its params, its real bundle and the ghosts added for it.
export type RoomDraft = Room & { ghosts: GhostDraft[] };
export type GhostDraft = Ghost & { bundle: string };

// The result of proving and keeping inputs for one function.
export type InputResult = {
  tier: "run" | "read";
  why?: string; // set when the real function failed on every input (Decision 5)
  inputs: string[]; // kept argument list literals, in order
  outputs: string[]; // the real function's encoded result per kept input
  ghosts: Ghost[]; // the ghosts that stayed, each with Ghost.outputs filled
  proven: number; // ghosts kept
  dropped: number; // ghosts dropped
  runs: number; // sandbox runs, for the summary line
  runSeconds: number; // total seconds those runs took
};

// The budget for a generated input. A prepared input gets the sandbox default (Decision 4).
export const GENERATED_BUDGET_MS = 200;
export const MAX_KEPT = 8;

// One input in input order. prepared is true for an input from the inputs file.
export type PlannedInput = { args: string; prepared: boolean };

// One row of the run table: the real result, each ghost's result in the draft's ghost order
// and whether that ghost is a Witness on this input. A ghost result with ok false is a Ghost_Throw.
export type InputRun = PlannedInput & { real: RunResult; ghosts: RunResult[]; witness: boolean[] };

// A row where the real function returned.
export type UsableRun = InputRun & { real: Extract<RunResult, { ok: true }> };

export type RunTable = { rows: InputRun[]; runs: number; runSeconds: number };

// Input order: the prepared inputs in file order, then the generated candidates in the order
// candidates built them. A function outside the parameter rule keeps only its prepared inputs.
export function planInputs(draft: RoomDraft, prepared: string[]): PlannedInput[] {
  const generated = candidates(draft.params) ?? [];
  return [
    ...prepared.map((args) => ({ args, prepared: true })),
    ...generated.map((args) => ({ args, prepared: false })),
  ];
}

// Runs the real function and every ghost on every input inside QuickJS, counting each run
// and its seconds. A host failure throws, as runInSandbox does.
export function runInputs(
  quickjs: QuickJSWASMModule,
  draft: RoomDraft,
  inputs: PlannedInput[],
): RunTable {
  const bundle = realBundle(draft);
  const table: RunTable = { rows: [], runs: 0, runSeconds: 0 };
  for (const input of inputs) {
    const real = timedRun(quickjs, table, bundle, input);
    const ghosts = draft.ghosts.map((ghost) => timedRun(quickjs, table, ghost.bundle, input));
    const witness = ghosts.map((result) => isWitness(real, result));
    table.rows.push({ ...input, real, ghosts, witness });
  }
  return table;
}

function realBundle(draft: RoomDraft): string {
  if (draft.bundle === undefined) throw new Error(`${draft.id} has no bundle to run.`);
  return draft.bundle;
}

// One run, added to the table's count and seconds.
function timedRun(quickjs: QuickJSWASMModule, table: RunTable, code: string, input: PlannedInput): RunResult {
  const started = performance.now();
  const result = runOne(quickjs, code, input);
  table.runs++;
  table.runSeconds += (performance.now() - started) / 1000;
  return result;
}

// Witnesses for ghost g among the generated inputs, which include drawn ones.
function generatedWitnesses(rows: InputRun[], g: number): number {
  return rows.filter((row) => !row.prepared && row.witness[g]).length;
}

// The seeded draw (Requirements 13.3, 13.4, 13.6). For each ghost with fewer than two
// Witnesses from the generated inputs, in the draft's ghost order, it adds the shortest new
// drawn Witnesses until the ghost has two, ties broken by sample order (Decision 7).
// An added row runs every ghost, so it can count for a later ghost too.
export function drawWitnesses(quickjs: QuickJSWASMModule, draft: RoomDraft, table: RunTable): RunTable {
  const out: RunTable = { rows: [...table.rows], runs: table.runs, runSeconds: table.runSeconds };
  const needy = draft.ghosts.some((_, g) => generatedWitnesses(out.rows, g) < 2);
  const drawn = needy ? drawArgs(draft.params) : null;
  if (drawn === null) return out;

  const bundles = [realBundle(draft), ...draft.ghosts.map((ghost) => ghost.bundle)];
  const cache = new Map<string, RunResult>();
  // Bundle 0 is the real function, bundle g + 1 is ghost g. A repeated draw runs once.
  const run = (b: number, args: string): RunResult => {
    const key = `${b}\n${args}`;
    let result = cache.get(key);
    if (result === undefined) {
      result = timedRun(quickjs, out, bundles[b], { args, prepared: false });
      cache.set(key, result);
    }
    return result;
  };
  const isNew = (args: string) => !out.rows.some((row) => argsEqual(quickjs, row.args, args));
  const byLength = [...drawn].sort((a, b) => a.length - b.length);

  draft.ghosts.forEach((_, g) => {
    for (const args of byLength) {
      if (generatedWitnesses(out.rows, g) >= 2) return;
      const real = run(0, args);
      if (!isWitness(real, run(g + 1, args)) || !isNew(args)) continue;
      const ghosts = draft.ghosts.map((_, o) => run(o + 1, args));
      const witness = ghosts.map((result) => isWitness(real, result));
      out.rows.push({ args, prepared: false, real, ghosts, witness });
    }
  });
  return out;
}

// The ghosts passed on to the choice of kept inputs, by index. After a draw a ghost needs
// two Witnesses among all the inputs tried (Requirements 13.2, 13.5). A function outside
// the parameter rule gets no draw, so the kept inputs alone decide (Requirement 13.6).
export function passedGhosts(draft: RoomDraft, rows: InputRun[]): number[] {
  const all = draft.ghosts.map((_, g) => g);
  if (candidates(draft.params) === null) return all;
  return all.filter((g) => rows.filter((row) => row.witness[g]).length >= 2);
}

// A result that does not decode counts as an error, as in the run client.
function runOne(quickjs: QuickJSWASMModule, bundle: string, input: PlannedInput): RunResult {
  const opts: RunOptions = input.prepared
    ? { bundle, args: input.args }
    : { bundle, args: input.args, timeoutMs: GENERATED_BUDGET_MS };
  const result = runInSandbox(quickjs, opts);
  if (!result.ok) return result;
  try {
    decode(result.value);
    return result;
  } catch (error) {
    return { ok: false, kind: "error", message: String(error) };
  }
}

// A Witness: both returned and grade reports the two decoded results differ.
export function isWitness(real: RunResult, ghost: RunResult): boolean {
  if (!real.ok || !ghost.ok) return false;
  return !grade(decode(real.value), decode(ghost.value)).equal;
}

export function returned(row: InputRun): row is UsableRun {
  return row.real.ok;
}

// The plain message of the first failure when the real function failed on every input
// (Decision 5). Undefined when there are no inputs or the real function returned on one.
export function firstFailure(rows: InputRun[]): string | undefined {
  if (rows.length === 0 || rows.some(returned)) return undefined;
  const first = rows[0].real;
  return first.ok ? undefined : first.message;
}

// True when two argument list literals are the same input (Requirement 15.12).
export type SameInput = (a: string, b: string) => boolean;

// What chooseKept reads: the run table's rows, the draft's ghost count and the indexes of
// the ghosts passed on after the draw (passedGhosts).
export type ChoiceTable = { rows: InputRun[]; ghostCount: number; passed: readonly number[] };

// A ghost that stays: its index in the draft and its stored result per kept input.
export type KeptGhost = { index: number; outputs: (string | null)[] };

export type KeptChoice = {
  inputs: string[];
  outputs: string[];
  ghosts: KeptGhost[]; // in the room's ghost order
  proven: number;
  dropped: number; // ghostCount minus proven
};

// The choice of kept inputs and the stored results (Requirement 15). Rows where the real
// function failed are left out. Equal inputs count once, the first in the order prepared
// rows then the others wins. Then, at most eight in all:
// 1. the prepared rows in table order;
// 2. Witnesses: for each passed ghost in room order, its first unkept Witness rows in table
//    order until it has two kept Witnesses, counting the ones already kept. Then, one at a
//    time, a row for the ghost with the fewest kept Witnesses that still has an unkept one,
//    earliest in room order on a tie;
// 3. rows where every passed ghost returned and agrees with the code, in table order.
// A row where a passed ghost threw and none differs is kept only as a prepared row.
// A passed ghost with fewer than two kept Witnesses is dropped.
export function chooseKept(table: ChoiceTable, same: SameInput): KeptChoice {
  const passed = [...new Set(table.passed)].sort((a, b) => a - b);
  const pool = uniqueRows(table.rows.filter(returned), same);
  const kept = pool.filter((row) => row.prepared).slice(0, MAX_KEPT);
  const rest = pool.filter((row) => !row.prepared);
  addWitnesses(kept, rest, passed);
  for (const row of rest) {
    if (kept.length >= MAX_KEPT) break;
    if (!kept.includes(row) && agrees(row, passed)) kept.push(row);
  }
  const stay = passed.filter((g) => witnessCount(kept, g) >= 2);
  return {
    inputs: kept.map((row) => row.args),
    outputs: kept.map((row) => row.real.value),
    ghosts: stay.map((g) => ({ index: g, outputs: kept.map((row) => storedResult(row.ghosts[g])) })),
    proven: stay.length,
    dropped: table.ghostCount - stay.length,
  };
}

function uniqueRows(rows: UsableRun[], same: SameInput): UsableRun[] {
  const ordered = [...rows.filter((row) => row.prepared), ...rows.filter((row) => !row.prepared)];
  const out: UsableRun[] = [];
  for (const row of ordered) if (!out.some((k) => same(k.args, row.args))) out.push(row);
  return out;
}

function witnessCount(rows: InputRun[], g: number): number {
  return rows.filter((row) => row.witness[g]).length;
}

function agrees(row: InputRun, passed: number[]): boolean {
  return passed.every((g) => row.ghosts[g].ok && !row.witness[g]);
}

// A Ghost_Throw stores null.
function storedResult(result: RunResult): string | null {
  return result.ok ? result.value : null;
}

function addWitnesses(kept: UsableRun[], rest: UsableRun[], passed: number[]): void {
  const next = (g: number) => rest.find((row) => row.witness[g] && !kept.includes(row));
  for (const g of passed) {
    while (witnessCount(kept, g) < 2 && kept.length < MAX_KEPT) {
      const row = next(g);
      if (row === undefined) break;
      kept.push(row);
    }
  }
  while (kept.length < MAX_KEPT) {
    const open = passed.filter((g) => next(g) !== undefined);
    if (open.length === 0) return;
    const fewest = Math.min(...open.map((g) => witnessCount(kept, g)));
    const g = open.find((o) => witnessCount(kept, o) === fewest) as number;
    kept.push(next(g) as UsableRun);
  }
}

// The whole flow for one function. prepared holds the prepared inputs from the inputs file.
export function proveRoom(
  quickjs: QuickJSWASMModule,
  draft: RoomDraft,
  prepared: string[],
): InputResult {
  const first = runInputs(quickjs, draft, planInputs(draft, prepared));
  const why = firstFailure(first.rows);
  if (why !== undefined) {
    const read = { inputs: [], outputs: [], ghosts: [], proven: 0, dropped: draft.ghosts.length };
    return { tier: "read", why, ...read, runs: first.runs, runSeconds: first.runSeconds };
  }
  const table = drawWitnesses(quickjs, draft, first);
  const cost = { runs: table.runs, runSeconds: table.runSeconds };
  const passed = passedGhosts(draft, table.rows);
  const choice = chooseKept(
    { rows: table.rows, ghostCount: draft.ghosts.length, passed },
    sameInput(quickjs),
  );
  const ghosts = choice.ghosts.map(({ index, outputs }) => ({ ...draft.ghosts[index], outputs }));
  const stored = { inputs: choice.inputs, outputs: choice.outputs, ghosts };
  return { tier: "run", ...stored, proven: choice.proven, dropped: choice.dropped, ...cost };
}

// True when two argument list literals read to equal argument arrays by grade (Decision 6).
// Each literal is read inside QuickJS the way an answer is read. One that does not read
// equals only its own text.
export function argsEqual(quickjs: QuickJSWASMModule, a: string, b: string): boolean {
  return sameInput(quickjs)(a, b);
}

// argsEqual with each literal read once, for the many comparisons in chooseKept.
export function sameInput(quickjs: QuickJSWASMModule): SameInput {
  const reads = new Map<string, { value: unknown } | undefined>();
  const read = (text: string) => {
    if (!reads.has(text)) reads.set(text, readArgs(quickjs, text));
    return reads.get(text);
  };
  return (a, b) => {
    if (a === b) return true;
    const left = read(a);
    const right = read(b);
    if (left === undefined || right === undefined) return false;
    return grade(left.value, right.value).equal;
  };
}

function readArgs(quickjs: QuickJSWASMModule, literal: string): { value: unknown } | undefined {
  const read = readAnswer(quickjs, literal);
  if (!read.ok) return undefined;
  try {
    return { value: decode(read.value) };
  } catch {
    return undefined;
  }
}
