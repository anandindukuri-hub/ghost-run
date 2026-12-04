import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { briefCaseArb } from "../../tests/brief-arb.ts";
import { buildBrief, joinNames, lineText, REVIEW_LIMIT } from "./brief.ts";
import type { BriefFacts, BriefLine, LinkTarget, Prediction } from "./brief.ts";
import type { Room, RoomPack } from "./types.ts";

const SMART = "src/components/kit/typo.ts#smart";
const TOP = "src/lib/leaderboard.ts#topScores";
const PLURAL = "src/lib/words.ts#plural";
const SUM = "src/lib/math.ts#sum";

function room(id: string): Room {
  const name = id.split("#")[1];
  return {
    id,
    file: id.split("#")[0],
    name,
    line: 1,
    code: `function ${name}() {}`,
    tier: "run",
    usedBy: 0,
    params: [],
    returns: "unknown",
    inputs: ["[1]", "[2]", "[3]"],
    ghosts: [],
  };
}

const pack: RoomPack = {
  repo: "demo",
  generatedAt: "2025-01-01T00:00:00.000Z",
  rooms: [room(SMART), room(TOP), room(PLURAL), room(SUM)],
};

const p = (roomId: string, index: number, right: boolean): Prediction => ({ roomId, index, right });
const texts = (facts: BriefFacts) => buildBrief(facts, pack).map(lineText);

describe("buildBrief examples", () => {
  it("writes the four lines of Requirement 13.15", () => {
    const facts: BriefFacts = {
      predictions: [
        p(PLURAL, 0, true),
        p(SMART, 1, false),
        p(SUM, 0, true),
        p(PLURAL, 1, true),
        p(TOP, 2, false),
        p(SUM, 1, true),
        p(PLURAL, 2, true),
        p(SUM, 2, true),
      ],
      planted: { roomId: PLURAL, found: true },
      filed: [{ roomId: TOP, test: true }],
    };
    const lines = buildBrief(facts, pack);
    expect(lines.map((l) => l.id)).toEqual(["predictions", "planted", "filed", "review"]);
    expect(lines.map(lineText)).toEqual([
      "6 of 8 predictions right.",
      "1 planted bug found.",
      "1 bug filed from your answer (topScores, test added).",
      "Review tonight: smart and topScores.",
    ]);
    expect(lines[0].link).toEqual({ kind: "function", roomId: SMART, index: 1 });
    expect(lines[1].link).toEqual({ kind: "planted" });
    expect(lines[2].link).toBeUndefined();
    expect(lines[2].parts.filter((x) => x.link).map((x) => x.link)).toEqual([
      { kind: "function", roomId: TOP, index: 2 },
    ]);
    expect(lines[3].parts.filter((x) => x.link).map((x) => [x.text, x.link])).toEqual([
      ["smart", { kind: "function", roomId: SMART, index: 1 }],
      ["topScores", { kind: "function", roomId: TOP, index: 2 }],
    ]);
  });

  it("writes No predictions yet. with no link and no other lines", () => {
    const lines = buildBrief({ predictions: [], planted: null, filed: [] }, pack);
    expect(lines).toEqual([{ id: "predictions", parts: [{ text: "No predictions yet." }] }]);
  });

  it("uses prediction for one and links to the first Prediction when none is wrong", () => {
    const lines = buildBrief({ predictions: [p(SUM, 2, true)], planted: null, filed: [] }, pack);
    expect(lines.map(lineText)).toEqual(["1 of 1 prediction right."]);
    expect(lines[0].link).toEqual({ kind: "function", roomId: SUM, index: 2 });
  });

  it("writes 0 planted bugs found. when the bug was not exposed", () => {
    const facts: BriefFacts = { predictions: [], planted: { roomId: PLURAL, found: false }, filed: [] };
    expect(texts(facts)).toEqual(["No predictions yet.", "0 planted bugs found."]);
  });

  it("writes the plural filed line and links a name with no wrong Prediction to index 0", () => {
    const facts: BriefFacts = {
      predictions: [p(TOP, 1, false)],
      planted: null,
      filed: [
        { roomId: TOP, test: true },
        { roomId: SMART, test: false },
      ],
    };
    const filed = buildBrief(facts, pack)[1];
    expect(lineText(filed)).toBe("2 bugs filed from your answers (topScores, test added; smart).");
    expect(filed.parts.filter((x) => x.link).map((x) => x.link)).toEqual([
      { kind: "function", roomId: TOP, index: 1 },
      { kind: "function", roomId: SMART, index: 0 },
    ]);
  });

  it("names at most REVIEW_LIMIT functions, most wrong first", () => {
    const facts: BriefFacts = {
      predictions: [
        p(SMART, 0, false),
        p(TOP, 0, false),
        p(PLURAL, 0, false),
        p(SUM, 0, false),
        p(SUM, 1, false),
      ],
      planted: null,
      filed: [],
    };
    expect(REVIEW_LIMIT).toBe(3);
    expect(texts(facts)).toEqual(["0 of 5 predictions right.", "Review tonight: sum, smart and topScores."]);
  });

  it("leaves a name the pack does not hold out of the filed and review lines", () => {
    const facts: BriefFacts = {
      predictions: [p("gone.ts#gone", 0, false), p(SMART, 0, false)],
      planted: null,
      filed: [{ roomId: "gone.ts#gone", test: true }],
    };
    expect(texts(facts)).toEqual(["0 of 2 predictions right.", "Review tonight: smart."]);
  });

  it("joins names with no comma directly before and", () => {
    expect(joinNames([])).toBe("");
    expect(joinNames(["a"])).toBe("a");
    expect(joinNames(["a", "b"])).toBe("a and b");
    expect(joinNames(["a", "b", "c"])).toBe("a, b and c");
  });
});

// design.md, "Worked check: the brief lines": 8 Predictions, 6 right, smart wrong at answer 1
// and topScores wrong at answer 4, the planted bug exposed, topScores filed with its test.
const WORKED: BriefFacts = {
  predictions: [
    p(SMART, 0, false),
    p(PLURAL, 0, true),
    p(SUM, 0, true),
    p(TOP, 0, false),
    p(PLURAL, 1, true),
    p(SUM, 1, true),
    p(PLURAL, 2, true),
    p(SUM, 2, true),
  ],
  planted: { roomId: PLURAL, found: true },
  filed: [{ roomId: TOP, test: true }],
};

const EXAMPLES: BriefFacts[] = [
  WORKED,
  { predictions: [], planted: null, filed: [] },
  { predictions: [p(SUM, 2, true)], planted: null, filed: [] },
  { predictions: [p(SMART, 0, false)], planted: { roomId: PLURAL, found: false }, filed: [] },
  {
    predictions: [p(TOP, 1, false)],
    planted: { roomId: PLURAL, found: true },
    filed: [
      { roomId: TOP, test: true },
      { roomId: SMART, test: false },
    ],
  },
  {
    predictions: [p(SMART, 0, false), p(TOP, 0, false), p(PLURAL, 0, false), p(SUM, 0, false)],
    planted: null,
    filed: [],
  },
];

describe("buildBrief worked check and absent lines", () => {
  it("writes the design's worked check exactly", () => {
    const lines = buildBrief(WORKED, pack);
    expect(lines.map(lineText)).toEqual([
      "6 of 8 predictions right.",
      "1 planted bug found.",
      "1 bug filed from your answer (topScores, test added).",
      "Review tonight: smart and topScores.",
    ]);
    expect(lines[0].link).toEqual({ kind: "function", roomId: SMART, index: 0 });
    expect(lines[1].link).toEqual({ kind: "planted" });
    expect(lines[2].parts.filter((x) => x.link).map((x) => [x.text, x.link])).toEqual([
      ["topScores", { kind: "function", roomId: TOP, index: 0 }],
    ]);
    expect(lines[3].parts.filter((x) => x.link).map((x) => [x.text, x.link])).toEqual([
      ["smart", { kind: "function", roomId: SMART, index: 0 }],
      ["topScores", { kind: "function", roomId: TOP, index: 0 }],
    ]);
  });

  it("writes no planted line when planted is null", () => {
    const lines = buildBrief({ ...WORKED, planted: null }, pack);
    expect(lines.map((l) => l.id)).toEqual(["predictions", "filed", "review"]);
  });

  it("writes no filed line and no review line when there is no Filed_Bug and no wrong Prediction", () => {
    const facts: BriefFacts = {
      predictions: [p(SUM, 0, true), p(SMART, 1, true)],
      planted: { roomId: PLURAL, found: true },
      filed: [],
    };
    expect(texts(facts)).toEqual(["2 of 2 predictions right.", "1 planted bug found."]);
  });

  it("names the first 3 of 4 weak functions in order of their first wrong Prediction", () => {
    expect(texts(EXAMPLES[5])).toEqual([
      "0 of 4 predictions right.",
      "Review tonight: smart, topScores and plural.",
    ]);
  });

  it("holds no % and none of the words Ready, score and percent in any example line", () => {
    for (const facts of EXAMPLES) {
      for (const text of texts(facts)) {
        expect(text).not.toContain("%");
        expect(text).not.toMatch(/\b(ready|score|percent)\b/i);
      }
    }
  });
});

describe("buildBrief predictions line", () => {
  // Feature: mock-defense-and-brief, Property 8: The predictions line counts the Predictions
  // Validates: Requirements 13.2, 13.3, 19.5
  it("counts the right Predictions out of all of them", () => {
    fc.assert(
      fc.property(briefCaseArb, ({ pack, facts }) => {
        const first = buildBrief(facts, pack)[0];
        expect(first.id).toBe("predictions");
        const total = facts.predictions.length;
        const right = facts.predictions.filter((x) => x.right).length;
        if (total === 0) {
          expect(lineText(first)).toBe("No predictions yet.");
          return;
        }
        expect(right).toBeLessThanOrEqual(total);
        const word = total === 1 ? "prediction" : "predictions";
        expect(lineText(first)).toBe(`${right} of ${total} ${word} right.`);
      }),
      { numRuns: 200 },
    );
  });
});

// The functions with a wrong Prediction, most wrong first, ties by first wrong Prediction.
function weakestNames(facts: BriefFacts, pack: RoomPack): string[] {
  const order: string[] = [];
  const wrong: Record<string, number> = {};
  for (const x of facts.predictions) {
    if (x.right) continue;
    if (!(x.roomId in wrong)) {
      order.push(x.roomId);
      wrong[x.roomId] = 0;
    }
    wrong[x.roomId] += 1;
  }
  const ranked: string[] = [];
  for (let count = facts.predictions.length; count >= 1; count--) {
    for (const id of order) if (wrong[id] === count) ranked.push(id);
  }
  return ranked.slice(0, 3).map((id) => pack.rooms.find((r) => r.id === id)?.name ?? "");
}

describe("buildBrief review line", () => {
  // Feature: mock-defense-and-brief, Property 9: The review line names the weakest functions in order
  // Validates: Requirements 13.10, 13.11, 13.12
  it("names up to 3 weakest functions in order and joins them with no comma before and", () => {
    fc.assert(
      fc.property(briefCaseArb, ({ pack, facts }) => {
        const lines = buildBrief(facts, pack);
        const review = lines.filter((l) => l.id === "review");
        const anyWrong = facts.predictions.some((x) => !x.right);
        if (!anyWrong) {
          expect(review).toEqual([]);
          return;
        }
        expect(review).toHaveLength(1);
        expect(lines[lines.length - 1].id).toBe("review");
        const names = weakestNames(facts, pack);
        let joined = names[0];
        if (names.length === 2) joined = `${names[0]} and ${names[1]}`;
        if (names.length === 3) joined = `${names[0]}, ${names[1]} and ${names[2]}`;
        const text = lineText(review[0]);
        expect(text).toBe(`Review tonight: ${joined}.`);
        expect(text).not.toContain(", and");
        expect(review[0].parts.filter((x) => x.link).map((x) => x.text)).toEqual(names);
      }),
      { numRuns: 200 },
    );
  });
});

const LINE_ORDER: BriefLine["id"][] = ["predictions", "planted", "filed", "review"];

// The filed line's words, written out from the facts on their own.
function expectedFiled(facts: BriefFacts, pack: RoomPack): string {
  const entries = facts.filed.map((f) => {
    const name = pack.rooms.find((r) => r.id === f.roomId)?.name ?? "";
    return f.test ? `${name}, test added` : name;
  });
  if (entries.length === 1) return `1 bug filed from your answer (${entries[0]}).`;
  return `${entries.length} bugs filed from your answers (${entries.join("; ")}).`;
}

describe("buildBrief lines and words", () => {
  // Feature: mock-defense-and-brief, Property 10: The brief holds the right lines in the right order with plain words
  // Validates: Requirements 13.4, 13.5, 13.6, 13.7, 13.8, 13.9, 13.13, 13.14
  it("writes the right lines in order with no score words", () => {
    fc.assert(
      fc.property(briefCaseArb, ({ pack, facts }) => {
        const lines = buildBrief(facts, pack);
        const ids = lines.map((l) => l.id);
        expect(ids).toEqual(LINE_ORDER.filter((id) => ids.includes(id)));
        expect(ids[0]).toBe("predictions");

        const planted = lines.filter((l) => l.id === "planted");
        if (facts.planted === null) {
          expect(planted).toEqual([]);
        } else {
          expect(planted).toHaveLength(1);
          const want = facts.planted.found ? "1 planted bug found." : "0 planted bugs found.";
          expect(lineText(planted[0])).toBe(want);
        }

        const filed = lines.filter((l) => l.id === "filed");
        if (facts.filed.length === 0) {
          expect(filed).toEqual([]);
        } else {
          expect(filed).toHaveLength(1);
          const text = lineText(filed[0]);
          expect(text).toBe(expectedFiled(facts, pack));
          const added = text.split(", test added").length - 1;
          expect(added).toBe(facts.filed.filter((f) => f.test).length);
        }

        for (const line of lines) {
          const text = lineText(line);
          expect(text).not.toContain("%");
          expect(text).not.toMatch(/\b(ready|score|percent)\b/i);
        }
      }),
      { numRuns: 200 },
    );
  });
});

// Where a function's name should link: its first wrong Prediction, else its first input.
function expectedNameLink(roomId: string, facts: BriefFacts): LinkTarget {
  const wrong = facts.predictions.find((x) => x.roomId === roomId && !x.right);
  return { kind: "function", roomId, index: wrong ? wrong.index : 0 };
}

describe("buildBrief links", () => {
  // Feature: mock-defense-and-brief, Property 11: Every link points at the run that proves it
  // Validates: Requirements 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.11
  it("links every line or name to the run that proves it", () => {
    fc.assert(
      fc.property(briefCaseArb, ({ pack, facts }) => {
        const lines = buildBrief(facts, pack);
        const byName = new Map(pack.rooms.map((r) => [r.name, r.id]));

        const first = lines[0];
        expect(first.parts.every((x) => x.link === undefined)).toBe(true);
        if (facts.predictions.length === 0) {
          expect(first.link).toBeUndefined();
        } else {
          const target = facts.predictions.find((x) => !x.right) ?? facts.predictions[0];
          expect(first.link).toEqual({ kind: "function", roomId: target.roomId, index: target.index });
        }

        for (const line of lines.filter((l) => l.id === "planted")) {
          expect(line.link).toEqual({ kind: "planted" });
          expect(line.parts.every((x) => x.link === undefined)).toBe(true);
        }

        for (const line of lines.filter((l) => l.id === "filed" || l.id === "review")) {
          expect(line.link).toBeUndefined();
          const linked = line.parts.filter((x) => x.link !== undefined);
          expect(linked.length).toBeGreaterThan(0);
          for (const part of linked) {
            const roomId = byName.get(part.text);
            expect(roomId).toBeDefined();
            expect(part.link).toEqual(expectedNameLink(roomId ?? "", facts));
          }
          if (line.id === "filed") {
            const names = facts.filed.map((f) => pack.rooms.find((r) => r.id === f.roomId)?.name);
            expect(linked.map((x) => x.text)).toEqual(names);
          }
        }
      }),
      { numRuns: 200 },
    );
  });
});
