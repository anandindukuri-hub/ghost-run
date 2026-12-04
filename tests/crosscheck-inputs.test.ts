import { describe, expect, it } from "vitest";
import { readPreparedInputs } from "../tools/pack.ts";

const CLOCK = "src/components/new/hours.ts#clock";
const PARTY = "src/lib/booking.ts#partySize";
const SMART = "src/components/kit/typo.ts#smart";
const TOP = "src/lib/leaderboard.ts#topScores";

describe("examples/inputs/crosscheck-demo.json", () => {
  const prepared = readPreparedInputs("crosscheck-demo");

  it("lists the Start here functions in order", () => {
    expect(prepared?.startHere).toEqual([PARTY, CLOCK]);
  });

  it("holds exactly the four input lists, each in order", () => {
    expect(prepared).not.toBeNull();
    const inputs = prepared?.inputs ?? {};
    expect(Object.keys(inputs).sort()).toEqual([CLOCK, SMART, PARTY, TOP].sort());
    expect(inputs[CLOCK]).toEqual(["[750]", "[30]", "[720]", "[45]"]);
    expect(inputs[SMART]).toEqual(['["wait..."]', '["it\'s here"]']);
    expect(inputs[TOP]).toEqual(["[[10, 9, 2]]", "[[100, 25, 3]]"]);
    expect(inputs[PARTY]).toEqual(['["2", "1"]', '["4", "0"]', '["1", "3"]', '["10", "2"]']);
  });
});
