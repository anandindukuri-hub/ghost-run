import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { valueArb } from "../../tests/value-arb.ts";
import { decode, encode } from "../engine/encode.ts";
import { grade } from "../engine/grade.ts";
import { holdsFunction, printValue } from "../engine/literal.ts";
import type { Ghost, Room, RoomPack } from "../engine/types.ts";
import buggy1978Text from "../../public/examples/buggy-1978.json?raw";
import crosscheckText from "../../public/examples/crosscheck.json?raw";
import { buildChoices } from "./choices.ts";
import choicesSource from "./choices.ts?raw";
import { showValue } from "./showValue.ts";

// A few values that hold a function, so the not Printable skip comes up too.
const withFunction = fc.constantFrom<unknown>(() => 0, [1, () => 0], new Map([["k", () => 0]]));

// A small pool of encoded values. Outputs pick from it, so equal candidates come up often.
const poolArb = fc.array(
  fc.oneof({ arbitrary: valueArb, weight: 5 }, { arbitrary: withFunction, weight: 1 }).map(encode),
  { minLength: 1, maxLength: 5 },
);

function ghostWith(outputs: (string | null)[] | undefined): Ghost {
  return { rule: "sort-numeric", line: 1, before: "a", after: "b", bundle: "", outputs };
}

function roomWith(outputs: string[] | undefined, ghosts: Ghost[]): Room {
  return {
    id: "a.ts#f",
    file: "a.ts",
    name: "f",
    line: 1,
    code: "function f() {}",
    tier: "run",
    usedBy: 0,
    params: [],
    returns: "unknown",
    inputs: outputs?.map(() => "[]") ?? [],
    outputs,
    ghosts,
  };
}

// A Room with up to 3 inputs and up to 6 ghosts, plus a position that may lie past the outputs.
const roomAndIndexArb = poolArb.chain((pool) => {
  const pick = fc.constantFrom(...pool);
  return fc.integer({ min: 1, max: 3 }).chain((count) =>
    fc.record({
      room: fc
        .record({
          outputs: fc.option(fc.array(pick, { minLength: count, maxLength: count }), {
            nil: undefined,
            freq: 10,
          }),
          ghosts: fc.array(
            fc
              .option(fc.array(fc.option(pick, { nil: null }), { maxLength: count }), {
                nil: undefined,
                freq: 10,
              })
              .map(ghostWith),
            { maxLength: 6 },
          ),
        })
        .map(({ outputs, ghosts }) => roomWith(outputs, ghosts)),
      index: fc.integer({ min: 0, max: count }),
    }),
  );
});

describe("buildChoices properties", () => {
  // Feature: website-and-deploy, Property 1: The Choices are at most four, pairwise distinct and always include the code's answer
  // **Validates: Requirements 19.1, 17.1, 17.3, 17.5**
  it("returns at most four distinct Choices that include the code's answer", () => {
    fc.assert(
      fc.property(roomAndIndexArb, ({ room, index }) => {
        const choices = buildChoices(room, index);
        expect(choices.length).toBeLessThanOrEqual(4);
        for (let a = 0; a < choices.length; a++) {
          for (let b = a + 1; b < choices.length; b++) {
            expect(grade(choices[a].value, choices[b].value).equal).toBe(false);
          }
        }
        if (choices.length > 0) {
          const code = decode(room.outputs![index]);
          expect(choices.some((choice) => grade(code, choice.value).equal)).toBe(true);
        }
      }),
      { numRuns: 200 },
    );
  });

  // Feature: website-and-deploy, Property 2: The Choices are the sorted list rotated left by the input position
  // **Validates: Requirements 19.2, 17.6, 17.7, 17.8**
  it("returns the kept Choices sorted by text and rotated left by the input position", () => {
    fc.assert(
      fc.property(roomAndIndexArb, ({ room, index }) => {
        const expected = modelChoices(room, index);
        const actual = buildChoices(room, index).map(({ text, box }) => ({ text, box }));
        expect(actual).toEqual(expected);
      }),
      { numRuns: 200 },
    );
  });

  // Feature: website-and-deploy, Property 3: A null ghost result adds no Choice
  // **Validates: Requirements 19.3, 17.2**
  it("adds no Choice for a ghost with null at the input position", () => {
    const caseArb = roomAndIndexArb.chain(({ room, index }) =>
      fc.record({
        room: fc.constant(room),
        index: fc.constant(index),
        at: fc.integer({ min: 0, max: room.ghosts.length }),
        outputs: fc
          .array(fc.option(valueArb.map(encode), { nil: null }), {
            minLength: index + 1,
            maxLength: index + 3,
          })
          .map((outputs) => outputs.map((output, i) => (i === index ? null : output))),
      }),
    );
    fc.assert(
      fc.property(caseArb, ({ room, index, at, outputs }) => {
        const ghosts = [...room.ghosts];
        ghosts.splice(at, 0, ghostWith(outputs));
        const shown = (r: Room) => buildChoices(r, index).map(({ text, box }) => ({ text, box }));
        const before = shown(room);
        const after = shown({ ...room, ghosts });
        const key = (c: { text: string; box: string }) => JSON.stringify([c.text, c.box]);
        expect(new Set(after.map(key))).toEqual(new Set(before.map(key)));
        expect(after).toEqual(before);
      }),
      { numRuns: 200 },
    );
  });
});

// A plain model of Requirement 17: keep, sort by text, rotate left by the position.
function modelChoices(room: Room, index: number): { text: string; box: string }[] {
  const codeOutput = room.outputs?.[index];
  if (codeOutput === undefined) return [];
  const candidates = [codeOutput, ...room.ghosts.map((ghost) => ghost.outputs?.[index])];
  const kept: unknown[] = [];
  for (const output of candidates) {
    if (output === null || output === undefined) continue;
    const value = decode(output);
    if (holdsFunction(value)) {
      if (kept.length === 0) return [];
      continue;
    }
    if (kept.some((other) => grade(other, value).equal)) continue;
    kept.push(value);
  }
  const sorted = kept
    .slice(0, 4)
    .map((value) => ({ text: showValue(value), box: printValue(value) }))
    .sort((a, b) => (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
  const shift = index % sorted.length;
  return [...sorted.slice(shift), ...sorted.slice(0, shift)];
}

function packRoom(text: string, id: string): Room {
  const pack = JSON.parse(text) as RoomPack;
  const room = pack.rooms.find((r) => r.id === id);
  if (!room) throw new Error(`no room ${id}`);
  return room;
}

function inputIndex(room: Room, literal: string): number {
  const index = room.inputs.indexOf(literal);
  expect(index).toBeGreaterThanOrEqual(0);
  return index;
}

const texts = (room: Room, index: number) => buildChoices(room, index).map((c) => c.text);

describe("buildChoices examples", () => {
  const topScores = packRoom(crosscheckText, "src/lib/leaderboard.ts#topScores");
  const subtract = packRoom(buggy1978Text, "subtract.js#subtract");

  it("reads [10, 9, 2] then [9, 2, 10] for topScores([10, 9, 2])", () => {
    expect(texts(topScores, inputIndex(topScores, "[[10, 9, 2]]"))).toEqual([
      "[10, 9, 2]",
      "[9, 2, 10]",
    ]);
  });

  it("reads 115 then 125 for subtract(143, 28)", () => {
    expect(texts(subtract, inputIndex(subtract, "[143, 28]"))).toEqual(["115", "125"]);
  });

  it("reads 409, 399 then 401 for subtract(400, 1) at position 2", () => {
    const index = inputIndex(subtract, "[400, 1]");
    expect(index).toBe(2);
    expect(texts(subtract, index)).toEqual(["409", "399", "401"]);
  });

  it("gives no Choices when the code result is absent", () => {
    const ghost = ghostWith([encode(1)]);
    expect(buildChoices(roomWith(undefined, [ghost]), 0)).toEqual([]);
    expect(buildChoices(roomWith([encode(1)], [ghostWith([encode(1), encode(2)])]), 1)).toEqual(
      [],
    );
  });

  it("gives no Choices when the code result holds a function", () => {
    const ghost = ghostWith([encode(2)]);
    expect(buildChoices(roomWith([encode(() => 0)], [ghost]), 0)).toEqual([]);
    expect(buildChoices(roomWith([encode([1, () => 0])], [ghost]), 0)).toEqual([]);
  });

  it("gives one Choice when every candidate is equal", () => {
    const same = encode([1, 2]);
    const room = roomWith([same], [ghostWith([same]), ghostWith([same])]);
    expect(texts(room, 0)).toEqual(["[1, 2]"]);
  });

  it("imports only relative paths in choices.ts", () => {
    const pattern = /\b(?:from|import)\s*\(?\s*["']([^"']+)["']/g;
    const specifiers = [...choicesSource.matchAll(pattern)].map((m) => m[1]);
    expect(specifiers.length).toBeGreaterThan(0);
    for (const specifier of specifiers) expect(specifier).toMatch(/^\.\.?\//);
  });
});
