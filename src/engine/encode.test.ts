import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { valueArb } from "../../tests/value-arb.ts";
import { decode, encode } from "./encode.ts";
import { grade } from "./grade.ts";

describe("encode and decode", () => {
  // Feature: run-and-grade, Property 1: Encode round trip
  // **Validates: Requirements 9.3, 9.5**
  it("gives back a value that grades equal to the value encoded", () => {
    fc.assert(
      fc.property(valueArb, (v) => {
        const text = encode(v);
        const back = decode(text);
        expect(grade(back, v)).toEqual({ equal: true });
        // grade treats -0 as 0. The same text again shows that a -0 came back as -0.
        expect(encode(back)).toBe(text);
      }),
      { numRuns: 1000 },
    );
  });

  // Property 1 found this. Node 24's JSON.parse read the second key '"' as "\" here.
  it("keeps an escaped one character key after an object with the key \\", () => {
    decode(encode({ "ghost run": 0, "\\": 0 }));
    const later = { "ghost run": new Date(NaN), '"': "" };
    expect(Object.keys(decode(encode(later)) as object)).toEqual(["ghost run", '"']);
  });
});
