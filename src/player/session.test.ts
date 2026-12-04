import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Prediction } from "../engine/brief.ts";
import type { UsableBug } from "./pack.ts";
import type { SessionRecord } from "./session.ts";
import { EMPTY_SESSION, addFiled, addPrediction, briefFacts, setExposed } from "./session.ts";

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
