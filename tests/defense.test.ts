import fc from "fast-check";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { decode, encode } from "../src/engine/encode.ts";
import { grade } from "../src/engine/grade.ts";
import type { Failure, RunResult } from "../src/engine/sandbox.ts";
import type { DefenseBug, Room, RuleId } from "../src/engine/types.ts";
import {
  changeOrder,
  compareFlip,
  copyDiffers,
  flipOperator,
  plantDefense,
  plantOrder,
} from "../tools/defense.ts";
import type { Change, PlantSteps } from "../tools/defense.ts";
import { RULES } from "../tools/ghosts.ts";
import { valueArb } from "./value-arb.ts";

const COMPARISONS = [">", ">=", "<", "<="];
const OPERATORS = [...COMPARISONS, ">>", ">>>", "===", "+"];
const FLIPPED: Record<string, string> = { ">": ">=", ">=": ">", "<": "<=", "<=": "<" };
const KIND: Record<string, ts.SyntaxKind> = {
  ">": ts.SyntaxKind.GreaterThanToken,
  ">=": ts.SyntaxKind.GreaterThanEqualsToken,
  "<": ts.SyntaxKind.LessThanToken,
  "<=": ts.SyntaxKind.LessThanEqualsToken,
  ">>": ts.SyntaxKind.GreaterThanGreaterThanToken,
  ">>>": ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken,
  "===": ts.SyntaxKind.EqualsEqualsEqualsToken,
  "+": ts.SyntaxKind.PlusToken,
};

// One piece of an element: plain text or an operator token.
type Piece = { text: string; op?: boolean };
const opArb = fc.constantFrom(...OPERATORS);
const op = (text: string): Piece => ({ text, op: true });

// Elements of the returned array: binary expressions and arrows, some holding no comparison.
const elementArb: fc.Arbitrary<Piece[]> = fc.oneof(
  opArb.map((o) => [{ text: "a " }, op(o), { text: " b" }]),
  // The outer operator is reached first in the tree but sits second in source order.
  fc
    .tuple(opArb, opArb, opArb)
    .map(([o1, o2, o3]) => [
      { text: "(a " },
      op(o1),
      { text: " b) " },
      op(o2),
      { text: " (b " },
      op(o3),
      { text: " a)" },
    ]),
  fc.constant<Piece[]>([{ text: "() => a" }]),
  opArb.map((o) => [{ text: "(x: number) => x " }, op(o), { text: " b" }]),
);

// The source text and the offset and text of every operator token, in source order.
// Each element sits in parentheses: unwrapped, "a < b, (a < b) > (b)" parses as a generic call.
function build(elements: Piece[][]): { text: string; ops: { at: number; text: string }[] } {
  let text = "function f(a: number, b: number) { return [";
  const ops: { at: number; text: string }[] = [];
  elements.forEach((pieces, i) => {
    text += i > 0 ? ", (" : "(";
    for (const piece of pieces) {
      if (piece.op) ops.push({ at: text.length, text: piece.text });
      text += piece.text;
    }
    text += ")";
  });
  text += "]; }";
  return { text, ops };
}

function parse(text: string): { fn: ts.FunctionDeclaration; source: ts.SourceFile } {
  const source = ts.createSourceFile("f.ts", text, ts.ScriptTarget.Latest, true);
  const fn = source.statements.find(ts.isFunctionDeclaration);
  if (!fn) throw new Error("No function in the source.");
  return { fn, source };
}

describe("compareFlip", () => {
  // Feature: mock-defense-and-brief, Property 2: Compare_Flip flips exactly the first comparison
  // **Validates: Requirements 2.1, 2.2, 2.3**
  it("flips only the first comparison in source order or returns null", () => {
    fc.assert(
      fc.property(fc.array(elementArb, { maxLength: 6 }), (elements) => {
        const { text, ops } = build(elements);
        const { fn, source } = parse(text);
        const ret = fn.body?.statements[0];
        const list = ret && ts.isReturnStatement(ret) ? ret.expression : undefined;
        expect(list && ts.isArrayLiteralExpression(list) ? list.elements.length : -1).toBe(
          elements.length,
        );

        const splice = compareFlip(fn, source);

        const first = ops.find((o) => COMPARISONS.includes(o.text));
        if (!first) {
          expect(splice).toBeNull();
          return;
        }
        const after =
          text.slice(0, first.at) + FLIPPED[first.text] + text.slice(first.at + first.text.length);
        expect(splice).toEqual({ line: 1, before: text, after });
      }),
      { numRuns: 200 },
    );
  });

  // Feature: mock-defense-and-brief, Property 2: Compare_Flip flips exactly the first comparison
  // **Validates: Requirements 2.2**
  it("gives back the original operator when flipped twice", () => {
    fc.assert(
      fc.property(opArb, (o) => {
        const once = flipOperator(KIND[o]);
        if (!COMPARISONS.includes(o)) {
          expect(once).toBeNull();
          return;
        }
        expect(once).toBe(FLIPPED[o]);
        expect(flipOperator(KIND[once as string])).toBe(o);
      }),
      { numRuns: 100 },
    );
  });
});

const RULE_IDS: RuleId[] = [
  "sort-numeric",
  "sort-copy",
  "assign-copy",
  "or-keeps-zero",
  "plus-adds",
  "slice-inclusive",
  "loop-bound",
  "div-floor",
  "map-parseint",
  "or-precedence",
  "compare-flip",
  "buggy-1978",
  "buggy-no-decrement",
];

// A small usedBy range so ties are common.
const roomFieldsArb = fc.record({
  tier: fc.constantFrom<Room["tier"]>("run", "read"),
  usedBy: fc.nat({ max: 4 }),
  planted: fc.constantFrom<boolean | undefined>(undefined, false, true),
  rules: fc.array(fc.constantFrom(...RULE_IDS), { maxLength: 5 }),
});

function makeRoom(
  i: number,
  f: { tier: Room["tier"]; usedBy: number; planted: boolean | undefined; rules: RuleId[] },
): Room {
  const room: Room = {
    id: `src/f${i}.ts#f${i}`,
    file: `src/f${i}.ts`,
    name: `f${i}`,
    line: 1,
    code: `function f${i}() {}`,
    tier: f.tier,
    usedBy: f.usedBy,
    params: [],
    returns: "unknown",
    inputs: [],
    ghosts: f.rules.map((rule) => ({ rule, line: 1, before: "", after: "", bundle: "" })),
  };
  if (f.planted !== undefined) room.planted = f.planted;
  return room;
}

describe("plantOrder and changeOrder", () => {
  // Feature: mock-defense-and-brief, Property 3: The planter tries changes in the right order
  // **Validates: Requirements 1.4, 1.5, 1.6, 1.12**
  it("keeps unplanted run functions, most used first, pack order on ties", () => {
    fc.assert(
      fc.property(fc.array(roomFieldsArb, { maxLength: 12 }), (fields) => {
        const rooms = fields.map((f, i) => makeRoom(i, f));
        const kept = rooms.filter((r) => r.tier === "run" && r.planted !== true);
        const counts = [...new Set(kept.map((r) => r.usedBy))].sort((a, b) => b - a);
        const expected = counts.flatMap((n) => kept.filter((r) => r.usedBy === n));

        expect(plantOrder(rooms).map((r) => r.id)).toEqual(expected.map((r) => r.id));
      }),
      { numRuns: 200 },
    );
  });

  // Feature: mock-defense-and-brief, Property 3: The planter tries changes in the right order
  // **Validates: Requirements 1.5, 1.6**
  it("tries compare-flip then the RULES ids in order, minus the function's ghost rules", () => {
    fc.assert(
      fc.property(roomFieldsArb, (f) => {
        const room = makeRoom(0, f);
        const taken = new Set(f.rules);
        const expected = ["compare-flip", ...RULES.map((r) => r.id)].filter(
          (id) => !taken.has(id as RuleId),
        );

        expect(changeOrder(room)).toEqual(expected);
      }),
      { numRuns: 200 },
    );
  });
});

const returned = (value: unknown): RunResult => ({ ok: true, value: encode(value), ms: 1 });
const failed = (kind: Failure["kind"]): RunResult => ({ ok: false, kind, message: kind });

const resultArb: fc.Arbitrary<RunResult | null> = fc.oneof(
  { arbitrary: valueArb.map(returned), weight: 4 },
  fc.constantFrom<Failure["kind"]>("error", "memory", "timeout").map(failed),
  fc.constant(null),
);

// One input's pair. Half the time the Copy returns the original's own value, so equal values come up often.
const pairArb: fc.Arbitrary<[RunResult | null, RunResult | null]> = fc
  .tuple(resultArb, resultArb, fc.boolean())
  .map(([a, b, same]) => [a, same && a !== null && a.ok ? { ...a } : b]);

function differsAt(a: RunResult | null, b: RunResult | null): boolean {
  if (a === null || b === null || !a.ok) return false;
  if (b.ok) return !grade(decode(a.value), decode(b.value)).equal;
  return b.kind === "error" || b.kind === "memory";
}

describe("copyDiffers", () => {
  it("matches the worked check", () => {
    const original = [returned(true), returned(1), returned(1), returned(1), failed("error"), returned([1]), null];
    const copy = [returned(false), failed("error"), failed("memory"), failed("timeout"), returned(1), returned([1]), returned(2)];
    const counts = [true, true, true, false, false, false, false];
    counts.forEach((expected, i) => {
      expect(copyDiffers([original[i]], [copy[i]])).toBe(expected);
    });
    expect(copyDiffers(original.slice(3), copy.slice(3))).toBe(false);
  });

  // Feature: mock-defense-and-brief, Property 5: A Copy differs exactly where the rule says
  // **Validates: Requirements 1.8**
  it("is true exactly when some input's original returned and the Copy differs or fails", () => {
    fc.assert(
      fc.property(fc.array(pairArb, { maxLength: 6 }), (pairs) => {
        const original = pairs.map((p) => p[0]);
        const copy = pairs.map((p) => p[1]);
        const expected = pairs.some(([a, b]) => differsAt(a, b));

        expect(copyDiffers(original, copy)).toBe(expected);
      }),
      { numRuns: 200 },
    );
  });
});

// Few distinct values, so a Copy that builds often gives the original's own results.
const smallResultArb: fc.Arbitrary<RunResult | null> = fc.oneof(
  { arbitrary: fc.constantFrom(0, 1).map(returned), weight: 4 },
  fc.constantFrom<Failure["kind"]>("error", "memory", "timeout").map(failed),
  fc.constant(null),
);

type Candidate = { rule: RuleId; line: number; builds: boolean; copy: (RunResult | null)[] };
type RoomSpec = { room: Room; original: (RunResult | null)[]; candidates: Candidate[] };

// One Room with its stored inputs, the original's results and its candidate changes.
const roomSpecArb = fc.nat({ max: 3 }).chain((n) =>
  fc.record({
    fields: roomFieldsArb,
    original: fc.array(smallResultArb, { minLength: n, maxLength: n }),
    candidates: fc.array(
      fc.record({
        rule: fc.constantFrom(...RULE_IDS),
        line: fc.integer({ min: 1, max: 50 }),
        builds: fc.boolean(),
        same: fc.boolean(),
        copy: fc.array(smallResultArb, { minLength: n, maxLength: n }),
      }),
      { maxLength: 4 },
    ),
  }),
);

type RawSpec = typeof roomSpecArb extends fc.Arbitrary<infer T> ? T : never;

function makeSpecs(raw: RawSpec[]): RoomSpec[] {
  return raw.map((r, i) => {
    const room: Room = {
      ...makeRoom(i, { ...r.fields, rules: [] }),
      bundle: `original:${i}`,
      inputs: r.original.map((_, k) => `[${k}]`),
    };
    const candidates = r.candidates.map((c) => ({
      rule: c.rule,
      line: c.line,
      builds: c.builds,
      copy: c.same ? r.original.map((a) => (a === null ? null : { ...a })) : c.copy,
    }));
    return { room, original: r.original, candidates };
  });
}

type Call =
  | { step: "changes"; roomId: string }
  | { step: "build"; roomId: string; index: number; ok: boolean }
  | { step: "run"; bundle: string; args: string };

function fakeSteps(specs: RoomSpec[], calls: Call[]): PlantSteps {
  const byId = new Map(specs.map((s) => [s.room.id, s]));
  const indexOf = new Map<Change, number>();
  const results = new Map<string, RunResult | null>();
  specs.forEach((s, i) => {
    s.room.inputs.forEach((args, k) => {
      results.set(`original:${i}|${args}`, s.original[k]);
      s.candidates.forEach((c, j) => results.set(`copy:${i}:${j}|${args}`, c.copy[k]));
    });
  });
  return {
    changes(room) {
      calls.push({ step: "changes", roomId: room.id });
      const spec = byId.get(room.id);
      return (spec?.candidates ?? []).map((c, j) => {
        const change: Change = { rule: c.rule, splice: { line: c.line, before: `b${j}`, after: `a${j}` } };
        indexOf.set(change, j);
        return change;
      });
    },
    async build(room, change) {
      const i = specs.findIndex((s) => s.room.id === room.id);
      const j = indexOf.get(change) ?? -1;
      const ok = specs[i]?.candidates[j]?.builds === true;
      calls.push({ step: "build", roomId: room.id, index: j, ok });
      return ok ? { code: `code:${i}:${j}`, bundle: `copy:${i}:${j}` } : null;
    },
    async run(bundle, args) {
      calls.push({ step: "run", bundle, args });
      const key = `${bundle}|${args}`;
      if (!results.has(key)) throw new Error(`No result for ${key}`);
      return results.get(key) ?? null;
    },
  };
}

// The plain loop: the first candidate in try order that builds and differs.
function modelPlant(specs: RoomSpec[]): { bug: DefenseBug | null; tried: string[]; asked: string[] } {
  const tried: string[] = [];
  const asked: string[] = [];
  for (const room of plantOrder(specs.map((s) => s.room))) {
    asked.push(room.id);
    const i = specs.findIndex((s) => s.room.id === room.id);
    const spec = specs[i];
    for (let j = 0; j < spec.candidates.length; j++) {
      const c = spec.candidates[j];
      tried.push(`${room.id}@${j}`);
      if (!c.builds) continue;
      if (copyDiffers(spec.original, c.copy)) {
        const bug = { roomId: room.id, rule: c.rule, line: c.line, code: `code:${i}:${j}`, bundle: `copy:${i}:${j}` };
        return { bug, tried, asked };
      }
    }
  }
  return { bug: null, tried, asked };
}

describe("plantDefense", () => {
  // Feature: mock-defense-and-brief, Property 4: The planter keeps the first Copy that builds and differs
  // **Validates: Requirements 1.2, 1.7, 1.9, 1.11, 3.1**
  it("keeps the first Copy in try order that builds and differs, or none", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(roomSpecArb, { maxLength: 6 }), async (raw) => {
        const specs = makeSpecs(raw);
        const calls: Call[] = [];
        const bugs = await plantDefense(
          specs.map((s) => s.room),
          fakeSteps(specs, calls),
        );
        const { bug, tried, asked } = modelPlant(specs);

        expect(bugs.length).toBeLessThanOrEqual(1);
        expect(bugs).toEqual(bug ? [bug] : []);
        expect(calls.flatMap((c) => (c.step === "changes" ? [c.roomId] : []))).toEqual(asked);
        expect(calls.flatMap((c) => (c.step === "build" ? [`${c.roomId}@${c.index}`] : []))).toEqual(tried);

        // Decision 3: a Room's original runs only after one of its Copies builds, once per input.
        for (const { room } of specs) {
          const firstBuilt = calls.findIndex((c) => c.step === "build" && c.roomId === room.id && c.ok);
          const runs = calls
            .map((c, at) => ({ c, at }))
            .filter(({ c }) => c.step === "run" && c.bundle === room.bundle);
          const args = runs.map(({ c }) => (c.step === "run" ? c.args : ""));
          if (firstBuilt === -1) {
            expect(runs).toEqual([]);
            continue;
          }
          expect(runs.every(({ at }) => at > firstBuilt)).toBe(true);
          expect(args).toEqual(room.inputs);
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("Compare_Flip and planter examples", () => {
  const pick = (o: string): string =>
    [
      "function pick(a: number, b: number) {",
      "  const half = a >> 1;",
      `  if (a ${o} b) return half;`,
      "  return b <= a ? b : a;",
      "}",
    ].join("\n");

  it.each([
    [">", ">="],
    [">=", ">"],
    ["<", "<="],
    ["<=", "<"],
  ])("turns %s at the first comparison into %s", (from, to) => {
    const { fn, source } = parse(pick(from));
    expect(compareFlip(fn, source)).toEqual({
      line: 3,
      before: `  if (a ${from} b) return half;`,
      after: `  if (a ${to} b) return half;`,
    });
  });

  it("flips the first comparison in source order, not the outer one", () => {
    const { fn, source } = parse("function f(a: number, b: number) {\n  return (a < b) > (b <= a);\n}");
    expect(compareFlip(fn, source)).toEqual({
      line: 2,
      before: "  return (a < b) > (b <= a);",
      after: "  return (a <= b) > (b <= a);",
    });
  });

  it("gives no Compare_Flip to a function with only >> or =>", () => {
    const text = [
      "function f(a: number, xs: Array<number>) {",
      "  const g = (x: number) => x >> 1;",
      "  return xs.map((x) => g(x) >>> a);",
      "}",
    ].join("\n");
    const { fn, source } = parse(text);
    expect(compareFlip(fn, source)).toBeNull();
  });

  const differs: Candidate = { rule: "compare-flip", line: 2, builds: true, copy: [returned(2)] };
  const spec = (i: number, usedBy: number, planted: boolean): RoomSpec => ({
    room: {
      ...makeRoom(i, { tier: "run", usedBy, planted, rules: [] }),
      bundle: `original:${i}`,
      inputs: ["[0]"],
    },
    original: [returned(1)],
    candidates: [differs],
  });

  it("never tries a Room with planted: true", async () => {
    const specs = [spec(0, 5, true), spec(1, 1, false)];
    const calls: Call[] = [];
    const bugs = await plantDefense(
      specs.map((s) => s.room),
      fakeSteps(specs, calls),
    );

    expect(bugs.map((b) => b.roomId)).toEqual([specs[1].room.id]);
    const planted = specs[0].room.id;
    expect(calls.some((c) => c.step !== "run" && c.roomId === planted)).toBe(false);
    const runs = calls.flatMap((c) => (c.step === "run" ? [c.bundle] : []));
    expect(runs).toEqual(["original:1", "copy:1:0"]);
  });

  it("plants nothing and calls no step when every run function is planted", async () => {
    const specs = [spec(0, 3, true), spec(1, 1, true)];
    const calls: Call[] = [];
    const bugs = await plantDefense(
      specs.map((s) => s.room),
      fakeSteps(specs, calls),
    );

    expect(bugs).toEqual([]);
    expect(calls).toEqual([]);
  });
});
