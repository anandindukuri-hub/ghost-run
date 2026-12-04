import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { buildBrief, lineText } from "../src/engine/brief.ts";
import type { BriefFacts } from "../src/engine/brief.ts";
import type { Room, RoomPack } from "../src/engine/types.ts";
import { BRIEF_FILE, briefFileText, validFacts } from "../tools/brief-file.ts";
import { briefCaseArb } from "./brief-arb.ts";

const TOP = "src/lib/leaderboard.ts#topScores";
const SMART = "src/text.ts#smart";
const CHART = "src/chart.ts#drawChart";

function room(id: string, name: string, tier: "run" | "read", inputs: string[]): Room {
  const file = id.split("#")[0];
  return { id, file, name, line: 1, code: "", tier, usedBy: 0, params: [], returns: "unknown", inputs, ghosts: [] };
}

const pack: RoomPack = {
  repo: "crosscheck-demo",
  generatedAt: "2025-01-01T00:00:00.000Z",
  rooms: [
    room(TOP, "topScores", "run", ["[[10, 9, 2]]", "[[100, 25, 3]]"]),
    room(SMART, "smart", "run", ['["wait..."]']),
    room(CHART, "drawChart", "read", []),
  ],
  defenseBugs: [{ roomId: TOP, rule: "compare-flip", line: 2, code: "", bundle: "" }],
};

const body = {
  predictions: [
    { roomId: TOP, index: 1, right: false },
    { roomId: SMART, index: 0, right: true },
  ],
  planted: { roomId: TOP, found: true },
  filed: [{ roomId: TOP, test: true }],
};

describe("validFacts examples", () => {
  it("keeps a valid body and drops fields it does not know", () => {
    const extra = {
      ...body,
      note: "x",
      predictions: body.predictions.map((p) => ({ ...p, extra: 1 })),
      planted: { ...body.planted, extra: 1 },
      filed: [{ roomId: TOP, test: true, extra: 1 }],
    };
    expect(validFacts(pack, extra)).toEqual(body);
  });

  it("accepts planted null and empty lists", () => {
    expect(validFacts(pack, { predictions: [], planted: null, filed: [] })).toEqual({
      predictions: [],
      planted: null,
      filed: [],
    });
  });

  it("refuses each broken field", () => {
    const bad: unknown[] = [
      null,
      [],
      { ...body, predictions: "x" },
      { ...body, filed: {} },
      { predictions: [], filed: [] },
      { ...body, predictions: [{ roomId: CHART, index: 0, right: true }] },
      { ...body, predictions: [{ roomId: "nope#x", index: 0, right: true }] },
      { ...body, predictions: [{ roomId: TOP, index: 2, right: true }] },
      { ...body, predictions: [{ roomId: TOP, index: 0.5, right: true }] },
      { ...body, predictions: [{ roomId: TOP, index: -1, right: true }] },
      { ...body, predictions: [{ roomId: TOP, index: 0, right: "yes" }] },
      { ...body, planted: { roomId: SMART, found: true } },
      { ...body, planted: { roomId: TOP, found: 1 } },
      { ...body, planted: [] },
      { ...body, filed: [{ roomId: "nope#x", test: true }] },
      { ...body, filed: [{ roomId: TOP, test: "true" }] },
    ];
    for (const b of bad) expect(validFacts(pack, b)).toBeNull();
  });

  it("refuses planted when the pack has no defense bugs", () => {
    const plain: RoomPack = { ...pack, defenseBugs: undefined };
    expect(validFacts(plain, body)).toBeNull();
  });

  it("keeps the last note for a function in the place of the first", () => {
    const twice = {
      ...body,
      filed: [
        { roomId: TOP, test: false },
        { roomId: SMART, test: true },
        { roomId: TOP, test: true },
      ],
    };
    expect(validFacts(pack, twice)?.filed).toEqual([
      { roomId: TOP, test: true },
      { roomId: SMART, test: true },
    ]);
  });
});

describe("briefFileText examples", () => {
  it("writes repo, facts and lines with one line feed at the end", () => {
    const facts = validFacts(pack, body);
    expect(facts).not.toBeNull();
    if (facts === null) return;
    const text = briefFileText("crosscheck-demo", facts, pack);
    expect(text.endsWith("}\n")).toBe(true);
    expect(text).not.toContain("\r");
    expect(JSON.parse(text)).toEqual({
      repo: "crosscheck-demo",
      facts: body,
      lines: [
        "1 of 2 predictions right.",
        "1 planted bug found.",
        "1 bug filed from your answer (topScores, test added).",
        "Review tonight: topScores.",
      ],
    });
  });

  it("names the brief file inside .ghost-run", () => {
    expect(BRIEF_FILE).toBe(".ghost-run/brief.json");
  });
});

// One mutation from Requirement 18.5. at, pick and offset choose where and what, bad is a non boolean.
const KINDS = ["unknown-room", "read-room", "index", "right", "found", "test", "planted-room", "filed-room"] as const;
type Mutation = {
  kind: (typeof KINDS)[number];
  replace: boolean;
  at: number;
  pick: number;
  offset: number;
  bad: unknown;
};

const mutationArb: fc.Arbitrary<Mutation> = fc.record({
  kind: fc.constantFrom(...KINDS),
  replace: fc.boolean(),
  at: fc.nat(20),
  pick: fc.nat(20),
  offset: fc.nat(5),
  bad: fc.oneof(fc.constant(null), fc.integer(), fc.string(), fc.constant("true"), fc.constant([]), fc.constant({})),
});

function insertAt<T>(list: T[], at: number, item: T): T[] {
  const i = at % (list.length + 1);
  return [...list.slice(0, i), item, ...list.slice(i)];
}

function unknownId(pack: RoomPack, pick: number): string {
  const run = pack.rooms.filter((r) => r.tier === "run")[0];
  const ids = ["src/nope.ts#nope", `${run.file}#${run.name}X`, run.name];
  return ids[pick % ids.length];
}

// A Prediction changed by change: an existing one in its place or a fresh valid one inserted.
function withPrediction(pack: RoomPack, facts: BriefFacts, m: Mutation, change: (p: Record<string, unknown>) => Record<string, unknown>): unknown {
  const list: unknown[] = facts.predictions.map((p) => ({ ...p }));
  if (m.replace && list.length > 0) {
    const i = m.at % list.length;
    list[i] = change(facts.predictions[i]);
    return { ...facts, predictions: list };
  }
  const runs = pack.rooms.filter((r) => r.tier === "run");
  const fresh = { roomId: runs[m.pick % runs.length].id, index: 0, right: true };
  return { ...facts, predictions: insertAt(list, m.at, change(fresh)) };
}

function badIndex(pack: RoomPack, roomId: unknown, m: Mutation): unknown {
  const length = pack.rooms.find((r) => r.id === roomId)?.inputs.length ?? 0;
  const choices = [length + m.offset, -1 - m.offset, (m.offset % Math.max(length, 1)) + 0.5, String(m.offset % Math.max(length, 1))];
  return choices[m.pick % choices.length];
}

function mutate(pack: RoomPack, facts: BriefFacts, m: Mutation): unknown {
  const bugIds = (pack.defenseBugs ?? []).map((b) => b.roomId);
  switch (m.kind) {
    case "unknown-room":
      return withPrediction(pack, facts, m, (p) => ({ ...p, roomId: unknownId(pack, m.pick) }));
    case "read-room": {
      const read = pack.rooms.find((r) => r.tier === "read");
      if (read === undefined) return mutate(pack, facts, { ...m, kind: "unknown-room" });
      return withPrediction(pack, facts, m, (p) => ({ ...p, roomId: read.id, index: 0 }));
    }
    case "index":
      return withPrediction(pack, facts, m, (p) => ({ ...p, index: badIndex(pack, p.roomId, m) }));
    case "right":
      return withPrediction(pack, facts, m, (p) => ({ ...p, right: m.bad }));
    case "found": {
      if (bugIds.length === 0) return mutate(pack, facts, { ...m, kind: "test" });
      const roomId = facts.planted?.roomId ?? bugIds[0];
      return { ...facts, planted: { roomId, found: m.bad } };
    }
    case "test": {
      const roomId = pack.rooms[m.pick % pack.rooms.length].id;
      return { ...facts, filed: insertAt<unknown>([...facts.filed], m.at, { roomId, test: m.bad }) };
    }
    case "planted-room": {
      const ids = [...pack.rooms.map((r) => r.id).filter((id) => !bugIds.includes(id)), unknownId(pack, m.pick)];
      return { ...facts, planted: { roomId: ids[m.pick % ids.length], found: m.replace } };
    }
    case "filed-room":
      return {
        ...facts,
        filed: insertAt<unknown>([...facts.filed], m.at, { roomId: unknownId(pack, m.pick), test: m.replace }),
      };
  }
}

describe("validFacts properties", () => {
  // Feature: mock-defense-and-brief, Property 14: The server accepts exactly the valid facts
  it("accepts a body built from the pack and refuses it after one mutation", () => {
    fc.assert(
      fc.property(briefCaseArb, mutationArb, ({ pack, facts }, m) => {
        expect(validFacts(pack, facts)).toEqual(facts);
        expect(validFacts(pack, mutate(pack, facts, m))).toBeNull();
      }),
      { numRuns: 300 },
    );
  });
});

describe("briefFileText properties", () => {
  // Feature: mock-defense-and-brief, Property 15: The Brief_File round trips its facts and lines
  // Validates: Requirements 18.3, 18.8
  it("parses back to repo, facts and the brief's lines with one line feed at the end", () => {
    const repoArb = fc.stringMatching(/^[a-z0-9-]{1,20}$/);
    fc.assert(
      fc.property(repoArb, briefCaseArb, (repo, { pack, facts }) => {
        const text = briefFileText(repo, facts, pack);
        expect(JSON.parse(text)).toEqual({ repo, facts, lines: buildBrief(facts, pack).map(lineText) });
        expect(text).not.toContain("\r");
        expect(text.endsWith("\n")).toBe(true);
        expect(text.endsWith("\n\n")).toBe(false);
      }),
      { numRuns: 200 },
    );
  });
});
