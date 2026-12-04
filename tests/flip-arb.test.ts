import fc from "fast-check";
import { assert, beforeAll, describe, expect, it } from "vitest";
import { decode } from "../src/engine/encode.ts";
import { isIdentifier, splitInputs } from "../src/engine/flip.ts";
import { grade } from "../src/engine/grade.ts";
import { loadQuickJS, readTypedAnswer } from "../tools/node-sandbox.ts";
import { flipArb } from "./flip-arb.ts";

beforeAll(async () => {
  await loadQuickJS();
});

describe("flipArb", () => {
  it("makes a run Room whose stored lists line up with its inputs", async () => {
    await fc.assert(
      fc.asyncProperty(flipArb, async ({ room, ghost, answers, args }) => {
        expect(room.tier).toBe("run");
        expect(isIdentifier(room.name)).toBe(true);
        expect(room.id).toBe(room.file + "#" + room.name);
        expect(room.ghosts).toEqual([ghost]);
        const count = room.inputs.length;
        expect(room.outputs).toHaveLength(count);
        expect(ghost.outputs).toHaveLength(count);
        expect(args.size).toBe(count);
        for (const index of answers.keys()) expect(index).toBeLessThan(count);
        // Each input literal reads back in QuickJS as its argument array.
        for (let i = 0; i < count; i++) {
          const read = await readTypedAnswer(room.inputs[i]);
          assert(read.ok);
          expect(grade(args.get(i), decode(read.value))).toEqual({ equal: true });
        }
        expect(() => splitInputs(room, ghost, answers)).not.toThrow();
      }),
      { numRuns: 50 },
    );
  });

  it("makes Matched and Unchanged inputs and ghosts that throw", () => {
    const cases = fc.sample(flipArb, { numRuns: 200, seed: 1 });
    const splits = cases.map((c) => splitInputs(c.room, c.ghost, c.answers));
    expect(splits.some((s) => s.matched.length > 0)).toBe(true);
    expect(splits.some((s) => s.unchanged.length > 0)).toBe(true);
    expect(splits.some((s) => s.unchanged.length === 0)).toBe(true);
    expect(cases.some((c) => c.ghost.outputs?.includes(null))).toBe(true);
  });
});
