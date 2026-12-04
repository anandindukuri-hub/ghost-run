import { describe, expect, it } from "vitest";
import { decode, encode } from "../engine/encode.ts";
import type { Attempt } from "../engine/fit.ts";
import type { Ghost, Room } from "../engine/types.ts";
import {
  attemptFor,
  beatInputs,
  fitCounts,
  ghostsInPlay,
  is1978,
  isStale,
  noSingleIdea,
  pickNext,
} from "./inputFlow.ts";

function ghost(outputs: (string | null)[]): Ghost {
  return { rule: "sort-numeric", line: 3, before: "", after: "", bundle: "", outputs };
}

const base: Room = {
  id: "src/leaderboard.ts#topScores",
  file: "src/leaderboard.ts",
  name: "topScores",
  line: 2,
  code: "",
  tier: "run",
  usedBy: 0,
  params: [],
  returns: "unknown",
  inputs: ["[[10, 9, 2]]", "[[100, 25, 3]]", "[[1]]"],
  ghosts: [],
};

// The code returns 1, 2, 3. Ghost 0 agrees with the code on input 1 only, ghost 1 on input 2 only.
const prepared: Room = {
  ...base,
  outputs: [encode(1), encode(2), encode(3)],
  ghosts: [ghost([encode(9), encode(2), null]), ghost([encode(9), encode(8), encode(3)])],
};

function wrongAt(index: number, answer: unknown): Attempt {
  return attemptFor(prepared, index, answer, index + 1);
}

describe("attemptFor", () => {
  it("records the prepared real result and every ghost's stored result at the input", () => {
    const attempt = attemptFor(prepared, 2, [1, "a"], "live");
    expect(attempt.index).toBe(2);
    expect(decode(attempt.answer)).toEqual([1, "a"]);
    expect(attempt.real).toBe(encode(3));
    expect(attempt.ghosts).toEqual([null, encode(3)]);
  });

  it("uses the live real result when the room has no outputs", () => {
    const attempt = attemptFor(base, 0, "x", "wait…");
    expect(attempt.real).toBe(encode("wait…"));
    expect(attempt.ghosts).toEqual([]);
  });

  it("gives null for a ghost with no stored result there", () => {
    const room: Room = { ...base, ghosts: [{ ...ghost([]), outputs: undefined }] };
    expect(attemptFor(room, 0, 1, 1).ghosts).toEqual([null]);
  });
});

describe("isStale", () => {
  it("is false when the room has no outputs", () => {
    expect(isStale(base, 0, 42)).toBe(false);
  });

  it("is false when the live result grades equal to the prepared one", () => {
    expect(isStale(prepared, 1, 2)).toBe(false);
  });

  it("is true when the live result differs", () => {
    expect(isStale(prepared, 1, 3)).toBe(true);
  });

  it("is true when the prepared result cannot be read", () => {
    expect(isStale({ ...prepared, outputs: ["{"] }, 0, 1)).toBe(true);
  });
});

describe("pickNext", () => {
  it("takes the inputs in order when the room has no outputs", () => {
    const first = attemptFor(base, 0, "a", "b");
    expect(pickNext(base, [first])).toBe(1);
    expect(pickNext(base, [first, attemptFor(base, 1, "a", "b")])).toBe(2);
  });

  it("returns null once every input is answered", () => {
    const all = [0, 1, 2].map((i) => attemptFor(base, i, "a", "b"));
    expect(pickNext(base, all)).toBeNull();
  });

  it("asks nextInput when the room has outputs", () => {
    // With all three ideas in play, input 2 splits the code and ghost 1 from ghost 0's null,
    // input 1 splits the code and ghost 0 from ghost 1. Both score the same, so the earlier wins.
    expect(pickNext(prepared, [wrongAt(0, 9)])).toBe(1);
  });
});

describe("ghostsInPlay", () => {
  it("counts the ghosts that missed fewer than 2 answers", () => {
    expect(ghostsInPlay(prepared, [])).toBe(2);
    // Both ghosts said 9 on input 0. On input 1 the answer 2 misses ghost 1 once.
    expect(ghostsInPlay(prepared, [wrongAt(0, 9), wrongAt(1, 2)])).toBe(2);
    // The answer 5 on input 1 and 5 on input 2 miss both ghosts twice.
    expect(ghostsInPlay(prepared, [wrongAt(1, 5), wrongAt(2, 5)])).toBe(0);
  });
});

describe("fitCounts", () => {
  it("counts the wrong answers and the ones the ghost matched", () => {
    // Input 0: 9 is wrong and both ghosts said 9. Input 1: 8 is wrong, only ghost 1 said 8.
    // Input 2: 3 is right and is not counted.
    const done = [wrongAt(0, 9), wrongAt(1, 8), wrongAt(2, 3)];
    expect(fitCounts(done, 0)).toEqual({ matched: 1, wrong: 2 });
    expect(fitCounts(done, 1)).toEqual({ matched: 2, wrong: 2 });
  });

  it("never matches a ghost that threw", () => {
    expect(fitCounts([wrongAt(2, 7)], 0)).toEqual({ matched: 0, wrong: 1 });
  });
});

describe("beatInputs", () => {
  // The code returns 1 to 4 and the ghost 9 on every input, so all four are Witnesses.
  const four: Room = {
    ...base,
    inputs: ["[1]", "[2]", "[3]", "[4]"],
    outputs: [1, 2, 3, 4].map((n) => encode(n)),
    ghosts: [ghost([9, 9, 9, 9].map((n) => encode(n)))],
  };
  const answeredAt = (...at: number[]) => at.map((i) => attemptFor(four, i, 9, i + 1));

  it("takes two Witnesses in input order", () => {
    expect(beatInputs(prepared, 1, [])).toEqual([0, 1]);
    expect(beatInputs(four, 0, [])).toEqual([0, 1]);
  });

  it("puts unanswered inputs first", () => {
    expect(beatInputs(four, 0, answeredAt(0, 1))).toEqual([2, 3]);
    expect(beatInputs(four, 0, answeredAt(0, 2))).toEqual([1, 3]);
    expect(beatInputs(four, 0, answeredAt(0, 1, 2))).toEqual([3, 0]);
    expect(beatInputs(prepared, 1, [wrongAt(0, 9)])).toEqual([1, 0]);
  });

  it("skips inputs where the ghost agrees with the code or threw", () => {
    // Ghost 0 agrees on input 1 and threw on input 2, so input 0 is its only Witness.
    expect(beatInputs(prepared, 0, [])).toEqual([0]);
  });

  it("skips an input whose stored result cannot be read", () => {
    const broken: Room = { ...four, outputs: ["{", ...(four.outputs ?? []).slice(1)] };
    expect(beatInputs(broken, 0, [])).toEqual([1, 2]);
  });

  it("gives nothing for a room with no stored results", () => {
    expect(beatInputs({ ...four, outputs: undefined }, 0, [])).toEqual([]);
  });
});

describe("noSingleIdea", () => {
  it("needs two wrong answers and no ghost in play", () => {
    expect(noSingleIdea(prepared, [wrongAt(1, 5)])).toBe(false);
    expect(noSingleIdea(prepared, [wrongAt(1, 5), wrongAt(2, 5)])).toBe(true);
    // Two wrong answers both ghosts explain keep them in play.
    expect(noSingleIdea(prepared, [wrongAt(0, 9), wrongAt(1, 8)])).toBe(false);
  });
});

describe("is1978", () => {
  const withRule = (rule: Ghost["rule"]): Ghost => ({ ...ghost([]), rule });

  it("is true when one of the ghosts has the rule id buggy-1978", () => {
    expect(is1978({ ...base, ghosts: [withRule("buggy-1978")] })).toBe(true);
    const both = [withRule("buggy-no-decrement"), withRule("buggy-1978")];
    expect(is1978({ ...base, ghosts: both })).toBe(true);
  });

  it("is false for any other room, also one marked codeAnswerOnly", () => {
    expect(is1978(base)).toBe(false);
    expect(is1978(prepared)).toBe(false);
    expect(is1978({ ...base, ghosts: [withRule("buggy-no-decrement")] })).toBe(false);
    expect(is1978({ ...base, codeAnswerOnly: true })).toBe(false);
  });
});
