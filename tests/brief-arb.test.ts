import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { usableDefenseBug } from "../src/player/pack.ts";
import { BRIEF_NAMES, READ_NAME, briefCaseArb } from "./brief-arb.ts";

describe("briefCaseArb", () => {
  it("draws facts that name only the pack's own run Rooms and inputs", () => {
    fc.assert(
      fc.property(briefCaseArb, ({ pack, facts }) => {
        const runs = new Map(pack.rooms.filter((r) => r.tier === "run").map((r) => [r.id, r]));
        expect(runs.size).toBeGreaterThan(0);
        for (const room of pack.rooms) {
          expect(room.id).toBe(room.file + "#" + room.name);
          expect([...BRIEF_NAMES, READ_NAME]).toContain(room.name);
        }
        for (const p of facts.predictions) {
          const room = runs.get(p.roomId);
          expect(room).toBeDefined();
          expect(Number.isInteger(p.index) && p.index >= 0 && p.index < room!.inputs.length).toBe(true);
        }
        const filedIds = facts.filed.map((f) => f.roomId);
        expect(new Set(filedIds).size).toBe(filedIds.length);
        for (const id of filedIds) expect(runs.has(id)).toBe(true);
        // planted is set exactly when the pack has a DefenseBug, and that bug is usable.
        const usable = usableDefenseBug(pack);
        expect(pack.defenseBugs!.length).toBeLessThanOrEqual(1);
        expect(usable?.bug ?? null).toEqual(pack.defenseBugs![0] ?? null);
        expect(facts.planted?.roomId ?? null).toBe(usable?.bug.roomId ?? null);
      }),
      { numRuns: 200 },
    );
  });

  it("makes the cases the brief properties need", () => {
    const cases = fc.sample(briefCaseArb, { numRuns: 300, seed: 1 });
    const wrongs = cases.map((c) => c.facts.predictions.filter((p) => !p.right));
    expect(cases.some((c) => c.facts.predictions.length === 0)).toBe(true);
    expect(cases.some((c) => c.facts.predictions.length === 1)).toBe(true);
    expect(cases.some((c, i) => c.facts.predictions.length > 0 && wrongs[i].length === 0)).toBe(true);
    // More than 3 functions with a wrong Prediction, so the review limit is reached.
    expect(wrongs.some((w) => new Set(w.map((p) => p.roomId)).size > 3)).toBe(true);
    expect(cases.some((c) => c.facts.planted === null)).toBe(true);
    expect(cases.some((c) => c.facts.planted?.found === true)).toBe(true);
    expect(cases.some((c) => c.facts.planted?.found === false)).toBe(true);
    expect(cases.some((c) => c.facts.filed.length === 0)).toBe(true);
    expect(cases.some((c) => c.facts.filed.length === 1)).toBe(true);
    expect(cases.some((c) => c.facts.filed.length >= 2)).toBe(true);
    expect(cases.some((c) => c.pack.rooms.some((r) => r.tier === "read"))).toBe(true);
  });
});
