import fc from "fast-check";
import { assert, beforeAll, describe, expect, it } from "vitest";
import { valueArb } from "../../tests/value-arb.ts";
import { loadQuickJS, readTypedAnswer } from "../../tools/node-sandbox.ts";
import { decode, encode, FN_VALUE } from "./encode.ts";
import { grade } from "./grade.ts";
import { isInvisible } from "./invisible.ts";
import { holdsFunction, printString, printValue } from "./literal.ts";

// Loaded before any test starts, so the read budget measures only the read.
beforeAll(async () => {
  await loadQuickJS();
});

// Values that hold a function are left out. Property 3 covers them.
const printable = valueArb.filter((v) => !holdsFunction(v));

describe("printValue round trip", () => {
  // Feature: local-mode-and-flip, Property 1: Value printing round trip
  // **Validates: Requirements 22.2, 22.5, 22.6, 25.6**
  it("reads a printed value back in QuickJS as a value that grades equal to it", async () => {
    await fc.assert(
      fc.asyncProperty(printable, async (v) => {
        const read = await readTypedAnswer(printValue(v));
        expect(read).toEqual({ ok: true, value: expect.any(String) });
        assert(read.ok);
        expect(grade(v, decode(read.value))).toEqual({ equal: true });
        // grade treats -0 as 0. The same text as encode shows that -0 came back as -0.
        expect(read.value).toBe(encode(v));
      }),
      { numRuns: 300 },
    );
  });
});

// Pieces of a string: plain text, the named invisibles and other invisibles, separators,
// lone surrogates, code points past U+FFFF, quotes and backslashes.
const special = fc.constantFrom(
  "\u00A0", "\t", "\n", "\r", "\u200B", "\u200C", "\u200D", "\uFEFF",
  "\u2028", "\u2029", "\u0000", "\u0085", "\u00AD", "\u3000", "\u{E0001}", '"', "\\", " ",
);
const loneSurrogate = fc.integer({ min: 0xd800, max: 0xdfff }).map((c) => String.fromCharCode(c));
const astral = fc.integer({ min: 0x10000, max: 0x10ffff }).map((c) => String.fromCodePoint(c));
const piece = fc.oneof(fc.string({ maxLength: 4 }), special, loneSurrogate, astral);
const mixedString = fc.array(piece, { maxLength: 12 }).map((parts) => parts.join(""));

function isRawLoneSurrogate(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return ch.length === 1 && code >= 0xd800 && code <= 0xdfff;
}

describe("printValue on strings", () => {
  // Feature: local-mode-and-flip, Property 2: A printed string is one line with every invisible escaped
  // **Validates: Requirements 22.3**
  it("holds no raw invisible or lone surrogate and reads back equal", async () => {
    await fc.assert(
      fc.asyncProperty(mixedString, async (s) => {
        const printed = printValue(s);
        // for...of gives each code point, and a lone surrogate as its own one unit string.
        for (const ch of printed) {
          expect(isInvisible(ch)).toBe(false);
          expect(isRawLoneSurrogate(ch)).toBe(false);
        }
        const read = await readTypedAnswer(printed);
        assert(read.ok);
        expect(grade(s, decode(read.value))).toEqual({ equal: true });
      }),
      { numRuns: 300 },
    );
  });
});

describe("printValue", () => {
  it("prints arrays, holes and keys", () => {
    expect(printValue([10, 9, 2])).toBe("[10, 9, 2]");
    const midHole: unknown[] = [1, 2, 3];
    delete midHole[1];
    expect(printValue(midHole)).toBe("[1, , 3]");
    const tailHole: unknown[] = [1];
    tailHole.length = 2;
    expect(printValue(tailHole)).toBe("[1, ,]");
    const proto = Object.fromEntries([["__proto__", 1], ["a-b", 2], ["ok", 3]]);
    expect(printValue(proto)).toBe('{ ["__proto__"]: 1, "a-b": 2, ok: 3 }');
  });

  it("prints numbers, dates, maps and sets", () => {
    expect([-0, NaN, Infinity, -Infinity, 123n].map(printValue)).toEqual([
      "-0",
      "NaN",
      "Infinity",
      "-Infinity",
      "123n",
    ]);
    expect(printValue(new Date(NaN))).toBe("new Date(NaN)");
    expect(printValue(new Date(5))).toBe("new Date(5)");
    expect(printValue(new Map())).toBe("new Map()");
    expect(printValue(new Map([["a", 1]]))).toBe('new Map([["a", 1]])');
    expect(printValue(new Set([1, 2]))).toBe("new Set([1, 2])");
  });

  it("escapes strings and refuses a function", () => {
    expect(printString("wait…")).toBe('"wait…"');
    expect(printString('a\n"\\\u00A0\uD800\u{E0001}')).toBe('"a\\n\\"\\\\\\u00A0\\uD800\\u{E0001}"');
    expect(() => printValue(FN_VALUE)).toThrow(TypeError);
    expect(holdsFunction(new Map([[1, [FN_VALUE]]]))).toBe(true);
    expect(holdsFunction({ a: [1, new Set([2])] })).toBe(false);
  });
});
