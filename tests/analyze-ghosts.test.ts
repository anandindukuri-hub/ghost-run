import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decode } from "../src/engine/encode.ts";
import { grade } from "../src/engine/grade.ts";
import type { RunResult } from "../src/engine/sandbox.ts";
import type { Room, RoomPack } from "../src/engine/types.ts";
import { analyze } from "../tools/analyze.ts";
import type { AnalyzeResult } from "../tools/analyze.ts";
import { GENERATED_BUDGET_MS } from "../tools/inputs.ts";
import { runBundle } from "../tools/node-sandbox.ts";
import { readPreparedInputs } from "../tools/pack.ts";
import { copyGhostsFixture } from "./fixture-copy.ts";
import type { GhostsFixtureCopy } from "./fixture-copy.ts";

const TOP_SCORES = "src/leaderboard.ts#topScores";
const SEAT_COUNT = "src/booking.ts#seatCount";
const RACE_TIME = "src/race.ts#raceTime";
const LEAGUE_TABLE = "src/race.ts#leagueTable";
const LAST_DIGITS = "src/digits.ts#lastDigits";

// Every ghost the rules find in the fixture, one per rule that applies, before any drop.
// For each: an input, the real function's result and the ghost's result.
// Where the two differ, a passing run shows the ghost bundle holds the changed function.
// lastDigits' ghost agrees with the code on every input, as its fixture comment says.
// orderTotal's or-keeps-zero ghost differs on only one of its four prepared inputs.
// Those three ghosts are dropped, so the pack does not hold them.
const RUNS: Record<string, [string, unknown, unknown]> = {
  "src/leaderboard.ts#topScores sort-numeric": ["[[10, 9, 2]]", [9, 2, 10], [10, 9, 2]],
  "src/booking.ts#seatCount or-precedence": ["[2, 1, 0]", 3, 4],
  "src/booking.ts#seatCount or-keeps-zero": ["[0, 0, 0]", 1, 0],
  "src/booking.ts#tableSize or-precedence": ["[1, 1, 0]", 2, 3],
  "src/booking.ts#tableSize or-keeps-zero": ["[0, 0, 0]", 1, 0],
  "src/booking.ts#orderTotal or-precedence": ["[20, 5, 0, 8]", 25, 33],
  "src/booking.ts#orderTotal or-keeps-zero": ["[0, 0, 0, 8]", 8, 0],
  "src/race.ts#raceTime sort-numeric": ["[[10, 9, 2], 1, 0]", 11, 3],
  "src/race.ts#raceTime or-precedence": ["[[], 1, 2]", 0, NaN],
  "src/race.ts#raceTime or-keeps-zero": ["[[], 1, 2]", 0, NaN],
  "src/race.ts#leagueTable sort-numeric": ["[[10, 9, 2, 1]]", [9, 2, 10, 1], [10, 9, 2, 1]],
  "src/digits.ts#lastDigits sort-numeric": ["[[13, 1, 2]]", [1, 2, 3], [1, 2, 3]],
};

type Snapshot = Record<string, string>;

// Every file in the copy, repo relative and sorted, with its contents.
async function snapshot(root: string): Promise<Snapshot> {
  const out: Snapshot = {};
  const entries = await fs.readdir(root, { withFileTypes: true, recursive: true });
  const files = entries.filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
  for (const file of files.sort()) out[path.relative(root, file)] = await fs.readFile(file, "utf8");
  return out;
}

// Runs a bundle in QuickJS through the run helper and returns the decoded result.
async function run(bundle: string, args: string): Promise<unknown> {
  const result = await runBundle({ bundle, args });
  if (!result.ok) throw new Error(`${result.kind}: ${result.message}`);
  return decode(result.value);
}

// Reruns a stored input with the Analyzer's budget: the default for a prepared input
// and 200 ms for every other input (design Decision 4).
function rerun(bundle: string, args: string, prepared: boolean): Promise<RunResult> {
  return runBundle(prepared ? { bundle, args } : { bundle, args, timeoutMs: GENERATED_BUDGET_MS });
}

// Stored inputs where the real function and the ghost both returned and differ.
function witnesses(r: Room, g: number): number {
  const ghost = r.ghosts[g].outputs ?? [];
  return (r.outputs ?? []).filter((real, i) => {
    const other = ghost[i];
    return other !== null && other !== undefined && !grade(decode(real), decode(other)).equal;
  }).length;
}

let copy: GhostsFixtureCopy | undefined;
let outDir = "";
let result: AnalyzeResult;
let pack: RoomPack;
let before: Snapshot;
let after: Snapshot;

beforeAll(async () => {
  copy = await copyGhostsFixture();
  outDir = await fs.mkdtemp(path.join(os.tmpdir(), "ghosts-fixture-out-"));
  before = await snapshot(copy.root);
  result = await analyze(copy.root, path.join(outDir, "pack.json"));
  pack = result.pack;
  after = await snapshot(copy.root);
}, 60_000);

afterAll(async () => {
  await copy?.cleanup();
  if (outDir) await fs.rm(outDir, { recursive: true, force: true });
});

function room(id: string): Room {
  const found = pack.rooms.find((r) => r.id === id);
  if (!found) throw new Error(`${id} is not in the pack`);
  return found;
}

describe("the Analyzer's ghosts on the ghosts fixture", () => {
  it("gives topScores one sort-numeric ghost on line 3", () => {
    const ghosts = room(TOP_SCORES).ghosts.map(({ rule, line, before, after }) => ({ rule, line, before, after }));
    expect(ghosts).toStrictEqual([
      {
        rule: "sort-numeric",
        line: 3,
        before: "  return scores.sort().reverse();",
        after: "  return scores.sort((a, b) => a - b).reverse();",
      },
    ]);
  });

  it("gives the a + b + c || d function an or-precedence ghost", () => {
    const ghosts = room(SEAT_COUNT).ghosts.map(({ rule, line, before, after }) => ({ rule, line, before, after }));
    expect(ghosts).toStrictEqual([
      {
        rule: "or-precedence",
        line: 3,
        before: "  return adults + kids + guests || 1;",
        after: "  return adults + kids + (guests || 1);",
      },
      {
        rule: "or-keeps-zero",
        line: 3,
        before: "  return adults + kids + guests || 1;",
        after: "  return adults + kids + guests ?? 1;",
      },
    ]);
  });

  it("lists sort-numeric first where several rules apply", () => {
    expect(room(RACE_TIME).ghosts.map((g) => [g.rule, g.line])).toStrictEqual([
      ["sort-numeric", 3],
      ["or-precedence", 4],
      ["or-keeps-zero", 4],
    ]);
  });

  it("builds each ghost bundle so it sets globalThis.__room to the changed function", async () => {
    const top = room(TOP_SCORES);
    expect(await run(top.bundle ?? "", "[[10, 9, 2]]")).toStrictEqual([9, 2, 10]);
    expect(await run(top.ghosts[0].bundle, "[[10, 9, 2]]")).toStrictEqual([10, 9, 2]);

    const ran: string[] = [];
    for (const r of pack.rooms) {
      for (const ghost of r.ghosts) {
        const key = `${r.id} ${ghost.rule}`;
        const expected = RUNS[key];
        expect(expected, key).toBeDefined();
        const [args, real, ghostResult] = expected;
        expect(ghost.bundle, key).toContain("globalThis.__room");
        expect(ghost.bundle, key).not.toBe(r.bundle);
        expect(await run(r.bundle ?? "", args), key).toStrictEqual(real);
        expect(await run(ghost.bundle, args), key).toStrictEqual(ghostResult);
        ran.push(key);
      }
    }
    expect(ran).toContain(`${SEAT_COUNT} or-precedence`);
    expect(ran).toContain(`${RACE_TIME} sort-numeric`);
    expect(ran).toContain(`${RACE_TIME} or-precedence`);
  });

  it("writes nothing into the copy and the pack only to the out folder", async () => {
    expect(Object.keys(before).length).toBeGreaterThan(0);
    expect(after).toStrictEqual(before);
    expect(await fs.readdir(outDir)).toStrictEqual(["pack.json"]);
  });
});

describe("the Analyzer's inputs, outputs and summary on the ghosts fixture", () => {
  const prepared = readPreparedInputs("ghosts-fixture")?.inputs ?? {};

  it("keeps topScores' two prepared inputs first and proves its sort-numeric ghost", () => {
    const top = room(TOP_SCORES);
    expect(top.tier).toBe("run");
    expect(top.inputs.slice(0, 2)).toStrictEqual(["[[10, 9, 2]]", "[[100, 25, 3]]"]);
    expect(top.ghosts.map((g) => g.rule)).toStrictEqual(["sort-numeric"]);
    expect(witnesses(top, 0)).toBeGreaterThanOrEqual(2);
  });

  it("sets leagueTable to read with the first failure's message and drops its ghost", () => {
    const league = room(LEAGUE_TABLE);
    expect(league.tier).toBe("read");
    expect(league.why).toBe("Error: A league needs at least 4 teams.");
    expect(league.ghosts).toStrictEqual([]);
    expect(league.outputs).toBeUndefined();
  });

  it("stores results that decode and match a rerun in QuickJS", async () => {
    const runRooms = pack.rooms.filter((r) => r.tier === "run");
    expect(runRooms.length).toBeGreaterThan(0);
    for (const r of runRooms) {
      const outputs = r.outputs ?? [];
      expect(outputs.length, r.id).toBe(r.inputs.length);
      for (const [i, args] of r.inputs.entries()) {
        const isPrepared = (prepared[r.id] ?? []).includes(args);
        const key = `${r.id} ${args}`;
        const real = await rerun(r.bundle ?? "", args, isPrepared);
        if (!real.ok) throw new Error(`${key}: ${real.message}`);
        expect(grade(decode(outputs[i]), decode(real.value)).equal, key).toBe(true);
        for (const ghost of r.ghosts) {
          const stored = ghost.outputs?.[i];
          const ran = await rerun(ghost.bundle, args, isPrepared);
          expect(stored, `${key} ${ghost.rule}`).not.toBeUndefined();
          if (stored === null || stored === undefined) {
            expect(ran.ok, `${key} ${ghost.rule}`).toBe(false);
          } else {
            if (!ran.ok) throw new Error(`${key} ${ghost.rule}: ${ran.message}`);
            expect(grade(decode(stored), decode(ran.value)).equal, `${key} ${ghost.rule}`).toBe(true);
          }
        }
      }
    }
  });

  it("reports the ghosts proven and dropped and the run cost in the summary line", () => {
    const { counts, summary } = result;
    const found = Object.keys(RUNS);
    const kept = pack.rooms.flatMap((r) => r.ghosts.map((g) => `${r.id} ${g.rule}`));
    const dropped = found.filter((key) => !kept.includes(key));
    expect(dropped).toStrictEqual([
      "src/booking.ts#orderTotal or-keeps-zero",
      `${LEAGUE_TABLE} sort-numeric`,
      `${LAST_DIGITS} sort-numeric`,
    ]);

    expect(result.ghostsFound).toBe(found.length);
    expect(counts.ghostsProven).toBe(kept.length);
    expect(counts.ghostsDropped).toBe(dropped.length);
    expect(counts.ghostsProven + counts.ghostsDropped).toBe(found.length);
    expect(counts.runs).toBeGreaterThan(0);
    expect(counts.loadSeconds).toBeGreaterThanOrEqual(0);
    expect(counts.runSeconds).toBeGreaterThanOrEqual(0);

    expect(summary.startsWith(
      "Read 4 files. Found 8 functions (7 top level): 6 run, 1 read, 3 run functions with 4 or more lines. " +
        "Top read reasons: Error: A league needs at least 4 teams. (1). ",
    )).toBe(true);
    const tail = / Proved (\d+) ghosts? and dropped (\d+)\. Loaded QuickJS in (\d+\.\d{3}) seconds\. Ran the sandbox (\d+) times? in (\d+\.\d{3}) seconds\.$/;
    const match = tail.exec(summary);
    expect(match, summary).not.toBeNull();
    const [, proven, drop, load, runs, runSeconds] = match ?? [];
    expect(Number(proven)).toBe(counts.ghostsProven);
    expect(Number(drop)).toBe(counts.ghostsDropped);
    expect(load).toBe(counts.loadSeconds.toFixed(3));
    expect(Number(runs)).toBe(counts.runs);
    expect(runSeconds).toBe(counts.runSeconds.toFixed(3));
  });
});
