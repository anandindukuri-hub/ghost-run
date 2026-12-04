// The hand written 1978 pack (Requirements 32 to 35), read as data. No bundle runs here.
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { encode } from "../src/engine/encode.ts";
import { ROOM_1978_CARD } from "../src/engine/rules.ts";
import type { RoomPack } from "../src/engine/types.ts";
import { applySplice } from "../tools/ghosts.ts";

const PACK = fileURLToPath(new URL("../public/examples/buggy-1978.json", import.meta.url));
const BORROW_LINE = 8;

// The keys of RoomPack, Room and Ghost in structure.md.
const PACK_KEYS = ["repo", "commit", "generatedAt", "rooms", "defenseBugs"];
const ROOM_KEYS = [
  "id", "file", "name", "line", "code", "tier", "why", "usedBy", "changedByKiro", "params",
  "returns", "bundle", "inputs", "outputs", "ghosts", "planted", "startHere", "codeAnswerOnly",
];
const GHOST_KEYS = ["rule", "line", "before", "after", "bundle", "outputs"];

const nums = (list: number[]): string[] => list.map((n) => encode(n));

let text = "";
let pack: RoomPack;

beforeAll(async () => {
  text = await fs.readFile(PACK, "utf8");
  pack = JSON.parse(text) as RoomPack;
});

const room = () => pack.rooms[0];

// The lines that differ between two texts with the same line count, in file numbering.
function changedLines(a: string, b: string, first: number): number[] {
  const x = a.split("\n");
  const y = b.split("\n");
  expect(y.length).toBe(x.length);
  return x.flatMap((line, i) => (line === y[i] ? [] : [first + i]));
}

describe("the 1978 pack", () => {
  it("has the fixed pack fields and one room", () => {
    expect(pack.repo).toBe("buggy-1978");
    expect(pack.generatedAt).toBe("2026-12-04T00:00:00.000Z");
    expect(pack.rooms).toHaveLength(1);
  });

  it("has the fixed room fields", () => {
    const r = room();
    expect(r.id).toBe("subtract.js#subtract");
    expect(r.file).toBe("subtract.js");
    expect(r.name).toBe("subtract");
    expect(r.line).toBe(1);
    expect(r.tier).toBe("run");
    expect(r.usedBy).toBe(0);
    expect(r.params).toEqual([
      { name: "a", type: "number" },
      { name: "b", type: "number" },
    ]);
    expect(r.returns).toBe("number");
    expect(r.codeAnswerOnly).toBe(true);
    expect(r.startHere).toBe(true);
    expect(typeof r.bundle).toBe("string");
  });

  it("writes subtract in at most 12 lines of at most 44 characters", () => {
    const lines = room().code.split("\n");
    expect(lines.length).toBeLessThanOrEqual(12);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(44);
  });

  it("puts the whole borrow on line 8", () => {
    const lines = room().code.split("\n");
    const borrow = lines[BORROW_LINE - room().line];
    expect(borrow).toContain("+= 10");
    expect(borrow).toContain("-= 1");
    const others = lines.filter((_, i) => i !== BORROW_LINE - room().line);
    for (const line of others) {
      expect(line).not.toContain("+= 10");
      expect(line).not.toContain("-= 1");
    }
  });

  it("holds the two ghosts in order, each on the borrow line", () => {
    const ghosts = room().ghosts;
    expect(ghosts.map((g) => g.rule)).toEqual(["buggy-1978", "buggy-no-decrement"]);
    for (const g of ghosts) expect(g.line).toBe(BORROW_LINE);
  });

  it("changes only the borrow line in each ghost", () => {
    const r = room();
    const borrow = r.code.split("\n")[BORROW_LINE - r.line];
    for (const g of r.ghosts) {
      expect(g.before).toBe(borrow);
      expect(g.after).not.toBe(g.before);
      expect(g.before).not.toContain("\n");
      expect(g.after).not.toContain("\n");
      const ghostCode = applySplice(r.code, r.line, g);
      expect(changedLines(r.code, ghostCode, r.line)).toEqual([BORROW_LINE]);
      expect(ghostCode.split("\n")[BORROW_LINE - r.line]).toBe(g.after);
    }
  });

  it("holds the four inputs and the stored results in order", () => {
    const r = room();
    expect(r.inputs).toEqual(["[143, 28]", "[52, 17]", "[400, 1]", "[81, 9]"]);
    expect(r.outputs).toEqual(nums([115, 35, 399, 72]));
    expect(r.ghosts[0].outputs).toEqual(nums([125, 45, 401, 88]));
    expect(r.ghosts[1].outputs).toEqual(nums([125, 45, 409, 82]));
  });

  it("holds no room card and no field outside the RoomPack, Room and Ghost types", () => {
    expect(text).not.toContain(ROOM_1978_CARD);
    expect(text).not.toContain("BUGGY");
    for (const key of Object.keys(pack)) expect(PACK_KEYS).toContain(key);
    for (const r of pack.rooms) {
      for (const key of Object.keys(r)) expect(ROOM_KEYS).toContain(key);
      for (const g of r.ghosts) {
        for (const key of Object.keys(g)) expect(GHOST_KEYS).toContain(key);
      }
    }
  });
});

// Requirements 4.1, 4.2 and 19.8: the hand written packs hold no planted bug.
describe("the hand written packs", () => {
  for (const name of ["buggy-1978", "smart"]) {
    it(`${name}.json holds no DefenseBug`, async () => {
      const file = fileURLToPath(new URL(`../public/examples/${name}.json`, import.meta.url));
      const read = JSON.parse(await fs.readFile(file, "utf8")) as RoomPack;
      const bugs = read.defenseBugs;
      expect(bugs === undefined || (Array.isArray(bugs) && bugs.length === 0)).toBe(true);
    });
  }
});
