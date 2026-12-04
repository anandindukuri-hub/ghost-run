// Shared synthetic run tables for the property tests. Results are small tokens so two
// results are equal exactly when their strings are equal. It lives in tests/ because the
// engine guard keeps fast-check out of non test engine files.
import fc from "fast-check";
import { encode } from "../src/engine/encode.ts";
import { fit, nextInput } from "../src/engine/fit.ts";
import type { Attempt } from "../src/engine/fit.ts";
import type { RunResult } from "../src/engine/sandbox.ts";
import type { Ghost, Room, RuleId } from "../src/engine/types.ts";
import type { ChoiceTable, InputRun } from "../tools/inputs.ts";

// Run results and rows

// A returned result, or a failed run for null.
export function runResult(value: string | null): RunResult {
  return value === null ? { ok: false, kind: "error", message: "Error: no" } : { ok: true, value, ms: 1 };
}

// One run table row. A ghost is a Witness where both returned and the results differ.
export function tableRow(args: string, prepared: boolean, real: string | null, ghosts: (string | null)[]): InputRun {
  const witness = ghosts.map((g) => real !== null && g !== null && g !== real);
  return { args, prepared, real: runResult(real), ghosts: ghosts.map(runResult), witness };
}

// Input identity: two argument lists are the same input when equal with the spaces taken out.
export function argsKey(args: string): string {
  return args.replace(/\s/g, "");
}

export function sameArgs(a: string, b: string): boolean {
  return argsKey(a) === argsKey(b);
}

// The synthetic table arbitrary

const KEYS = 20;
const MAX_GHOSTS = 4;
const token = fc.constantFrom("v0", "v1", "v2", "v3");

// What one ghost does on one input: agree with the code, throw or return a token.
const ghostPick = fc.oneof(
  { weight: 6, arbitrary: fc.constant<"agree">("agree") },
  { weight: 1, arbitrary: fc.constant(null) },
  { weight: 3, arbitrary: token },
);

// The results for one input. The real function fails now and then.
const keyResults = (ghostCount: number) =>
  fc.record({
    real: fc.option(token, { nil: null, freq: 8 }),
    ghosts: fc.array(ghostPick, { minLength: ghostCount, maxLength: ghostCount }),
  });

// An input by key, sometimes written with a space so equal inputs differ in text.
const inputPick = fc.record({ key: fc.nat(KEYS - 1), spaced: fc.boolean() });

function argsText(key: number, spaced: boolean): string {
  return spaced ? `[ ${key}]` : `[${key}]`;
}

// Prepared rows then generated rows. Results depend only on the input, so a repeated input
// gets the same results. passed is a shuffled subset of the ghost indexes.
// Many ghosts come up often, so the eight places can run out before every ghost has two.
export const choiceTableArb: fc.Arbitrary<ChoiceTable> = fc
  .oneof(fc.integer({ min: 0, max: MAX_GHOSTS }), fc.constant(MAX_GHOSTS))
  .chain((ghostCount) =>
    fc.record({
      ghostCount: fc.constant(ghostCount),
      results: fc.array(keyResults(ghostCount), { minLength: KEYS, maxLength: KEYS }),
      prepared: fc.array(inputPick, { maxLength: 10, size: "max" }),
      generated: fc.array(inputPick, { maxLength: 30, size: "max" }),
      passed: fc.oneof(
        fc.shuffledSubarray([...Array(ghostCount).keys()]),
        fc.constant([...Array(ghostCount).keys()]),
      ),
    }),
  )
  .map(({ ghostCount, results, prepared, generated, passed }) => {
    const build = (pick: { key: number; spaced: boolean }, isPrepared: boolean) => {
      const { real, ghosts } = results[pick.key];
      const values = ghosts.map((g) => (g === "agree" ? real ?? "v0" : g));
      return tableRow(argsText(pick.key, pick.spaced), isPrepared, real, values);
    };
    const rows = [...prepared.map((p) => build(p, true)), ...generated.map((p) => build(p, false))];
    return { rows, ghostCount, passed };
  });

// Fit rooms and simulated students

// A room from a table of plain values: one real result and one result per ghost per input.
// A null ghost value means the ghost throws there, so a ghost never returns null itself.
export function tableRoom(
  inputs: string[],
  real: unknown[],
  ghosts: { rule: RuleId; outputs: (unknown | null)[] }[],
): Room {
  return {
    id: "src/table.ts#f",
    file: "src/table.ts",
    name: "f",
    line: 1,
    code: "function f(x) {\n  return x;\n}",
    tier: "run",
    usedBy: 1,
    params: [{ name: "x", type: "unknown" }],
    returns: "unknown",
    bundle: "globalThis.__room = function f(x) { return x; };",
    inputs,
    outputs: real.map((v) => encode(v)),
    ghosts: ghosts.map(
      (g): Ghost => ({
        rule: g.rule,
        line: 2,
        before: "  return x;",
        after: "  return x;",
        bundle: "globalThis.__room = function f(x) { return x; };",
        outputs: g.outputs.map((v) => (v === null ? null : encode(v))),
      }),
    ),
  };
}

// Few distinct values, so equal results and tied scores come up often.
const smallValue = fc.constantFrom<unknown>(0, 1, 2, [1, 2], [2, 1], "a", "b");
const RULES: RuleId[] = ["sort-numeric", "or-precedence", "plus-adds", "sort-copy"];

// What one ghost does on one input: agree with the code, throw or return a small value.
const fitGhostPick = fc.oneof(
  { weight: 5, arbitrary: fc.constant<{ agree: true }>({ agree: true }) },
  { weight: 1, arbitrary: fc.constant(null) },
  { weight: 4, arbitrary: smallValue.map((value) => ({ value })) },
);

// A run room with 1 to 8 inputs and 0 to 4 ghosts. Every input has a real result and every
// ghost has a result or null for each input. Inputs are "[0]", "[1]" and so on.
export const fitRoomArb: fc.Arbitrary<Room> = fc
  .record({ inputCount: fc.integer({ min: 1, max: 8 }), ghostCount: fc.integer({ min: 0, max: 4 }) })
  .chain(({ inputCount, ghostCount }) =>
    fc.record({
      real: fc.array(smallValue, { minLength: inputCount, maxLength: inputCount }),
      ghosts: fc.array(fc.array(fitGhostPick, { minLength: inputCount, maxLength: inputCount }), {
        minLength: ghostCount,
        maxLength: ghostCount,
      }),
    }),
  )
  .map(({ real, ghosts }) =>
    tableRoom(
      real.map((_, i) => `[${i}]`),
      real,
      ghosts.map((picks, g) => ({
        rule: RULES[g % RULES.length],
        outputs: picks.map((p, i) => (p === null ? null : "agree" in p ? real[i] : p.value)),
      })),
    ),
  );

// The attempt the Function_Screen records for an encoded answer at one input.
export function attemptAt(room: Room, index: number, answer: string): Attempt {
  return {
    index,
    answer,
    real: room.outputs![index],
    ghosts: room.ghosts.map((g) => g.outputs?.[index] ?? null),
  };
}

export type Simulation = {
  attempts: Attempt[]; // in the order nextInput asked them
  fits: ReturnType<typeof fit>[]; // fits[k] is the fit after the first k + 1 answers
};

// A student answering input by input in the order nextInput picks, until it returns null.
// answerFor gives the encoded answer for an input index. The loop stops after
// inputs.length answers, so a nextInput that repeats an input cannot loop forever.
export function simulate(room: Room, answerFor: (index: number) => string): Simulation {
  const attempts: Attempt[] = [];
  const fits: ReturnType<typeof fit>[] = [];
  while (attempts.length < room.inputs.length) {
    const index = nextInput(room, attempts);
    if (index === null) break;
    attempts.push(attemptAt(room, index, answerFor(index)));
    fits.push(fit(room, attempts));
  }
  return { attempts, fits };
}
