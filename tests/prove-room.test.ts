import type { QuickJSWASMModule } from "quickjs-emscripten-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Room, RoomPack } from "../src/engine/types.ts";
import { draftPack } from "../tools/analyze.ts";
import type { GhostDraft, RoomDraft } from "../tools/inputs.ts";
import { argsEqual, drawArgs, drawWitnesses, planInputs, proveRoom, runInputs } from "../tools/inputs.ts";
import { loadQuickJS } from "../tools/node-sandbox.ts";
import { copyGhostsFixture } from "./fixture-copy.ts";
import type { GhostsFixtureCopy } from "./fixture-copy.ts";

let quickjs: QuickJSWASMModule;
let copy: GhostsFixtureCopy | undefined;
let pack: RoomPack;

// The rooms before proving, so each still holds every ghost that built.
beforeAll(async () => {
  quickjs = await loadQuickJS();
  copy = await copyGhostsFixture();
  pack = (await draftPack(copy.root)).pack;
}, 60_000);

afterAll(async () => {
  await copy?.cleanup();
});

function fixtureRoom(id: string): Room {
  const found = pack.rooms.find((r) => r.id === id);
  if (!found) throw new Error(`${id} is not in the pack`);
  return found;
}

// Hand made bundles. They run only inside QuickJS.
function fn(body: string): string {
  return `globalThis.__room = function (a) { ${body} };`;
}

function ghost(body: string): GhostDraft {
  return { rule: "or-precedence", line: 2, before: "", after: "", bundle: fn(body) };
}

function draft(body: string, type: string, ghosts: GhostDraft[]): RoomDraft {
  return {
    id: "src/demo.ts#demo",
    file: "src/demo.ts",
    name: "demo",
    line: 1,
    code: "",
    tier: "run",
    usedBy: 0,
    params: [{ name: "a", type }],
    returns: "unknown",
    bundle: fn(body),
    inputs: [],
    ghosts,
  };
}

describe("argsEqual", () => {
  it("treats the same list written with other spacing as one input", () => {
    expect(argsEqual(quickjs, "[[1, 2]]", "[[1,2]]")).toBe(true);
  });

  it("follows grade, which calls 0 and -0 equal", () => {
    expect(argsEqual(quickjs, "[0]", "[-0]")).toBe(true);
  });

  it("tells different values and a hole from undefined apart", () => {
    expect(argsEqual(quickjs, "[1]", "[2]")).toBe(false);
    expect(argsEqual(quickjs, "[[1, , 3]]", "[[1, undefined, 3]]")).toBe(false);
  });
});

describe("proveRoom's run step", () => {
  it("drops inputs where the real function does not return and counts Witnesses", () => {
    const real = "if (a === 9) throw new Error('too big'); if (a === 10) for (;;) {} return a * 2;";
    const room = draft(real, "number", [ghost("if (a === 1) throw new Error('no'); return a * 3;")]);

    const table = runInputs(quickjs, room, planInputs(room, []));
    const byArgs = new Map(table.rows.map((row) => [row.args, row]));
    expect(byArgs.get("[9]")?.real).toMatchObject({ ok: false, kind: "error" });
    expect(byArgs.get("[10]")?.real).toMatchObject({ ok: false, kind: "timeout" });
    expect(table.rows.map((row) => row.witness[0])).toStrictEqual([
      false, // 0: both return 0
      false, // 1: the ghost throws
      true,
      true,
      false, // 9: the real function throws
      false, // 10: the real function runs too long
      true,
    ]);

    // Witnesses first, then [0] where the ghost agrees. [1], where the ghost throws, is left out.
    const result = proveRoom(quickjs, room, []);
    expect(result).toMatchObject({ tier: "run", proven: 1, dropped: 0, runs: 14 });
    expect(result.inputs).toStrictEqual(["[-1]", "[2]", "[0.5]", "[0]"]);
    expect(result.outputs).toStrictEqual(["-2", "4", "1", "0"]);
    expect(result.ghosts[0].outputs).toStrictEqual(["-3", "6", "1.5", "0"]);
    expect(result.runSeconds).toBeGreaterThan(0);

    // A prepared [1] is kept once, in its prepared place, and stores null for the ghost.
    const withPrepared = proveRoom(quickjs, room, ["[1]"]);
    expect(withPrepared.inputs).toStrictEqual(["[1]", "[-1]", "[2]", "[0.5]", "[0]"]);
    expect(withPrepared.ghosts[0].outputs).toStrictEqual([null, "-3", "6", "1.5", "0"]);
  });


  it("sets a function that fails on every input to read with the first failure's message", () => {
    const room = draft("throw new Error('needs ' + a.length);", "number[]", [ghost("return a;")]);
    const result = proveRoom(quickjs, room, ["[[1, 2, 3, 4, 5]]"]);
    expect(result).toMatchObject({
      tier: "read",
      why: "Error: needs 5",
      inputs: [],
      outputs: [],
      ghosts: [],
      proven: 0,
      dropped: 1,
      runs: 18, // 1 prepared and 8 generated inputs, each run by the code and the ghost
    });
  });

  it("keeps only the prepared inputs for a function outside the parameter rule", () => {
    const room = draft("return a + 1;", "string | number", []);
    expect(planInputs(room, ["[1]"])).toStrictEqual([{ args: "[1]", prepared: true }]);
    expect(proveRoom(quickjs, room, ["[1]"]).outputs).toStrictEqual(["2"]);
  });
});

describe("proveRoom's seeded draw", () => {
  // The ghost differs from the code only above 50, past every number candidate.
  const room = draft("return a;", "number", [ghost("return a > 50 ? a + 1 : a;")]);

  it("adds the two shortest new Witnesses from the draw, the same on every run", () => {
    const drawn = drawArgs(room.params) ?? [];
    expect(drawn).toHaveLength(200);
    const expected = [...new Set([...drawn].sort((a, b) => a.length - b.length))]
      .filter((args) => (JSON.parse(args) as number[])[0] > 50)
      .slice(0, 2);
    expect(expected).toHaveLength(2);

    const first = runInputs(quickjs, room, planInputs(room, []));
    expect(first.rows.some((row) => row.witness[0])).toBe(false);
    const added = (table: ReturnType<typeof drawWitnesses>) => table.rows.slice(first.rows.length);
    const once = added(drawWitnesses(quickjs, room, first));
    const twice = added(drawWitnesses(quickjs, room, first));
    expect(once.map((row) => row.args)).toStrictEqual(expected);
    expect(twice.map((row) => row.args)).toStrictEqual(expected);
    expect(once.every((row) => !row.prepared && row.witness[0])).toBe(true);

    const result = proveRoom(quickjs, room, []);
    expect(result).toMatchObject({ tier: "run", proven: 1, dropped: 0 });
    expect(result.inputs).toContain(expected[0]);
    expect(result.runs).toBeGreaterThan(first.runs);
  });

  it("drops a ghost that agrees with the code on every input, lastDigits", () => {
    const lastDigits = fixtureRoom("src/digits.ts#lastDigits");
    expect(lastDigits.ghosts.map((g) => g.rule)).toStrictEqual(["sort-numeric"]);
    const distinct = new Set(drawArgs(lastDigits.params)).size;

    const result = proveRoom(quickjs, lastDigits, []);
    expect(result).toMatchObject({ tier: "run", ghosts: [], proven: 0, dropped: 1 });
    // 8 array candidates and each distinct drawn list, run by the code and the ghost.
    expect(result.runs).toBe(16 + 2 * distinct);
  });

  it("skips the draw for a function outside the parameter rule", () => {
    const orderTotal = fixtureRoom("src/booking.ts#orderTotal");
    expect(drawArgs(orderTotal.params)).toBeNull();
    const prepared = ["[20, 5, 0, 8]", "[0, 0, 0, 8]", "[12, 0, 3, 8]", "[10, 0, 0, 5]"];
    const result = proveRoom(quickjs, orderTotal, prepared);
    // The code and its two ghosts on four inputs. The or-keeps-zero ghost has one Witness and is dropped.
    expect(result).toMatchObject({ tier: "run", proven: 1, dropped: 1, runs: 12 });
  });

  it("gives a function set to read no draw", () => {
    const leagueTable = fixtureRoom("src/race.ts#leagueTable");
    const result = proveRoom(quickjs, leagueTable, []);
    expect(result).toMatchObject({ tier: "read", dropped: 1, runs: 16 });
  });
});
