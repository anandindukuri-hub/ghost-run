import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isInvisible as engineIsInvisible, showInvisible } from "./invisible.ts";

// The named rows of the marker table in design.md.
const NAMED = [
  { name: "non breaking space", char: "\u00A0", marker: "<NBSP>" },
  { name: "tab", char: "\u0009", marker: "<TAB>" },
  { name: "line feed", char: "\u000A", marker: "<LF>" },
  { name: "carriage return", char: "\u000D", marker: "<CR>" },
  { name: "zero width space", char: "\u200B", marker: "<ZWSP>" },
  { name: "zero width non joiner", char: "\u200C", marker: "<ZWNJ>" },
  { name: "zero width joiner", char: "\u200D", marker: "<ZWJ>" },
  { name: "byte order mark", char: "\uFEFF", marker: "<BOM>" },
];

// Invisible characters with no name in the table.
const UNNAMED = [
  { name: "thin space", char: "\u2009", marker: "<U+2009>" },
  { name: "bell", char: "\u0007", marker: "<U+0007>" },
  { name: "language tag past U+FFFF", char: "\u{E0001}", marker: "<U+E0001>" },
];

// The test's own rule: a Unicode space or separator, a control or a format character.
// The ordinary space is not invisible.
function isInvisible(ch: string): boolean {
  return ch !== " " && /^[\p{Z}\p{Cc}\p{Cf}]$/u.test(ch);
}

// Every invisible code point, found by one scan. About 250 qualify.
function invisibleCodePoints(): number[] {
  const found: number[] = [];
  for (let cp = 0; cp <= 0x10ffff; cp++) {
    if (isInvisible(String.fromCodePoint(cp))) found.push(cp);
  }
  return found;
}

describe("isInvisible", () => {
  it("agrees with the test's rule on every code point", () => {
    const expected = new Set(invisibleCodePoints());
    for (let cp = 0; cp <= 0x10ffff; cp++) {
      if (engineIsInvisible(String.fromCodePoint(cp)) !== expected.has(cp)) {
        throw new Error(`isInvisible disagrees at U+${cp.toString(16).toUpperCase()}`);
      }
    }
  });

  it("gives the same answer when called again", () => {
    expect([engineIsInvisible("\u00A0"), engineIsInvisible("\u00A0")]).toEqual([true, true]);
    expect([engineIsInvisible("\n"), engineIsInvisible("\t")]).toEqual([true, true]);
  });

  it("is false for the ordinary space, a lone surrogate and more than one character", () => {
    expect(engineIsInvisible(" ")).toBe(false);
    expect(engineIsInvisible("a")).toBe(false);
    expect(engineIsInvisible("\uD800")).toBe(false);
    expect(engineIsInvisible("\u00A0\u00A0")).toBe(false);
    expect(engineIsInvisible("")).toBe(false);
  });
});

describe("showInvisible", () => {
  it.each(NAMED)("shows a $name as $marker", ({ char, marker }) => {
    expect(showInvisible(char)).toBe(marker);
  });

  it.each(UNNAMED)("shows a $name as its code point $marker", ({ char, marker }) => {
    expect(showInvisible(char)).toBe(marker);
  });

  it("leaves the ordinary space and plain text as they are", () => {
    expect(showInvisible(" ")).toBe(" ");
    expect(showInvisible("wait for it")).toBe("wait for it");
    // An ellipsis is visible, so it stays.
    expect(showInvisible("wait\u2026")).toBe("wait\u2026");
  });

  it("marks every invisible character in a longer text", () => {
    expect(showInvisible("one\u00A0two three\u0009four\u2009five")).toBe(
      "one<NBSP>two three<TAB>four<U+2009>five",
    );
  });

  // Feature: run-and-grade, Property 11: Invisible markers are injective
  // **Validates: Requirements 10.10, 10.15, 19.6, 19.7**
  it("gives two different invisible characters two different visible markers", () => {
    // Code points, not characters, so a failing pair prints readably.
    const table = NAMED.map((row) => row.char.codePointAt(0)!);
    const codePoint = fc.oneof(fc.constantFrom(...table), fc.constantFrom(...invisibleCodePoints()));
    const pair = fc.uniqueArray(codePoint, { minLength: 2, maxLength: 2 });
    fc.assert(
      fc.property(pair, ([cpA, cpB]) => {
        const a = String.fromCodePoint(cpA);
        const b = String.fromCodePoint(cpB);
        const markerA = showInvisible(a);
        const markerB = showInvisible(b);
        expect(markerA).not.toBe(markerB);
        // Each marker holds no invisible character, so it differs from the character it replaces.
        expect([...markerA].some(isInvisible)).toBe(false);
        expect([...markerB].some(isInvisible)).toBe(false);
        // The ordinary space between them stays as it is.
        expect(showInvisible(`${a} ${b}`)).toBe(`${markerA} ${markerB}`);
      }),
      { numRuns: 1000 },
    );
  });
});
