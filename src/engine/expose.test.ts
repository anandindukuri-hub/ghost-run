import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { valueArb } from "../../tests/value-arb.ts";
import { changedLines, changedSpan, changeParts, exposeCheck, exposeParts, spanBounds } from "./expose.ts";
import type { Part, Side } from "./expose.ts";
import { grade } from "./grade.ts";

const returned = (value: unknown): Side => ({ ok: true, value });
const threw: Side = { ok: false };

describe("exposeCheck", () => {
  it("exposes when both return different values", () => {
    expect(exposeCheck(returned(1), returned(2))).toEqual({
      exposed: true,
      kind: "differ",
      copy: 1,
      code: 2,
    });
  });

  it("does not expose when both return equal values", () => {
    expect(exposeCheck(returned([1, 2]), returned([1, 2]))).toEqual({
      exposed: false,
      kind: "same",
      copy: [1, 2],
      code: [1, 2],
    });
  });

  it("exposes when exactly one side throws", () => {
    expect(exposeCheck(threw, returned(3))).toEqual({ exposed: true, kind: "copyThrew", code: 3 });
    expect(exposeCheck(returned(3), threw)).toEqual({ exposed: true, kind: "codeThrew", copy: 3 });
  });

  it("does not expose when both throw", () => {
    expect(exposeCheck(threw, threw)).toEqual({ exposed: false, kind: "bothThrew" });
  });
});

// Joins parts into one line. Values here are plain JSON values, so JSON.stringify stands in for showValue.
function joined(parts: Part[]): string {
  return parts
    .map((part) => ("value" in part ? JSON.stringify(part.value) : "code" in part ? part.code : part.text))
    .join("");
}

// Requirements 9.3 to 9.7, 19.1: the five cases with their exact words.
describe("Expose_Check words", () => {
  const words = (copy: Side, code: Side) => joined(exposeParts(exposeCheck(copy, code)));

  it("words a copy that throws while the code returns", () => {
    expect(words(threw, returned(3))).toBe("The copy threw an error. The code returned 3.");
  });

  it("words a code that throws while the copy returns", () => {
    expect(words(returned("A"), threw)).toBe('The copy returned "A". The code threw an error.');
  });

  it("words two different results", () => {
    expect(words(returned([9, 2, 10]), returned([10, 9, 2]))).toBe(
      "The copy returned [9,2,10]. The code returned [10,9,2].",
    );
  });

  it("words two equal results", () => {
    expect(words(returned(true), returned(true))).toBe("The copy and the code both returned true.");
  });

  it("words two throws", () => {
    expect(words(threw, threw)).toBe("The copy and the code both threw an error.");
  });

  it("keeps each value as its own part", () => {
    expect(exposeParts(exposeCheck(returned(1), returned(2)))).toEqual([
      { text: "The copy returned " },
      { value: 1 },
      { text: ". The code returned " },
      { value: 2 },
      { text: "." },
    ]);
  });
});

// Requirements 10.3, 10.4, 19.3.
describe("Changed_Span examples", () => {
  it("cuts a flipped comparison down to the operator", () => {
    expect(changedSpan("if (a > b) {", "if (a >= b) {")).toEqual({ before: ">", after: ">=" });
  });

  it("widens both sides by one word when one side would be empty", () => {
    expect(changedSpan("total =  price;", "total = - price;")).toEqual({
      before: "=  price;",
      after: "= - price;",
    });
  });

  it("stretches the cut to whole words", () => {
    expect(changedSpan("return x;", "return x + 1;")).toEqual({ before: "x;", after: "x + 1;" });
  });

  it("finds the line by file numbering in both code texts", () => {
    const real = "function max(a, b) {\n  if (a > b) {\n    return a;\n  }\n  return b;\n}";
    const copy = real.replace("a > b", "a >= b");
    expect(changedLines(real, copy, 98, 99)).toEqual({ before: ">", after: ">=" });
  });

  it("reads the hidden change line", () => {
    const parts = changeParts(99, { before: ">", after: ">=" });
    expect(joined(parts)).toBe("The hidden change is on line 99: > became >=.");
    expect(parts.filter((part) => "code" in part)).toEqual([{ code: ">" }, { code: ">=" }]);
  });
});

// Feature: mock-defense-and-brief, Property 6: The Expose_Check and its words follow the two sides
// **Validates: Requirements 8.2, 8.3, 8.4, 8.5, 8.6, 8.9, 9.3, 9.4, 9.5, 9.6, 9.7, 19.2**
describe("Property 6: the Expose_Check and its words follow the two sides", () => {
  const side: fc.Arbitrary<Side> = fc.oneof(fc.constant(threw), valueArb.map(returned));
  // A third of the pairs hold one value on both sides, so "same" comes up often.
  const pair = fc.oneof(
    fc.tuple(side, side),
    fc.tuple(side, side),
    valueArb.map((value) => [returned(value), returned(value)] as const),
  );

  // The words of each case, with the sides' own values where they returned.
  function expected(copy: Side, code: Side): Part[] {
    if (copy.ok && code.ok) {
      if (grade(copy.value, code.value).equal) {
        return [{ text: "The copy and the code both returned " }, { value: copy.value }, { text: "." }];
      }
      return [
        { text: "The copy returned " },
        { value: copy.value },
        { text: ". The code returned " },
        { value: code.value },
        { text: "." },
      ];
    }
    if (code.ok) {
      return [{ text: "The copy threw an error. The code returned " }, { value: code.value }, { text: "." }];
    }
    if (copy.ok) {
      return [{ text: "The copy returned " }, { value: copy.value }, { text: ". The code threw an error." }];
    }
    return [{ text: "The copy and the code both threw an error." }];
  }

  // Text parts match by text and value parts by Object.is, so NaN, -0 and references count.
  function sameParts(actual: Part[], wanted: Part[]): boolean {
    return (
      actual.length === wanted.length &&
      actual.every((part, i) => {
        const want = wanted[i];
        if ("value" in want) return "value" in part && Object.is(part.value, want.value);
        if ("text" in want) return "text" in part && !("value" in part) && part.text === want.text;
        return "code" in part && part.code === want.code;
      })
    );
  }

  it("exposes exactly when the sides differ or one side threw, and words the matching case", () => {
    fc.assert(
      fc.property(pair, ([copy, code]) => {
        const result = exposeCheck(copy, code);
        const oneThrew = copy.ok !== code.ok;
        const differ = copy.ok && code.ok && !grade(copy.value, code.value).equal;
        expect(result.exposed).toBe(differ || oneThrew);
        expect(sameParts(exposeParts(result), expected(copy, code))).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
});

// Feature: mock-defense-and-brief, Property 7: The Changed_Span is a word aligned cut of both lines
// **Validates: Requirements 10.2, 10.4**
describe("Property 7: the Changed_Span is a word aligned cut of both lines", () => {
  // Spaces, code characters, an emoji (a surrogate pair) and lone high and low surrogates.
  const piece = fc.constantFrom("a", "b", "x", "=", ">", "(", " ", " ", "😀", "\uD800", "\uDC00");
  const text = (max: number) => fc.array(piece, { maxLength: max }).map((parts) => parts.join(""));

  // b is a with the code units from i to j replaced by a new run. An empty run deletes and i = j inserts.
  const lines = text(12)
    .chain((a) =>
      fc
        .tuple(fc.nat({ max: a.length }), fc.nat({ max: a.length }), text(4))
        .map(([x, y, run]) => {
          const [i, j] = x <= y ? [x, y] : [y, x];
          return { a, b: a.slice(0, i) + run + a.slice(j) };
        }),
    )
    .filter(({ a, b }) => a !== b && a.trim() !== "" && b.trim() !== "");

  const isHigh = (c: number) => c >= 0xd800 && c <= 0xdbff;
  const isLow = (c: number) => c >= 0xdc00 && c <= 0xdfff;
  const splitsPair = (s: string, i: number) => isHigh(s.charCodeAt(i - 1)) && isLow(s.charCodeAt(i));
  const atSpaceOrEnd = (s: string, i: number) => i === s.length || s[i] === " ";

  it("keeps a shared start and end, cuts at spaces and never gives an empty side", () => {
    fc.assert(
      fc.property(lines, ({ a, b }) => {
        const { start, endA, endB } = spanBounds(a, b);
        expect(a.slice(0, start)).toBe(b.slice(0, start));
        expect(a.slice(endA)).toBe(b.slice(endB));
        expect(start === 0 || a[start - 1] === " ").toBe(true);
        expect(atSpaceOrEnd(a, endA)).toBe(true);
        expect(atSpaceOrEnd(b, endB)).toBe(true);
        for (const i of [start, endA]) expect(splitsPair(a, i)).toBe(false);
        for (const i of [start, endB]) expect(splitsPair(b, i)).toBe(false);
        const span = changedSpan(a, b);
        expect(span.before).not.toBe("");
        expect(span.after).not.toBe("");
      }),
      { numRuns: 300 },
    );
  });
});
