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
  return { filesRead: 0, functionsFound: 0, topLevel: 0, run: 0, read: 0, runLong: 0, reasons: [], ...over };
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

    expect(summary).toBe(
      "Read 9 files. Found 13 functions (12 top level): 9 run, 3 read, 1 run function with 4 or more lines. " +
        "Top read reasons: calls the network (2), uses a package (1).",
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
    const { pack, summary } = await analyze(empty, out);

    expect(summary).toBe(
      "Read 0 files. Found 0 functions (0 top level): 0 run, 0 read, 0 run functions with 4 or more lines. " +
        "Top read reasons: none.",
    );
    expect(pack.rooms).toStrictEqual([]);
    const written = JSON.parse(await fs.readFile(out, "utf8")) as RoomPack;
    expect(written.repo).toBe(path.basename(empty));
    expect(written.rooms).toStrictEqual([]);
  });
});

describe("summaryLine", () => {
  it("uses the singular for 1 and the plural otherwise", () => {
    expect(summaryLine(counts({ filesRead: 1, functionsFound: 1, topLevel: 1, run: 1, runLong: 1 }))).toBe(
      "Read 1 file. Found 1 function (1 top level): 1 run, 0 read, 1 run function with 4 or more lines. " +
        "Top read reasons: none.",
    );
    expect(summaryLine(counts({ filesRead: 2, functionsFound: 2, topLevel: 2, run: 2 }))).toBe(
      "Read 2 files. Found 2 functions (2 top level): 2 run, 0 read, 0 run functions with 4 or more lines. " +
        "Top read reasons: none.",
    );
  });

  it("shows at most 3 reasons, most common first, ties in name order", () => {
    const whys = ["uses a package", "needs a browser", "needs a browser", "calls the network", "reads files"];
    const pack: RoomPack = {
      repo: "r",
      generatedAt: "2025-01-01T00:00:00.000Z",
      rooms: whys.map((why, i) => readRoom(`f${i}`, why)),
    };
    const c = countsOf(pack, 1, 5);
    expect(c.reasons).toStrictEqual([
      ["needs a browser", 2],
      ["calls the network", 1],
      ["reads files", 1],
      ["uses a package", 1],
    ]);
    expect(summaryLine(c)).toBe(
      "Read 1 file. Found 5 functions (5 top level): 0 run, 5 read, 0 run functions with 4 or more lines. " +
        "Top read reasons: needs a browser (2), calls the network (1), reads files (1).",
    );
  });
});
