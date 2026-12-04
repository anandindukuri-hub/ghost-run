import fc from "fast-check";
import { describe, expect, it } from "vitest";
import buggyText from "../../public/examples/buggy-1978.json?raw";
import crosscheckText from "../../public/examples/crosscheck.json?raw";
import { buildBrief, lineText } from "../engine/brief.ts";
import type { Prediction } from "../engine/brief.ts";
import type { RoomPack } from "../engine/types.ts";
import { usableDefenseBug } from "./pack.ts";
import type { UsableBug } from "./pack.ts";
import type { SessionRecord, Sessions } from "./session.ts";
import {
  EMPTY_SESSION,
  addFiled,
  addPrediction,
  briefFacts,
  sessionOf,
  setExposed,
  updateSession,
} from "./session.ts";

const usable: UsableBug = {
  bug: { roomId: "src/a.ts#f", rule: "compare-flip", line: 2, code: "", bundle: "x" },
  room: {
    id: "src/a.ts#f",
    file: "src/a.ts",
    name: "f",
    line: 1,
    code: "",
    tier: "run",
    usedBy: 0,
    params: [],
    returns: "unknown",
    bundle: "x",
    inputs: [],
    ghosts: [],
  },
};

describe("session examples", () => {
  it("adds predictions in order and changes no record", () => {
    const one = addPrediction(EMPTY_SESSION, { roomId: "a", index: 0, right: false });
    const two = addPrediction(one, { roomId: "b", index: 1, right: true });
    expect(EMPTY_SESSION.predictions).toEqual([]);
    expect(one.predictions).toHaveLength(1);
    expect(two.predictions.map((p) => p.roomId)).toEqual(["a", "b"]);
  });

  it("keeps one filed entry per function and replaces its note in place", () => {
    let s = addFiled(EMPTY_SESSION, "a", false);
    s = addFiled(s, "b", true);
    const before = s;
    s = addFiled(s, "a", true);
    expect(s.filed).toEqual([
      { roomId: "a", test: true },
      { roomId: "b", test: true },
    ]);
    expect(before.filed[0]).toEqual({ roomId: "a", test: false });
  });

  it("sets planted from the usable bug and the exposed text", () => {
    expect(briefFacts(EMPTY_SESSION, null).planted).toBeNull();
    expect(briefFacts(EMPTY_SESSION, usable).planted).toEqual({ roomId: "src/a.ts#f", found: false });
    const s = setExposed(EMPTY_SESSION, "[1, 2]");
    expect(EMPTY_SESSION.exposed).toBeNull();
    expect(briefFacts(s, usable).planted).toEqual({ roomId: "src/a.ts#f", found: true });
  });
});

// Regression: the website opens both example packs in one page load. An answer in the
// 1978 room counted in the CrossCheck brief and its link pointed at a function not there.
describe("one session per pack", () => {
  const crosscheck = JSON.parse(crosscheckText) as RoomPack;
  const buggy = JSON.parse(buggyText) as RoomPack;

  it("keeps each pack's answers apart and changes no earlier map", () => {
    const empty: Sessions = new Map();
    const one = updateSession(empty, "buggy-1978", (s) =>
      addPrediction(s, { roomId: "subtract.js#subtract", index: 0, right: false }),
    );
    const two = updateSession(one, "crosscheck", (s) => setExposed(s, "750"));
    expect(empty.size).toBe(0);
    expect(sessionOf(one, "crosscheck")).toBe(EMPTY_SESSION);
    expect(sessionOf(two, "buggy-1978").predictions).toHaveLength(1);
    expect(sessionOf(two, "crosscheck")).toEqual({ predictions: [], exposed: "750", filed: [] });
  });

  it("builds the CrossCheck brief from CrossCheck answers only, so its link opens a CrossCheck function", () => {
    let s: Sessions = new Map();
    s = updateSession(s, "buggy-1978", (r) =>
      addPrediction(r, { roomId: "subtract.js#subtract", index: 0, right: false }),
    );
    s = updateSession(s, "crosscheck", (r) =>
      addPrediction(r, { roomId: "src/lib/leaderboard.ts#topScores", index: 1, right: false }),
    );
    const lines = buildBrief(
      briefFacts(sessionOf(s, "crosscheck"), usableDefenseBug(crosscheck)),
      crosscheck,
    );
    const first = lines[0];
    expect(lineText(first)).toBe("0 of 1 prediction right.");
    expect(first.link).toEqual({ kind: "function", roomId: "src/lib/leaderboard.ts#topScores", index: 1 });
    const ids = new Set(crosscheck.rooms.map((r) => r.id));
    for (const line of lines) {
      for (const target of [line.link, ...line.parts.map((p) => p.link)]) {
        if (target?.kind === "function") expect(ids.has(target.roomId)).toBe(true);
      }
    }
    const brief1978 = buildBrief(briefFacts(sessionOf(s, "buggy-1978"), usableDefenseBug(buggy)), buggy);
    expect(lineText(brief1978[0])).toBe("0 of 1 prediction right.");
  });
});

const ROOM_IDS = ["src/a.ts#f", "src/a.ts#g", "src/b.ts#h", "lib/c.ts#k"];

type Call =
  | { kind: "prediction"; p: Prediction }
  | { kind: "filed"; roomId: string; test: boolean };

const roomId = fc.constantFrom(...ROOM_IDS);
const call: fc.Arbitrary<Call> = fc.oneof(
  fc.record({
    kind: fc.constant("prediction" as const),
    p: fc.record({ roomId, index: fc.nat({ max: 9 }), right: fc.boolean() }),
  }),
  fc.record({ kind: fc.constant("filed" as const), roomId, test: fc.boolean() }),
);

describe("session properties", () => {
  // Feature: mock-defense-and-brief, Property 12: The Session_Record keeps every Prediction and one Filed_Bug per function
  // **Validates: Requirements 11.1, 11.4**
  it("keeps every Prediction in order and one Filed_Bug per function with its latest note", () => {
    const empty = structuredClone(EMPTY_SESSION);
    fc.assert(
      fc.property(fc.array(call, { maxLength: 30 }), (calls) => {
        let s: SessionRecord = EMPTY_SESSION;
        for (const c of calls) {
          const passed = s;
          const snapshot = structuredClone(passed);
          s = c.kind === "prediction" ? addPrediction(passed, c.p) : addFiled(passed, c.roomId, c.test);
          expect(passed).toEqual(snapshot);
        }

        const predictions = calls.flatMap((c) => (c.kind === "prediction" ? [c.p] : []));
        const order: string[] = [];
        const latest = new Map<string, boolean>();
        for (const c of calls) {
          if (c.kind !== "filed") continue;
          if (!latest.has(c.roomId)) order.push(c.roomId);
          latest.set(c.roomId, c.test);
        }

        expect(s.predictions).toEqual(predictions);
        expect(s.filed).toEqual(order.map((id) => ({ roomId: id, test: latest.get(id) })));
        expect(s.exposed).toBeNull();
      }),
      { numRuns: 200 },
    );
    expect(EMPTY_SESSION).toEqual(empty);
  });
});
