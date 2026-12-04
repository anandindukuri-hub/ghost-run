import fs from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { RoomPack } from "../src/engine/types.ts";
import { KEEP_EXTRA, OUT, buildExamples } from "../tools/examples.ts";

const PARTY = "src/lib/booking.ts#partySize";
const CLOCK = "src/components/new/hours.ts#clock";
const EXTRA = "src/lib/leaderboard.ts#bestScore";

// The crosscheck-demo repo marks planted functions with "// ghost-run: planted" on the line above.
const FILES: Record<string, string> = {
  "src/lib/booking.ts": "// ghost-run: planted\nexport function partySize(adults: string, kids: string) {\n  return adults + kids;\n}\n",
  "src/components/new/hours.ts": [
    "function clock(mins: number) {",
    "  const m = mins % (24 * 60);",
    "  if (m === 0) return \"midnight\";",
    "  const h = Math.floor(m / 60);",
    "  const mm = m % 60;",
    "  const h12 = h % 12 || 12;",
    "  return `${h12}${mm ? `:${String(mm).padStart(2, \"0\")}` : \"\"} ${h < 12 ? \"AM\" : \"PM\"}`;",
    "}",
    "",
    "export function hoursLabel(mins: number): string {",
    "  return \"Open until \" + clock(mins);",
    "}",
    "",
  ].join("\n"),
  "src/lib/leaderboard.ts": [
    "// ghost-run: planted",
    "export function topScores(scores: number[]) {",
    "  return scores.sort().reverse();",
    "}",
    "",
    "export function bestScore(scores: number[]): number {",
    "  return Math.max(...scores);",
    "}",
    "",
  ].join("\n"),
};

const temps: string[] = [];

async function tempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

// A folder named crosscheck-demo, so the keep list comes from examples/inputs/crosscheck-demo.json.
async function fixtureRepo(skip: string[] = []): Promise<string> {
  const root = path.join(await tempDir("examples-repo-"), "crosscheck-demo");
  for (const [rel, text] of Object.entries(FILES)) {
    if (skip.includes(rel)) continue;
    const file = path.join(root, rel);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, text);
  }
  return root;
}

type Run = { exits: unknown[][]; errors: string[]; logs: string[] };

// Stubs process.exit and the printers, then copies their calls before restoring them.
async function run(repoPath: string, outPath: string): Promise<Run> {
  const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const log = vi.spyOn(console, "log").mockImplementation(() => {});
  try {
    await buildExamples(repoPath, outPath);
    return {
      exits: [...exit.mock.calls],
      errors: error.mock.calls.map((c) => String(c[0])),
      logs: log.mock.calls.map((c) => String(c[0])),
    };
  } finally {
    vi.restoreAllMocks();
  }
}

afterAll(async () => {
  for (const dir of temps) await fs.rm(dir, { recursive: true, force: true });
});

describe("buildExamples on a crosscheck-demo fixture", () => {
  let pack: RoomPack;
  let result: Run;

  beforeAll(async () => {
    const repo = await fixtureRepo();
    const out = path.join(await tempDir("examples-out-"), "crosscheck.json");
    result = await run(repo, out);
    pack = JSON.parse(await fs.readFile(out, "utf8")) as RoomPack;
  }, 60_000);

  it("prints one line and never exits", () => {
    expect(result.exits).toEqual([]);
    expect(result.errors.some((e) => e.startsWith("Not found in"))).toBe(false);
    expect(result.logs).toHaveLength(1);
    expect(result.logs[0]).toMatch(/^Wrote crosscheck\.json with 3 functions and \d+ planted bugs?\.$/);
  });

  it("names the repo by its folder", () => {
    expect(pack.repo).toBe("crosscheck-demo");
  });

  it("keeps the Start here rooms in file order, then topScores, and leaves the rest out", () => {
    expect(pack.rooms.map((r) => r.id)).toEqual([PARTY, CLOCK, KEEP_EXTRA]);
    expect(pack.rooms.some((r) => r.id === EXTRA)).toBe(false);
    expect(pack.rooms.some((r) => r.name === "hoursLabel")).toBe(false);
  });

  it("keeps the planted marks", () => {
    const planted = pack.rooms.filter((r) => r.planted).map((r) => r.id);
    expect(planted).toEqual([PARTY, KEEP_EXTRA]);
  });

  it("plants defense bugs only on kept functions that are not planted", () => {
    for (const bug of pack.defenseBugs ?? []) {
      const room = pack.rooms.find((r) => r.id === bug.roomId);
      expect(room).toBeDefined();
      expect(room?.planted).not.toBe(true);
    }
  });
});

describe("buildExamples failures", () => {
  it("prints the reason, writes no file and exits 1 when the repo is missing", async () => {
    const base = await tempDir("examples-missing-");
    const out = path.join(base, "out.json");
    const { exits, errors, logs } = await run(path.join(base, "crosscheck-demo"), out);
    expect(exits).toEqual([[1]]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/crosscheck-demo does not exist\.$/);
    expect(logs).toEqual([]);
    expect(existsSync(out)).toBe(false);
  });

  it("prints the missing room id, writes no file and exits 1 when a kept function is missing", async () => {
    const repo = await fixtureRepo(["src/lib/leaderboard.ts"]);
    const out = path.join(await tempDir("examples-out-"), "out.json");
    const { exits, errors, logs } = await run(repo, out);
    expect(exits).toEqual([[1]]);
    // The Analyzer warns first about prepared inputs it cannot find. The builder's reason is the last line.
    expect(errors.at(-1)).toBe(`Not found in crosscheck-demo: ${KEEP_EXTRA}`);
    expect(logs).toEqual([]);
    expect(existsSync(out)).toBe(false);
  }, 60_000);
});

describe("the build script and the out path", () => {
  it("npm run build runs no Analyzer and no Examples_Builder", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
      scripts: Record<string, string>;
    };
    expect(pkg.scripts.build).not.toContain("tools/analyze.ts");
    expect(pkg.scripts.build).not.toContain("tools/examples.ts");
  });

  it("OUT sits outside the local-*.json ignore rule", () => {
    expect(OUT).toBe("public/examples/crosscheck.json");
    expect(/^public\/examples\/local-.*\.json$/.test(OUT)).toBe(false);
  });
});
