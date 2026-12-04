import { assertType, describe, expectTypeOf, it } from "vitest";
import type { Room, RoomPack, RuleId } from "./types.ts";

// tsc -b checks these types. At run time the checks do nothing.
describe("the data contract", () => {
  it("RuleId and tier hold exactly the values in structure.md", () => {
    expectTypeOf<RuleId>().toEqualTypeOf<
      | "sort-numeric"
      | "sort-copy"
      | "assign-copy"
      | "or-keeps-zero"
      | "plus-adds"
      | "slice-inclusive"
      | "loop-bound"
      | "div-floor"
      | "map-parseint"
      | "or-precedence"
      | "compare-flip"
      | "buggy-1978"
      | "buggy-no-decrement"
    >();
    expectTypeOf<Room["tier"]>().toEqualTypeOf<"run" | "read">();
  });

  it("a read room needs only the required fields and why", () => {
    assertType<Room>({
      id: "src/lib/scores.ts#loadScores",
      file: "src/lib/scores.ts",
      name: "loadScores",
      line: 1,
      code: "export async function loadScores() {",
      tier: "read",
      why: "uses async code",
      usedBy: 0,
      params: [],
      returns: "unknown",
      inputs: [],
      ghosts: [],
    });
  });

  it("a pack with every optional field fits RoomPack", () => {
    assertType<RoomPack>({
      repo: "crosscheck-demo",
      commit: "90febdc",
      generatedAt: "2026-01-01T00:00:00.000Z",
      rooms: [
        {
          id: "src/lib/leaderboard.ts#topScores",
          file: "src/lib/leaderboard.ts",
          name: "topScores",
          line: 2,
          code: "export function topScores(scores: number[]) {",
          tier: "run",
          usedBy: 1,
          changedByKiro: "2026-01-01T00:00:00.000Z",
          params: [{ name: "scores", type: "number[]" }],
          returns: "unknown",
          bundle: "globalThis.__room = (s) => [...s].sort((a, b) => b - a);",
          inputs: ["[[10, 9, 2]]", "[[100, 25, 3]]"],
          outputs: ["[10,9,2]", "[100,25,3]"],
          ghosts: [
            {
              rule: "sort-numeric",
              line: 3,
              before: "  return [...scores].sort((a, b) => b - a);",
              after: "  return [...scores].sort();",
              bundle: "globalThis.__room = (s) => [...s].sort();",
              outputs: ["[10,2,9]", null],
            },
          ],
          planted: true,
          startHere: true,
          codeAnswerOnly: false,
        },
      ],
      defenseBugs: [
        {
          roomId: "src/lib/leaderboard.ts#topScores",
          rule: "compare-flip",
          line: 3,
          code: "  return [...scores].sort((a, b) => a - b);",
          bundle: "globalThis.__room = (s) => [...s].sort((a, b) => a - b);",
        },
      ],
    });
  });
});
