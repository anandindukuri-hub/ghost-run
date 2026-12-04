import type { RuleId } from "./types.ts";

export type RuleCard = { wrong: string; truth: string; fix: string };

type CardId = Extract<
  RuleId,
  | "sort-numeric"
  | "or-precedence"
  | "sort-copy"
  | "slice-inclusive"
  | "or-keeps-zero"
  | "plus-adds"
  | "buggy-1978"
  | "buggy-no-decrement"
>;

export const RULE_CARDS: Record<CardId, RuleCard> = {
  "sort-numeric": {
    wrong: "sort() compares numbers.",
    truth: "JavaScript compares them as text.",
    fix: "Pass a compare function to sort numbers: sort((a, b) => a - b).",
  },
  "or-precedence": {
    wrong: "the || applies only to the last term.",
    truth: "JavaScript does every + first and applies || to the whole sum.",
    fix: "Put parentheses around the part || should cover: a + b + (c || d).",
  },
  "sort-copy": {
    wrong: "sort() returns a sorted copy and leaves x alone.",
    truth: "sort() reorders x itself and returns that same array.",
    fix: "Sort a copy when you need x unchanged: [...x].sort(...).",
  },
  "slice-inclusive": {
    wrong: "slice includes the end.",
    truth: "slice(a, b) stops before index b and leaves it out.",
    fix: "Add 1 to the end to include it: slice(a, b + 1).",
  },
  "or-keeps-zero": {
    wrong: "|| keeps 0 and empty strings.",
    truth: "|| treats 0 and empty strings as missing and uses the fallback.",
    fix: "Use ?? to keep 0 and empty strings: v ?? fallback.",
  },
  "plus-adds": {
    wrong: "+ adds numbers even when one side is a string.",
    truth: 'When either side is a string, + joins them as text: "2" + "1" is "21".',
    fix: "Turn both sides into numbers first: Number(a) + Number(b).",
  },
  "buggy-1978": {
    wrong: "take the smaller digit from the bigger one in every column.",
    truth: "Real subtraction borrows from the next column when the top digit is smaller.",
    fix: "Add 10 to the top digit and take 1 from the next column.",
  },
  "buggy-no-decrement": {
    wrong: "a borrow only adds 10 to the top digit.",
    truth: "The 10 comes from the next column, which then has 1 less.",
    fix: "After you add the 10, take 1 from the next column.",
  },
};

// The 1978 room's own card, kept here and not in the pack.
export const ROOM_1978_CARD: string =
  "In 1978 BUGGY (Brown and Burton) found the rules behind children's subtraction mistakes. One child takes the smaller digit from the bigger one in every column: 400 minus 1 becomes 401. Try it: answer like that child. Ghost Run runs each wrong rule as code and finds yours.";

function hasCard(rule: RuleId): rule is CardId {
  return Object.hasOwn(RULE_CARDS, rule);
}

export function cardFor(rule: RuleId): RuleCard | undefined {
  return hasCard(rule) ? RULE_CARDS[rule] : undefined;
}
