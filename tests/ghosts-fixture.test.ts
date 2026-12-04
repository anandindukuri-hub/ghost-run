import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { analyze } from "../tools/analyze.ts";
import { copyGhostsFixture } from "./fixture-copy.ts";

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function copy() {
  const c = await copyGhostsFixture();
  cleanups.push(c.cleanup);
  return c;
}

async function listFiles(dir: string): Promise<{ rel: string; link: boolean }[]> {
  const out: { rel: string; link: boolean }[] = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true, recursive: true })) {
    const full = path.join(entry.parentPath, entry.name);
    if (entry.isSymbolicLink() || entry.isFile()) out.push({ rel: path.relative(dir, full), link: entry.isSymbolicLink() });
  }
  return out;
}

const IDS = [
  "src/booking.ts#orderTotal",
  "src/booking.ts#seatCount",
  "src/booking.ts#tableSize",
  "src/digits.ts#lastDigits",
  "src/leaderboard.ts#topScores",
  "src/race.ts#leagueTable",
  "src/race.ts#raceTime",
];

describe("ghosts fixture", () => {
  it("copies into a temp folder named ghosts-fixture and cleans up", async () => {
    const c = await copy();
    expect(path.basename(c.root)).toBe("ghosts-fixture");
    expect(c.root.startsWith(os.tmpdir())).toBe(true);
    await c.cleanup();
    await expect(fs.stat(path.dirname(c.root))).rejects.toThrow();
  });

  it("has no symbolic link and plants only topScores", async () => {
    const c = await copy();
    const files = await listFiles(c.root);
    expect(files.some((f) => f.link)).toBe(false);
    for (const f of files) {
      const text = await fs.readFile(path.join(c.root, f.rel), "utf8");
      expect(text.includes("ghost-run: planted")).toBe(f.rel === path.join("src", "leaderboard.ts"));
    }
    const lines = (await fs.readFile(path.join(c.root, "src/leaderboard.ts"), "utf8")).split("\n");
    expect(lines.slice(0, 3)).toEqual([
      "// ghost-run: planted",
      "export function topScores(scores: number[]) {",
      "  return scores.sort().reverse();",
    ]);
  });

  it("analyzes to run functions with the prepared inputs", async () => {
    const c = await copy();
    const outDir = await fs.mkdtemp(path.join(os.tmpdir(), "ghosts-fixture-out-"));
    cleanups.push(() => fs.rm(outDir, { recursive: true, force: true }));

    const { pack } = await analyze(c.root, path.join(outDir, "pack.json"));
    const byId = new Map(pack.rooms.map((r) => [r.id, r]));

    expect(pack.repo).toBe("ghosts-fixture");
    expect([...byId.keys()].sort()).toEqual(IDS);
    // leagueTable throws on every input, so proving sets it to read.
    for (const room of pack.rooms) {
      const tier = room.id === "src/race.ts#leagueTable" ? "read" : "run";
      expect([room.id, room.tier]).toEqual([room.id, tier]);
    }

    // The prepared inputs come first among the kept inputs.
    const top = byId.get("src/leaderboard.ts#topScores")!;
    expect(top.line).toBe(2);
    expect(top.planted).toBe(true);
    expect(top.startHere).toBe(true);
    expect(top.inputs.slice(0, 2)).toEqual(["[[10, 9, 2]]", "[[100, 25, 3]]"]);

    const order = byId.get("src/booking.ts#orderTotal")!;
    expect(order.params).toHaveLength(4);
    expect(order.inputs).toEqual(["[20, 5, 0, 8]", "[0, 0, 0, 8]", "[12, 0, 3, 8]", "[10, 0, 0, 5]"]);
    expect(byId.get("src/booking.ts#tableSize")!.inputs[0]).toEqual("[2, 2, 0]");
    expect(pack.rooms.filter((r) => r.planted).map((r) => r.id)).toEqual(["src/leaderboard.ts#topScores"]);
  });
});
