import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { attemptAt, fitRoomArb, simulate, tableRoom } from "../../tests/room-arb.ts";
import { decode, encode } from "./encode.ts";
import { fit, ideasInPlay, nextInput } from "./fit.ts";
import type { Attempt } from "./fit.ts";
import { grade } from "./grade.ts";
import type { Room } from "./types.ts";

// The attempt the Function_Screen records for an answer at one input.
function answer(room: Room, index: number, value: unknown): Attempt {
  return attemptAt(room, index, encode(value));
}

function same(a: string, b: string): boolean {
  return grade(decode(a), decode(b)).equal;
}

// The code's result and every other ghost's result at input i.
function othersAt(room: Room, g: number, i: number): (string | null)[] {
  return [room.outputs![i], ...room.ghosts.filter((_, h) => h !== g).map((h) => h.outputs![i])];
}

// Inputs where ghost g returns a result that differs from the code and every other ghost.
function separating(room: Room, g: number): number[] {
  return room.inputs.flatMap((_, i) => {
    const mine = room.ghosts[g].outputs![i];
    if (mine === null) return [];
    return othersAt(room, g, i).every((o) => o === null || !same(o, mine)) ? [i] : [];
  });
}

// The fit room arbitrary's values, encoded, to give ghost g a result no other idea has.
const MARKS = [0, 1, 2, [1, 2], [2, 1], "a", "b"].map((v) => encode(v));

// A fit room where ghost g gets a result no other idea has on two or three chosen inputs.
// At most four other ideas share an input, so at least three of the seven marks are free.
const separatedArb = fitRoomArb
  .filter((room) => room.inputs.length >= 2 && room.ghosts.length >= 1)
  .chain((room) =>
    fc.record({
      room: fc.constant(room),
      g: fc.nat(room.ghosts.length - 1),
      at: fc.uniqueArray(fc.nat(room.inputs.length - 1), {
        minLength: 2,
        maxLength: Math.min(3, room.inputs.length),
      }),
      pick: fc.nat(),
    }),
  )
  .map(({ room, g, at, pick }) => {
    const outputs = [...room.ghosts[g].outputs!];
    for (const i of at) {
      const free = MARKS.filter((m) => othersAt(room, g, i).every((o) => o === null || !same(o, m)));
      outputs[i] = free[(pick + i) % free.length];
    }
    const ghosts = room.ghosts.map((ghost, h) => (h === g ? { ...ghost, outputs } : ghost));
    return { room: { ...room, ghosts }, g };
  });

describe("Property 4", () => {
  // Feature: ghosts-and-mirror, Property 4: Fit names the ghost a mimicking student matches
  // **Validates: Requirements 19.1, 19.2, 21.1**
  it("names the ghost a mimicking student matches after two inputs that separate it", () => {
    fc.assert(
      fc.property(separatedArb, ({ room, g }) => {
        const ghost = room.ghosts[g];
        const split = new Set(separating(room, g));
        expect(split.size).toBeGreaterThanOrEqual(2);
        // Where the ghost throws there is no result to copy, so the student answers like the code.
        const { attempts, fits } = simulate(room, (i) => ghost.outputs![i] ?? room.outputs![i]);
        let seen = 0;
        const second = attempts.findIndex((a) => split.has(a.index) && ++seen === 2);
        expect(second).toBeGreaterThanOrEqual(0);
        const wrong = attempts.slice(0, second + 1).filter((a) => !same(a.real, a.answer));
        const matched = wrong.filter((a) => a.ghosts[g] !== null && same(a.ghosts[g]!, a.answer));
        expect(matched.length).toBeGreaterThanOrEqual(2);
        expect(wrong.length - matched.length).toBe(0);
        for (const named of fits.slice(second)) expect(named).toBe(ghost);
      }),
      { numRuns: 100 },
    );
  });
});

describe("Property 5", () => {
  // Feature: ghosts-and-mirror, Property 5: A correct student is never given a ghost
  // **Validates: Requirements 19.5, 21.2**
  it("never names a ghost for a student who always gives the real result", () => {
    fc.assert(
      fc.property(fitRoomArb, (room) => {
        const { attempts, fits } = simulate(room, (i) => room.outputs![i]);
        expect(attempts.length).toBeGreaterThan(0);
        for (const a of attempts) expect(same(a.real, a.answer)).toBe(true);
        for (const named of fits) expect(named).toBe("none");
      }),
      { numRuns: 100 },
    );
  });
});

// A fit room with a shuffled subset of its inputs answered. Each answer is the real result,
// a ghost's result or a pool value, so the ideas in play vary.
const answeredArb = fitRoomArb.chain((room) =>
  fc.record({
    room: fc.constant(room),
    picks: fc.shuffledSubarray([...room.inputs.keys()]).chain((indexes) =>
      fc.tuple(...indexes.map((index) => fc.record({ index: fc.constant(index), from: fc.nat(), mark: fc.nat() }))),
    ),
  }),
).map(({ room, picks }) => {
  const attempts = picks.map(({ index, from, mark }) => {
    const choices = [room.outputs![index], ...room.ghosts.flatMap((g) => g.outputs![index] ?? [])];
    const chosen = from % (choices.length + 1);
    const value = chosen < choices.length ? choices[chosen] : MARKS[mark % MARKS.length];
    return attemptAt(room, index, value);
  });
  return { room, attempts };
});

describe("Property 6", () => {
  // Feature: ghosts-and-mirror, Property 6: The next input is always one the student has not answered
  // **Validates: Requirements 21.3**
  it("returns an unanswered input or null when every input is answered", () => {
    fc.assert(
      fc.property(answeredArb, ({ room, attempts }) => {
        const answered = new Set(attempts.map((a) => a.index));
        const next = nextInput(room, attempts);
        if (answered.size === room.inputs.length) {
          expect(next).toBeNull();
          return;
        }
        expect(next).not.toBeNull();
        expect(Number.isInteger(next)).toBe(true);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThan(room.inputs.length);
        expect(answered.has(next!)).toBe(false);
      }),
      { numRuns: 100 },
    );
  });
});

// The same tie tolerance as fit.ts.
const TIE = 1e-9;

// The ideas in play, recomputed from Requirements 20.1 and 20.2: the code and every ghost
// with fewer than two misses. A null ghost result is a miss.
function expectedIdeas(room: Room, attempts: Attempt[]): ("code" | number)[] {
  const ghosts = room.ghosts.flatMap((ghost, g) => {
    const misses = attempts.filter((a) => {
      const result = ghost.outputs![a.index];
      return result === null || !same(result, a.answer);
    }).length;
    return misses < 2 ? [g] : [];
  });
  return ["code", ...ghosts];
}

// The score of input i: group the ideas by result, every null in one shared group.
function scoreAt(room: Room, ideas: ("code" | number)[], i: number): number {
  const groups: { rep: string | null; size: number }[] = [];
  for (const idea of ideas) {
    const result = idea === "code" ? room.outputs![i] : room.ghosts[idea].outputs![i];
    const group = groups.find((x) =>
      x.rep === null || result === null ? x.rep === result : same(x.rep, result),
    );
    if (group) group.size++;
    else groups.push({ rep: result, size: 1 });
  }
  return groups.reduce((sum, { size }) => sum + (size / ideas.length) * Math.log2(size), 0);
}

describe("Property 7", () => {
  // Feature: ghosts-and-mirror, Property 7: The next input has the lowest score, earliest on a tie
  // **Validates: Requirements 20.3, 20.4, 20.5, 20.6, 20.7**
  it("returns the unused input with the lowest score, earliest on a tie", () => {
    fc.assert(
      fc.property(answeredArb, ({ room, attempts }) => {
        const ideas = expectedIdeas(room, attempts);
        expect(ideasInPlay(room, attempts)).toEqual(ideas);
        const answered = new Set(attempts.map((a) => a.index));
        const unused = [...room.inputs.keys()].filter((i) => !answered.has(i));
        const next = nextInput(room, attempts);
        if (unused.length === 0) {
          expect(next).toBeNull();
          return;
        }
        const scores = unused.map((i) => scoreAt(room, ideas, i));
        const lowest = Math.min(...scores);
        const earliest = unused[scores.findIndex((s) => s <= lowest + TIE)];
        expect(next).toBe(earliest);
        expect(scoreAt(room, ideas, next!)).toBeLessThanOrEqual(lowest + TIE);
        if (ideas.length === 1) expect(next).toBe(unused[0]);
      }),
      { numRuns: 100 },
    );
  });
});

describe("the fit room arbitrary", () => {
  it("makes rooms with one real and one ghost result per input", () => {
    fc.assert(
      fc.property(fitRoomArb, (room) => {
        expect(room.inputs.length).toBeGreaterThan(0);
        expect(room.outputs).toHaveLength(room.inputs.length);
        for (const ghost of room.ghosts) expect(ghost.outputs).toHaveLength(room.inputs.length);
      }),
    );
  });

  it("simulates a student who answers each input at most once", () => {
    fc.assert(
      fc.property(fitRoomArb, (room) => {
        const { attempts, fits } = simulate(room, (i) => room.outputs![i]);
        const indexes = attempts.map((a) => a.index);
        expect(new Set(indexes).size).toBe(indexes.length);
        expect(fits).toHaveLength(attempts.length);
      }),
    );
  });
});

describe("the topScores worked check", () => {
  const room = tableRoom(
    ["[[10, 9, 2]]", "[[100, 25, 3]]", "[[]]", "[[1]]"],
    [[9, 2, 10], [3, 25, 100], [], [1]],
    [{ rule: "sort-numeric", outputs: [[10, 9, 2], [100, 25, 3], [], [1]] }],
  );

  it("asks [100, 25, 3] second and names sort-numeric after both answers", () => {
    const first = answer(room, 0, [10, 9, 2]);
    expect(nextInput(room, [first])).toBe(1);
    expect(fit(room, [first])).toBe("none");
    const both = [first, answer(room, 1, [100, 25, 3])];
    expect(fit(room, both)).toBe(room.ghosts[0]);
    expect(ideasInPlay(room, both)).toEqual(["code", 0]);
  });
});

describe("a null ghost result", () => {
  const room = tableRoom(
    ["[1]", "[2]", "[3]"],
    [1, 2, 3],
    [
      { rule: "sort-numeric", outputs: [null, null, 9] },
      { rule: "or-precedence", outputs: [null, 7, 8] },
    ],
  );

  it("never matches an answer and counts as a miss", () => {
    const attempts = [answer(room, 0, null), answer(room, 1, null)];
    expect(fit(room, attempts)).toBe("none");
    expect(ideasInPlay(room, attempts)).toEqual(["code"]);
  });

  it("joins one shared group in nextInput", () => {
    // At input 0 both ghosts are null: groups {code} and {both ghosts}, score 2/3.
    // At input 1 the results 2, null and 7 differ: score 0, so input 1 wins.
    expect(nextInput(room, [])).toBe(1);
  });
});

describe("nextInput", () => {
  it("takes the earliest unused input of a room with no outputs and no ghosts", () => {
    const room: Room = { ...tableRoom(["[1]", "[2]"], [], []), outputs: undefined };
    const attempt: Attempt = { index: 0, answer: "1", real: "1", ghosts: [] };
    expect(nextInput(room, [])).toBe(0);
    expect(nextInput(room, [attempt])).toBe(1);
  });

  it("returns null when every input is answered", () => {
    const room = tableRoom(["[1]"], [1], []);
    expect(nextInput(room, [answer(room, 0, 1)])).toBeNull();
  });
});
