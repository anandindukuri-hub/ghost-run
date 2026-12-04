import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Room, RoomPack } from "../src/engine/types.ts";
import { analyze, countsOf, summaryLine } from "../tools/analyze.ts";
import type { Counts } from "../tools/analyze.ts";
import { readPreparedInputs } from "../tools/pack.ts";
import { copyFixture } from "./fixture-copy.ts";

// Every temp folder a test makes, removed after each test even when it fails.
const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function tempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  cleanups.push(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

async function outPath(): Promise<string> {
  return path.join(await tempDir("ghost-run-out-"), "pack.json");
}

function counts(over: Partial<Counts>): Counts {
  const ghosts = { ghostsProven: 0, ghostsDropped: 0, loadSeconds: 0, runs: 0, runSeconds: 0 };
  return { filesRead: 0, functionsFound: 0, topLevel: 0, run: 0, read: 0, runLong: 0, reasons: [], ...ghosts, ...over };
}

const NO_PROOF = { ghostsFound: 0, loadSeconds: 0, runs: 0, runSeconds: 0 };

// The proof part of the summary line, with the timing read from the counts.
function proofPart(c: Counts, proven: string, dropped: number, runs: string): string {
  return (
    `Proved ${proven} and dropped ${dropped}. Loaded QuickJS in ${c.loadSeconds.toFixed(3)} seconds. ` +
    `Ran the sandbox ${runs} in ${c.runSeconds.toFixed(3)} seconds.`
  );
}

function readRoom(name: string, why: string): Room {
  return {
    id: `src/a.ts#${name}`,
    file: "src/a.ts",
    name,
    line: 1,
    code: `function ${name}() {}`,
    tier: "read",
    why,
    usedBy: 0,
    params: [],
    returns: "unknown",
    inputs: [],
    ghosts: [],
  };
}

describe("analyze summary", () => {
  it("counts the fixture copy", async () => {
    const copy = await copyFixture();
    cleanups.push(copy.cleanup);
    const out = await outPath();

    const { pack, counts: c, summary } = await analyze(copy.root, out);

    expect(c.runs).toBeGreaterThan(0);
    expect(c.runSeconds).toBeGreaterThan(0);
    expect(summary).toBe(
      "Read 9 files. Found 13 functions (12 top level): 9 run, 3 read, 1 run function with 4 or more lines. " +
        "Top read reasons: calls the network (2), uses a package (1). " +
        proofPart(c, "4 ghosts", 0, `${c.runs} times`),
    );
    expect(c).toStrictEqual({
      filesRead: 9,
      functionsFound: 13,
      topLevel: 12,
      run: 9,
      read: 3,
      runLong: 1,
      reasons: [
        ["calls the network", 2],
        ["uses a package", 1],
      ],
      ghostsProven: 4,
      ghostsDropped: 0,
      loadSeconds: c.loadSeconds,
      runs: c.runs,
      runSeconds: c.runSeconds,
    });
    const usedBy = Object.fromEntries(pack.rooms.map((r) => [r.id, r.usedBy]));
    expect(pack.rooms).toHaveLength(12);
    for (const [id, n] of Object.entries(usedBy)) {
      const expected = id === "src/math.ts#add" || id === "src/notify.ts#notify" ? 1 : 0;
      expect(n, id).toBe(expected);
    }
    expect(usedBy["src/math.ts#add"]).toBe(1);
    expect(usedBy["src/notify.ts#notify"]).toBe(1);
  });

  it("shows every count as 0 for an empty folder with no inputs file", async () => {
    const empty = await tempDir("ghost-run-empty-");
    const out = await outPath();

    expect(readPreparedInputs(path.basename(empty))).toBeNull();
    const { pack, counts: c, summary } = await analyze(empty, out);

    expect(summary).toBe(
      "Read 0 files. Found 0 functions (0 top level): 0 run, 0 read, 0 run functions with 4 or more lines. " +
        "Top read reasons: none. " +
        proofPart(c, "0 ghosts", 0, "0 times"),
    );
    expect(c.runSeconds).toBe(0);
    expect(pack.rooms).toStrictEqual([]);
    const written = JSON.parse(await fs.readFile(out, "utf8")) as RoomPack;
    expect(written.repo).toBe(path.basename(empty));
    expect(written.rooms).toStrictEqual([]);
  });
});

describe("summaryLine", () => {
  it("uses the singular for 1 and the plural otherwise", () => {
    const one = { ghostsProven: 1, ghostsDropped: 1, loadSeconds: 0.0034, runs: 1, runSeconds: 0.5 };
    expect(summaryLine(counts({ filesRead: 1, functionsFound: 1, topLevel: 1, run: 1, runLong: 1, ...one }))).toBe(
      "Read 1 file. Found 1 function (1 top level): 1 run, 0 read, 1 run function with 4 or more lines. " +
        "Top read reasons: none. Proved 1 ghost and dropped 1. Loaded QuickJS in 0.003 seconds. " +
        "Ran the sandbox 1 time in 0.500 seconds.",
    );
    const two = { ghostsProven: 2, ghostsDropped: 3, loadSeconds: 1.25, runs: 862, runSeconds: 12 };
    expect(summaryLine(counts({ filesRead: 2, functionsFound: 2, topLevel: 2, run: 2, ...two }))).toBe(
      "Read 2 files. Found 2 functions (2 top level): 2 run, 0 read, 0 run functions with 4 or more lines. " +
        "Top read reasons: none. Proved 2 ghosts and dropped 3. Loaded QuickJS in 1.250 seconds. " +
        "Ran the sandbox 862 times in 12.000 seconds.",
    );
  });

  it("counts the ghosts proven from the rooms and the dropped as found minus proven", () => {
    const room = { ...readRoom("f", "x"), tier: "run" as const, why: undefined };
    const ghost = { rule: "sort-numeric" as const, line: 1, before: "", after: "", bundle: "" };
    const pack: RoomPack = { repo: "r", generatedAt: "2025-01-01T00:00:00.000Z", rooms: [{ ...room, ghosts: [ghost, ghost] }] };
    const c = countsOf(pack, 1, 1, { ghostsFound: 5, loadSeconds: 0.1, runs: 7, runSeconds: 0.2 });
    expect(c).toMatchObject({ ghostsProven: 2, ghostsDropped: 3, loadSeconds: 0.1, runs: 7, runSeconds: 0.2 });
  });

  it("shows at most 3 reasons, most common first, ties in name order", () => {
    const whys = ["uses a package", "needs a browser", "needs a browser", "calls the network", "reads files"];
    const pack: RoomPack = {
      repo: "r",
      generatedAt: "2025-01-01T00:00:00.000Z",
      rooms: whys.map((why, i) => readRoom(`f${i}`, why)),
    };
    const c = countsOf(pack, 1, 5, NO_PROOF);
    expect(c.reasons).toStrictEqual([
      ["needs a browser", 2],
      ["calls the network", 1],
      ["reads files", 1],
      ["uses a package", 1],
    ]);
    expect(summaryLine(c)).toBe(
      "Read 1 file. Found 5 functions (5 top level): 0 run, 5 read, 0 run functions with 4 or more lines. " +
        "Top read reasons: needs a browser (2), calls the network (1), reads files (1). " +
        proofPart(c, "0 ghosts", 0, "0 times"),
    );
  });
});
