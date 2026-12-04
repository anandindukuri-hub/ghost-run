import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { flipArb, makeFlipArb } from "../../tests/flip-arb.ts";
import { valueArb } from "../../tests/value-arb.ts";
import { decode, encode, FN_VALUE } from "./encode.ts";
import { grade } from "./grade.ts";
import { holdsFunction, printValue } from "./literal.ts";
import {
  buildFlip,
  fenceFor,
  FUNCTION_VALUE,
  handoffPath,
  importPath,
  inputText,
  isIdentifier,
  splitInputs,
  testPath,
} from "./flip.ts";
import type { Ghost, Room } from "./types.ts";

// The topScores worked check in design.md.
const REAL = [[9, 2, 10], [3, 25, 100], [5, 40, 300], [2, 10, 1], [], [1], [3, 2, 1], [5, 0]];
const GHOST = [[10, 9, 2], [100, 25, 3], [300, 40, 5], [10, 2, 1], [], [1], [3, 2, 1], [5, 0]];

function topScores(ghostOutputs: (string | null)[] = GHOST.map((v) => encode(v))): {
  room: Room;
  ghost: Ghost;
} {
  const ghost: Ghost = {
    rule: "sort-numeric",
    line: 3,
    before: "  return scores.sort().reverse();",
    after: "  return scores.sort((a, b) => a - b).reverse();",
    bundle: "",
    outputs: ghostOutputs,
  };
  const room: Room = {
    id: "src/lib/leaderboard.ts#topScores",
    file: "src/lib/leaderboard.ts",
    name: "topScores",
    line: 1,
    code: "",
    tier: "run",
    usedBy: 0,
    params: [{ name: "scores", type: "number[]" }],
    returns: "number[]",
    inputs: ["[[10, 9, 2]]", "[[100, 25, 3]]", "[[5, 40, 300]]", "[[1, 10, 2]]", "[[]]", "[[1]]", "[[3, 1, 2]]", "[[0, 5]]"],
    outputs: REAL.map((v) => encode(v)),
    ghosts: [ghost],
  };
  return { room, ghost };
}

describe("paths", () => {
  it("names the two files", () => {
    expect(testPath("topScores")).toBe("tests/ghost-run/topScores.test.ts");
    expect(handoffPath("topScores")).toBe(".ghost-run/bugs/topScores.md");
  });

  it("imports from tests/ghost-run without the extension", () => {
    expect(importPath("src/lib/leaderboard.ts")).toBe("../../src/lib/leaderboard");
    expect(importPath("src/App.tsx")).toBe("../../src/App");
    expect(importPath("legacy.js")).toBe("../../legacy");
    expect(importPath("src/a/b/c/deep.ts")).toBe("../../src/a/b/c/deep");
    expect(importPath("tests/helpers.ts")).toBe("../helpers");
    expect(importPath("tests/ghost-run/x.ts")).toBe("./x");
  });
});

describe("isIdentifier", () => {
  it("accepts names a test can import", () => {
    for (const name of ["topScores", "_x", "$y", "a1"]) expect(isIdentifier(name)).toBe(true);
  });

  it("refuses anything else", () => {
    for (const name of ["", "1a", "a-b", "a/b", "../x", "a b"]) expect(isIdentifier(name)).toBe(false);
  });
});

describe("inputText", () => {
  it("joins the printed arguments", () => {
    expect(inputText([[10, 9, 2]])).toBe("[10, 9, 2]");
    expect(inputText([143, 28])).toBe("143, 28");
    expect(inputText(["wait..."])).toBe('"wait..."');
  });
});

describe("splitInputs", () => {
  it("gives the worked check's lists", () => {
    const { room, ghost } = topScores();
    const answers = new Map<number, unknown>([
      [0, [10, 9, 2]],
      [1, [100, 25, 3]],
    ]);
    expect(splitInputs(room, ghost, answers)).toEqual({ matched: [0, 1], unchanged: [4, 5, 6, 7] });
  });

  it("leaves out an answer equal to the code's result or to neither", () => {
    const { room, ghost } = topScores();
    const answers = new Map<number, unknown>([
      [0, [9, 2, 10]],
      [1, [1, 2, 3]],
      [2, [300, 40, 5]],
    ]);
    expect(splitInputs(room, ghost, answers)).toEqual({ matched: [2], unchanged: [4, 5, 6, 7] });
  });

  it("skips an input where the ghost throws", () => {
    const outputs: (string | null)[] = GHOST.map((v) => encode(v));
    outputs[0] = null;
    outputs[4] = null;
    const { room, ghost } = topScores(outputs);
    const answers = new Map<number, unknown>([
      [0, [10, 9, 2]],
      [1, [100, 25, 3]],
    ]);
    expect(splitInputs(room, ghost, answers)).toEqual({ matched: [1], unchanged: [5, 6, 7] });
  });

  it("throws when a needed stored output cannot be decoded", () => {
    const { room, ghost } = topScores();
    room.outputs = [...room.outputs!];
    room.outputs[5] = "{not json";
    expect(() => splitInputs(room, ghost, new Map())).toThrow();
  });

  it("throws when the stored outputs are missing", () => {
    const { room, ghost } = topScores();
    delete room.outputs;
    expect(() => splitInputs(room, ghost, new Map())).toThrow();
  });
});

const TOP_SCORES_TEST = [
  'import { describe, expect, it } from "vitest";',
  'import { topScores } from "../../src/lib/leaderboard";',
  "",
  'describe("topScores", () => {',
  '  it("topScores gets [10, 9, 2]", () => {',
  "    expect(topScores([10, 9, 2])).toEqual([10, 9, 2]);",
  "  });",
  "",
  '  it("topScores gets [100, 25, 3]", () => {',
  "    expect(topScores([100, 25, 3])).toEqual([100, 25, 3]);",
  "  });",
  "});",
  "",
].join("\n");

const TOP_SCORES_HANDOFF = [
  "# Bugfix Requirements Document",
  "",
  "## Introduction",
  "",
  "topScores in src/lib/leaderboard.ts does not return what its author meant on the inputs below. Ghost Run wrote this from the author's answers.",
  "",
  "## Bug Analysis",
  "",
  "### Current Behavior (Defect)",
  "",
  "1.1 WHEN topScores gets [10, 9, 2] THEN the system returns [9, 2, 10].",
  "",
  "1.2 WHEN topScores gets [100, 25, 3] THEN the system returns [3, 25, 100].",
  "",
  "### Expected Behavior (Correct)",
  "",
  "2.1 WHEN topScores gets [10, 9, 2] THEN the system SHALL return [10, 9, 2].",
  "",
  "2.2 WHEN topScores gets [100, 25, 3] THEN the system SHALL return [100, 25, 3].",
  "",
  "### Unchanged Behavior (Regression Prevention)",
  "",
  "3.1 WHEN topScores gets [] THEN the system SHALL CONTINUE TO return [].",
  "",
  "3.2 WHEN topScores gets [1] THEN the system SHALL CONTINUE TO return [1].",
  "",
  "3.3 WHEN topScores gets [3, 1, 2] THEN the system SHALL CONTINUE TO return [3, 2, 1].",
  "",
  "3.4 WHEN topScores gets [0, 5] THEN the system SHALL CONTINUE TO return [5, 0].",
  "",
  "## Suggested Fix",
  "",
  "- File: src/lib/leaderboard.ts",
  "- Ghost rule: sort-numeric",
  "- Change line 3 from:",
  "",
  "```",
  "  return scores.sort().reverse();",
  "```",
  "",
  "- to:",
  "",
  "```",
  "  return scores.sort((a, b) => a - b).reverse();",
  "```",
  "",
].join("\n");

// The worked check's facts, with the arguments the inputs read to.
function workedFacts(answers: Map<number, unknown>) {
  const { room, ghost } = topScores();
  const args = new Map<number, unknown[]>(
    [[10, 9, 2], [100, 25, 3], [5, 40, 300], [1, 10, 2], [], [1], [3, 1, 2], [0, 5]].map((a, i) => [i, [a]]),
  );
  return { room, ghost, answers, args, split: splitInputs(room, ghost, answers) };
}

describe("buildFlip test text", () => {
  it("writes the worked check's test file", () => {
    const facts = workedFacts(new Map<number, unknown>([[0, [10, 9, 2]], [1, [100, 25, 3]]]));
    const texts = buildFlip(facts);
    expect(texts).toEqual({ ok: true, test: TOP_SCORES_TEST, handoff: TOP_SCORES_HANDOFF });
  });

  it("uses only line feeds and ends with one", () => {
    const texts = buildFlip(workedFacts(new Map<number, unknown>([[0, [10, 9, 2]], [1, [100, 25, 3]]])));
    if (!texts.ok) throw new Error("expected texts");
    expect(texts.test).not.toContain("\r");
    expect(texts.test.endsWith("});\n")).toBe(true);
    expect(texts.test.endsWith("\n\n")).toBe(false);
  });

  it("holds only repo relative paths in both texts", () => {
    const sampleRepo = "/tmp/ghost-run-sample/crosscheck-demo";
    const texts = buildFlip(workedFacts(new Map<number, unknown>([[0, [10, 9, 2]], [1, [100, 25, 3]]])));
    if (!texts.ok) throw new Error("expected texts");
    for (const text of [texts.test, texts.handoff]) {
      expect(text).not.toContain(sampleRepo);
      expect(text).not.toContain("/tmp/");
    }
    expect(texts.test).not.toMatch(/from "\//);
    expect(texts.handoff).toContain(" in src/lib/leaderboard.ts does not return");
    expect(texts.handoff).toContain("- File: src/lib/leaderboard.ts\n");
  });

  it("puts the Input_Text and the printed answer in both texts", () => {
    const { room, ghost } = topScores();
    const args = ["a\u00A0b", 143];
    const answer = new Map([["k", -0]]);
    const texts = buildFlip({
      room,
      ghost,
      answers: new Map([[0, answer]]),
      args: new Map([[0, args]]),
      split: { matched: [0], unchanged: [] },
    });
    if (!texts.ok) throw new Error("expected texts");
    const input = inputText(args);
    const printed = printValue(answer);
    expect(input).toBe('"a\\u00A0b", 143');
    expect(printed).toBe('new Map([["k", -0]])');
    expect(texts.test).toContain("expect(topScores(" + input + ")).toEqual(" + printed + ");");
    expect(texts.handoff).toContain("2.1 WHEN topScores gets " + input + " THEN the system SHALL return " + printed + ".");
    expect(texts.handoff).toContain("1.1 WHEN topScores gets " + input + " THEN the system returns [9, 2, 10].");
  });

  it("picks the matcher from the answer", () => {
    const { room, ghost } = topScores();
    const cases: [unknown, string][] = [
      [0.5, "toBeCloseTo(0.5, 9)"],
      [-2.25, "toBeCloseTo(-2.25, 9)"],
      [3, "toEqual(3)"],
      [NaN, "toEqual(NaN)"],
      [Infinity, "toEqual(Infinity)"],
      ["a", 'toEqual("a")'],
      [[0.5], "toEqual([0.5])"],
      [{ x: 0.5 }, "toEqual({ x: 0.5 })"],
    ];
    for (const [answer, matcher] of cases) {
      const texts = buildFlip({
        room,
        ghost,
        answers: new Map([[0, answer]]),
        args: new Map([[0, [[10, 9, 2]]]]),
        split: { matched: [0], unchanged: [] },
      });
      if (!texts.ok) throw new Error("expected texts");
      expect(texts.test).toContain("expect(topScores([10, 9, 2]))." + matcher + ";");
      if (!matcher.startsWith("toBeCloseTo")) expect(texts.test).not.toContain("toBeCloseTo");
    }
  });

  it("prints the it name with escapes", () => {
    const { room, ghost } = topScores();
    const texts = buildFlip({
      room,
      ghost,
      answers: new Map([[0, 1]]),
      args: new Map([[0, ['say "hi"\n']]]),
      split: { matched: [0], unchanged: [] },
    });
    if (!texts.ok) throw new Error("expected texts");
    expect(texts.test).toContain('  it("topScores gets \\"say \\\\\\"hi\\\\\\"\\\\n\\"", () => {');
  });
});

describe("buildFlip handoff text", () => {
  function handoff(ghostChange: Partial<Ghost> = {}, unchanged: number[] = []): string {
    const { room, ghost } = topScores();
    const texts = buildFlip({
      room,
      ghost: { ...ghost, ...ghostChange },
      answers: new Map([[0, [10, 9, 2]]]),
      args: new Map<number, unknown[]>([[0, [[10, 9, 2]]], [4, [[]]]]),
      split: { matched: [0], unchanged },
    });
    if (!texts.ok) throw new Error("expected texts");
    return texts.handoff;
  }

  it("writes the fallback line when no input is unchanged", () => {
    const text = handoff();
    expect(text).toContain(
      "### Unchanged Behavior (Regression Prevention)\n\n" +
        "3.1 WHEN topScores gets an input whose result is already correct THEN the system SHALL CONTINUE TO return that result.\n\n" +
        "## Suggested Fix",
    );
    expect(text.match(/^3\.\d/gm)).toEqual(["3.1"]);
  });

  it("lists unchanged inputs instead of the fallback", () => {
    const text = handoff({}, [4]);
    expect(text).toContain("3.1 WHEN topScores gets [] THEN the system SHALL CONTINUE TO return [].");
    expect(text).not.toContain("already correct");
  });

  it("makes the fence longer than any backtick run", () => {
    const text = handoff({ before: "  return `a${b}`;", after: "  return ````x```` + ``y``;" });
    expect(text).toContain("- Change line 3 from:\n\n`````\n  return `a${b}`;\n`````\n\n- to:\n\n`````\n");
    expect(text).toContain("\n`````\n  return ````x```` + ``y``;\n`````\n");
    expect(fenceFor("no ticks", "")).toBe("```");
    expect(fenceFor("``", "`")).toBe("```");
    expect(fenceFor("a ``` b", "")).toBe("````");
  });

  it("uses only line feeds, ends with one and holds no absolute path", () => {
    const text = handoff({ before: "  a();\r\n  b();" });
    expect(text).not.toContain("\r");
    expect(text.endsWith("```\n")).toBe(true);
    expect(text.endsWith("\n\n")).toBe(false);
    expect(text).not.toContain("/tmp/ghost-run-sample/crosscheck-demo");
    expect(text).toContain("THEN the system returns");
    expect(text).toContain("THEN the system SHALL return");
    expect(text).toContain("THEN the system SHALL CONTINUE TO return");
  });
});

describe("buildFlip function values", () => {
  const { room, ghost } = topScores();

  function facts(arg: unknown, answer: unknown, real: unknown) {
    const withReal: Room = { ...room, outputs: [encode(real)] };
    return {
      room: withReal,
      ghost,
      answers: new Map([[0, answer]]),
      args: new Map([[0, [arg]]]),
      split: { matched: [0], unchanged: [] },
    };
  }

  it("refuses a function in an argument, an answer or a real result", () => {
    const refused = { ok: false, message: FUNCTION_VALUE };
    expect(buildFlip(facts([FN_VALUE], 1, 2))).toEqual(refused);
    expect(buildFlip(facts(1, new Map([["k", FN_VALUE]]), 2))).toEqual(refused);
    expect(buildFlip(facts(1, 2, { f: () => 1 }))).toEqual(refused);
    expect(FUNCTION_VALUE).toBe("A test cannot check a function value.");
  });

  it("refuses a function in an unchanged input's real result", () => {
    const withReal: Room = { ...room, outputs: [encode(1), encode([() => 1])] };
    const texts = buildFlip({
      room: withReal,
      ghost,
      answers: new Map([[0, 2]]),
      args: new Map([[0, [1]], [1, [2]]]),
      split: { matched: [0], unchanged: [1] },
    });
    expect(texts).toEqual({ ok: false, message: FUNCTION_VALUE });
  });
});

// A value that holds fn at the top or nested in an array, an object, a Map (key or value) or a Set.
const holderKey = fc.oneof(fc.constantFrom("__proto__", "$t", "f"), fc.string({ maxLength: 3 }));

function holderArb(fn: unknown, depth = 3): fc.Arbitrary<unknown> {
  if (depth === 0) return fc.constant(fn);
  const inner = holderArb(fn, depth - 1);
  return fc.oneof(
    fc.constant(fn),
    fc.tuple(fc.array(valueArb, { maxLength: 3 }), fc.nat(), inner).map(([items, at, held]) => {
      const list = [...items];
      list.splice(at % (list.length + 1), 0, held);
      return list;
    }),
    fc
      .tuple(fc.dictionary(holderKey, valueArb, { maxKeys: 3 }), holderKey, inner)
      .map(([object, key, held]) =>
        Object.fromEntries([...Object.entries(object).filter(([k]) => k !== key), [key, held]]),
      ),
    fc
      .tuple(fc.array(fc.tuple(valueArb, valueArb), { maxLength: 2 }), valueArb, inner, fc.boolean())
      .map(([pairs, other, held, asKey]) => new Map([...pairs, asKey ? [held, other] : [other, held]])),
    fc.tuple(fc.array(valueArb, { maxLength: 3 }), inner).map(([items, held]) => new Set([...items, held])),
  );
}

// A drawn case with at least one Matched input. Its split is fixed before a function goes in.
const matchedCaseArb = flipArb
  .map((c) => ({ ...c, split: splitInputs(c.room, c.ghost, c.answers) }))
  .filter((c) => c.split.matched.length > 0);

type Slot = "argument" | "answer" | "real";

describe("Property 3", () => {
  // Feature: local-mode-and-flip, Property 3: A value that holds a function is refused
  it("finds a function anywhere inside a value", () => {
    fc.assert(
      fc.property(holderArb(FN_VALUE), (value) => {
        expect(holdsFunction(value)).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: local-mode-and-flip, Property 3: A value that holds a function is refused
  it("finds no function in a plain value", () => {
    fc.assert(
      fc.property(valueArb, (value) => {
        expect(holdsFunction(value)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: local-mode-and-flip, Property 3: A value that holds a function is refused
  it("refuses a function in an argument, a matched answer or a needed real result", () => {
    const run = fc.tuple(
      matchedCaseArb,
      fc.constantFrom<Slot>("argument", "answer", "real"),
      fc.nat(),
      fc.nat(),
      holderArb(FN_VALUE),
      holderArb(() => 0).map((value) => encode(value)),
    );
    fc.assert(
      fc.property(run, ([c, slot, pick, at, held, heldText]) => {
        const needed = [...c.split.matched, ...c.split.unchanged];
        const answers = new Map(c.answers);
        const args = new Map(c.args);
        let room = c.room;
        if (slot === "answer") {
          answers.set(c.split.matched[pick % c.split.matched.length], held);
        } else if (slot === "argument") {
          const index = needed[pick % needed.length];
          const list = [...args.get(index)!];
          list[at % list.length] = held;
          args.set(index, list);
        } else {
          const index = needed[pick % needed.length];
          const outputs = [...room.outputs!];
          outputs[index] = heldText;
          room = { ...room, outputs };
          expect(holdsFunction(decode(heldText))).toBe(true);
        }
        const texts = buildFlip({ room, ghost: c.ghost, answers, args, split: c.split });
        expect(texts).toEqual({ ok: false, message: "A test cannot check a function value." });
      }),
      { numRuns: 100 },
    );
  });
});

// The Matched and Unchanged sets worked out again from the stored texts with the Grader.
function expectedSplit(room: Room, ghost: Ghost, answers: Map<number, unknown>) {
  const matched: number[] = [];
  const unchanged: number[] = [];
  room.inputs.forEach((_, i) => {
    const ghostText = ghost.outputs![i];
    if (ghostText === null) return;
    const ghostValue = decode(ghostText);
    const realValue = decode(room.outputs![i]);
    const isMatched =
      answers.has(i) && grade(ghostValue, answers.get(i)).equal && !grade(realValue, answers.get(i)).equal;
    if (isMatched) matched.push(i);
    else if (grade(realValue, ghostValue).equal) unchanged.push(i);
  });
  return { matched, unchanged };
}

// The non blank lines from a heading line up to the next heading line. A printed value never
// holds a line break, so a numbered line is always one whole line.
function sectionLines(lines: string[], heading: string): string[] {
  const start = lines.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith("#"));
  return rest.slice(0, end).filter((line) => line !== "");
}

describe("Property 4", () => {
  // Feature: local-mode-and-flip, Property 4: The flip texts follow the Matched and Unchanged sets
  it("splits the inputs and writes one numbered line per input", () => {
    fc.assert(
      fc.property(flipArb, ({ room, ghost, answers, args }) => {
        const split = splitInputs(room, ghost, answers);
        expect(split).toEqual(expectedSplit(room, ghost, answers));

        const texts = buildFlip({ room, ghost, answers, args, split });
        if (!texts.ok) throw new Error("expected texts");
        const lines = texts.handoff.split("\n");
        const name = room.name;
        const when = (i: number) => "WHEN " + name + " gets " + inputText(args.get(i)!) + " THEN the system ";
        const real = (i: number) => printValue(decode(room.outputs![i]));

        expect(sectionLines(lines, "### Current Behavior (Defect)")).toEqual(
          split.matched.map((i, k) => "1." + (k + 1) + " " + when(i) + "returns " + real(i) + "."),
        );
        expect(sectionLines(lines, "### Expected Behavior (Correct)")).toEqual(
          split.matched.map((i, k) => "2." + (k + 1) + " " + when(i) + "SHALL return " + printValue(answers.get(i)) + "."),
        );
        const kept =
          split.unchanged.length > 0
            ? split.unchanged.map((i, k) => "3." + (k + 1) + " " + when(i) + "SHALL CONTINUE TO return " + real(i) + ".")
            : [
                "3.1 WHEN " +
                  name +
                  " gets an input whose result is already correct THEN the system SHALL CONTINUE TO return that result.",
              ];
        expect(sectionLines(lines, "### Unchanged Behavior (Regression Prevention)")).toEqual(kept);
      }),
      { numRuns: 100 },
    );
  });
});

// Results weighted towards fractions and integers, with the other kinds the matcher must handle.
const numberish = fc.oneof(fc.integer({ min: -1000, max: 1000 }), fc.double({ noNaN: true, noDefaultInfinity: true }));
const fractionArb = fc.oneof(
  { weight: 3, arbitrary: fc.tuple(fc.integer({ min: -1000, max: 1000 }), fc.integer({ min: 1, max: 999 })).map(([a, b]) => a + b / 1000) },
  { weight: 1, arbitrary: fc.double({ noNaN: true, noDefaultInfinity: true }).filter((n) => !Number.isInteger(n)) },
);
const matcherResultArb = fc.oneof(
  { weight: 4, arbitrary: fractionArb },
  { weight: 3, arbitrary: fc.oneof(fc.integer(), fc.constant(-0)) },
  { weight: 1, arbitrary: fc.constantFrom(NaN, Infinity, -Infinity) },
  { weight: 1, arbitrary: fc.bigInt() },
  { weight: 1, arbitrary: fc.string({ maxLength: 6 }) },
  { weight: 1, arbitrary: fc.array(numberish, { maxLength: 3 }) },
  { weight: 1, arbitrary: fc.dictionary(fc.string({ maxLength: 3 }), numberish, { maxKeys: 3 }) },
);

describe("Property 5", () => {
  // Feature: local-mode-and-flip, Property 5: The matcher fits the answer
  it("uses toBeCloseTo only for a finite non integer answer", () => {
    const cases = makeFlipArb({ results: matcherResultArb })
      .map((c) => ({ ...c, split: splitInputs(c.room, c.ghost, c.answers) }))
      .filter((c) => c.split.matched.length > 0);
    fc.assert(
      fc.property(cases, ({ room, ghost, answers, args, split }) => {
        const texts = buildFlip({ room, ghost, answers, args, split });
        if (!texts.ok) throw new Error("expected texts");
        // One expect line per it block, in input order. A printed value never holds a line break.
        const lines = texts.test.split("\n").filter((line) => line.startsWith("    expect("));
        expect(lines.length).toBe(split.matched.length);
        split.matched.forEach((index, k) => {
          const answer = answers.get(index);
          const printed = printValue(answer);
          const fraction = typeof answer === "number" && Number.isFinite(answer) && !Number.isInteger(answer);
          const call = "    expect(" + room.name + "(" + inputText(args.get(index)!) + "))";
          const matcher = fraction ? ".toBeCloseTo(" + printed + ", 9);" : ".toEqual(" + printed + ");";
          expect(lines[k]).toBe(call + matcher);
          if (!fraction) expect(lines[k].slice(call.length)).not.toContain("toBeCloseTo");
        });
      }),
      { numRuns: 100 },
    );
  });
});

// One line of code with no backticks or with runs of 1 to 12 backticks.
const tickCodeArb = fc
  .array(
    fc.oneof(
      fc.constantFrom("  return ", "x", "${y}", " + ", ";", ""),
      fc.integer({ min: 1, max: 12 }).map((n) => "`".repeat(n)),
    ),
    { maxLength: 6 },
  )
  .map((pieces) => pieces.join(""));

function longestRun(text: string): number {
  return Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
}

describe("Property 6", () => {
  // Feature: local-mode-and-flip, Property 6: The fence clears the longest backtick run
  it("fences both blocks with one run longer than any inside", () => {
    const cases = makeFlipArb({ code: tickCodeArb })
      .map((c) => ({ ...c, split: splitInputs(c.room, c.ghost, c.answers) }))
      .filter((c) => c.split.matched.length > 0);
    fc.assert(
      fc.property(cases, ({ room, ghost, answers, args, split }) => {
        const texts = buildFlip({ room, ghost, answers, args, split });
        if (!texts.ok) throw new Error("expected texts");
        const lines = texts.handoff.split("\n");
        const fix = lines.indexOf("## Suggested Fix");
        expect(fix).toBeGreaterThanOrEqual(0);
        const tail = lines.slice(fix);
        const from = tail.indexOf("- Change line " + ghost.line + " from:");
        expect(from).toBeGreaterThan(0);
        const [blank1, open1, before, close1, blank2, to, blank3, open2, after, close2, end] = tail.slice(from + 1);
        expect([blank1, blank2, blank3, to, end]).toEqual(["", "", "", "- to:", ""]);
        expect(tail.length).toBe(from + 12);
        expect(before).toBe(ghost.before);
        expect(after).toBe(ghost.after);

        const fence = open1;
        expect(fence).toMatch(/^`+$/);
        expect(fence.length).toBeGreaterThanOrEqual(3);
        expect(fence.length).toBeGreaterThan(Math.max(longestRun(ghost.before), longestRun(ghost.after)));
        expect([close1, open2, close2]).toEqual([fence, fence, fence]);
      }),
      { numRuns: 100 },
    );
  });
});
