import { describe, expect, it } from "vitest";
import { ROOM_1978_CARD, RULE_CARDS, cardFor } from "./rules.ts";
import type { RuleId } from "./types.ts";

describe("RULE_CARDS", () => {
  it("holds the sort-numeric card text", () => {
    expect(RULE_CARDS["sort-numeric"]).toEqual({
      wrong: "sort() compares numbers.",
      truth: "JavaScript compares them as text.",
      fix: "Pass a compare function to sort numbers: sort((a, b) => a - b).",
    });
  });

  it("holds the or-precedence card text", () => {
    expect(RULE_CARDS["or-precedence"]).toEqual({
      wrong: "the || applies only to the last term.",
      truth: "JavaScript does every + first and applies || to the whole sum.",
      fix: "Put parentheses around the part || should cover: a + b + (c || d).",
    });
  });

  it("holds the sort-copy card text", () => {
    expect(RULE_CARDS["sort-copy"]).toEqual({
      wrong: "sort() returns a sorted copy and leaves x alone.",
      truth: "sort() reorders x itself and returns that same array.",
      fix: "Sort a copy when you need x unchanged: [...x].sort(...).",
    });
  });

  it("holds the slice-inclusive card text", () => {
    expect(RULE_CARDS["slice-inclusive"]).toEqual({
      wrong: "slice includes the end.",
      truth: "slice(a, b) stops before index b and leaves it out.",
      fix: "Add 1 to the end to include it: slice(a, b + 1).",
    });
  });

  it("holds the or-keeps-zero card text", () => {
    expect(RULE_CARDS["or-keeps-zero"]).toEqual({
      wrong: "|| keeps 0 and empty strings.",
      truth: "|| treats 0 and empty strings as missing and uses the fallback.",
      fix: "Use ?? to keep 0 and empty strings: v ?? fallback.",
    });
  });

  it("holds a card for exactly the eight rule ids", () => {
    expect(Object.keys(RULE_CARDS).sort()).toEqual(
      [
        "sort-numeric",
        "or-precedence",
        "sort-copy",
        "slice-inclusive",
        "or-keeps-zero",
        "plus-adds",
        "buggy-1978",
        "buggy-no-decrement",
      ].sort(),
    );
  });

  it("holds the plus-adds card text", () => {
    expect(RULE_CARDS["plus-adds"]).toEqual({
      wrong: "+ adds numbers even when one side is a string.",
      truth: 'When either side is a string, + joins them as text: "2" + "1" is "21".',
      fix: "Turn both sides into numbers first: Number(a) + Number(b).",
    });
  });

  it("holds the buggy-1978 card text", () => {
    expect(RULE_CARDS["buggy-1978"]).toEqual({
      wrong: "take the smaller digit from the bigger one in every column.",
      truth: "Real subtraction borrows from the next column when the top digit is smaller.",
      fix: "Add 10 to the top digit and take 1 from the next column.",
    });
  });

  it("holds the buggy-no-decrement card text", () => {
    expect(RULE_CARDS["buggy-no-decrement"]).toEqual({
      wrong: "a borrow only adds 10 to the top digit.",
      truth: "The 10 comes from the next column, which then has 1 less.",
      fix: "After you add the 10, take 1 from the next column.",
    });
  });

  it("uses no em dash, no en dash and no comma before and or or", () => {
    const texts = [ROOM_1978_CARD];
    for (const card of Object.values(RULE_CARDS)) {
      texts.push(card.wrong, card.truth, card.fix);
    }
    for (const text of texts) {
      expect(text).not.toMatch(/[\u2014\u2013]/);
      expect(text).not.toMatch(/,\s*(and|or)\b/);
    }
  });
});

describe("ROOM_1978_CARD", () => {
  it("holds the 1978 room card text", () => {
    expect(ROOM_1978_CARD).toBe(
      "In 1978 BUGGY (Brown and Burton) found the rules behind children's subtraction mistakes. One child takes the smaller digit from the bigger one in every column: 400 minus 1 becomes 401. Try it: answer like that child. Ghost Run runs each wrong rule as code and finds yours.",
    );
  });
});

describe("cardFor", () => {
  it("returns the card for an id that has one", () => {
    expect(cardFor("sort-numeric")).toBe(RULE_CARDS["sort-numeric"]);
    expect(cardFor("or-precedence")).toBe(RULE_CARDS["or-precedence"]);
    expect(cardFor("sort-copy")).toBe(RULE_CARDS["sort-copy"]);
    expect(cardFor("slice-inclusive")).toBe(RULE_CARDS["slice-inclusive"]);
    expect(cardFor("or-keeps-zero")).toBe(RULE_CARDS["or-keeps-zero"]);
    expect(cardFor("plus-adds")).toBe(RULE_CARDS["plus-adds"]);
    expect(cardFor("buggy-1978")).toBe(RULE_CARDS["buggy-1978"]);
    expect(cardFor("buggy-no-decrement")).toBe(RULE_CARDS["buggy-no-decrement"]);
  });

  it.each<RuleId>(["assign-copy", "loop-bound", "div-floor", "map-parseint", "compare-flip"])(
    "returns undefined for %s, which has no card",
    (rule) => {
      expect(cardFor(rule)).toBeUndefined();
    },
  );
});
