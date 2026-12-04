import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decode } from "../src/engine/encode.ts";
import { grade } from "../src/engine/grade.ts";
import type { RunResult } from "../src/engine/sandbox.ts";
import type { DefenseBug, Room, RoomPack } from "../src/engine/types.ts";
import { analyze } from "../tools/analyze.ts";
import { GENERATED_BUDGET_MS } from "../tools/inputs.ts";
import { runBundle } from "../tools/node-sandbox.ts";
import { copyDefenseFixture } from "./fixture-copy.ts";
import type { DefenseFixtureCopy } from "./fixture-copy.ts";

const PLANTED = "src/limits.ts#overLimit";

let copy: DefenseFixtureCopy | undefined;
let outDir = "";
let pack: RoomPack;

beforeAll(async () => {
  copy = await copyDefenseFixture();
  outDir = await fs.mkdtemp(path.join(os.tmpdir(), "defense-fixture-out-"));
  const out = path.join(outDir, "pack.json");
  await analyze(copy.root, out);
  pack = JSON.parse(await fs.readFile(out, "utf8")) as RoomPack;
}, 60_000);

afterAll(async () => {
  await copy?.cleanup();
  if (outDir) await fs.rm(outDir, { recursive: true, force: true });
});

function onlyBug(): DefenseBug {
  expect(pack.defenseBugs).toHaveLength(1);
  return (pack.defenseBugs ?? [])[0];
}

function roomOf(bug: DefenseBug): Room {
  const found = pack.rooms.find((r) => r.id === bug.roomId);
  if (!found) throw new Error(`${bug.roomId} is not in the pack`);
  return found;
}

// The planter's rule (Requirement 1.8): the original returns and the Copy returns
// a result the Grader reports different or fails with "error" or "memory".
function differs(original: RunResult, copied: RunResult): boolean {
  if (!original.ok) return false;
  if (!copied.ok) return copied.kind === "error" || copied.kind === "memory";
  return !grade(decode(original.value), decode(copied.value)).equal;
}

describe("the Analyzer's planted bug on the defense fixture", () => {
  it("writes exactly 1 DefenseBug", () => {
    onlyBug();
  });

  it("does not plant on the function planted for the demo", () => {
    expect(pack.rooms.find((r) => r.id === PLANTED)?.planted).toBe(true);
    expect(onlyBug().roomId).not.toBe(PLANTED);
  });

  it("keeps the Room's line count in the DefenseBug's code", () => {
    const bug = onlyBug();
    expect(bug.code.split("\n")).toHaveLength(roomOf(bug).code.split("\n").length);
  });

  it("gives a Copy that differs from the original on a stored input in QuickJS", async () => {
    const bug = onlyBug();
    const room = roomOf(bug);
    expect(room.tier).toBe("run");
    const original = room.bundle ?? "";
    let found = false;
    for (const args of room.inputs) {
      const a = await runBundle({ bundle: original, args, timeoutMs: GENERATED_BUDGET_MS });
      const b = await runBundle({ bundle: bug.bundle, args, timeoutMs: GENERATED_BUDGET_MS });
      if (differs(a, b)) found = true;
    }
    expect(room.inputs.length).toBeGreaterThan(0);
    expect(found).toBe(true);
  }, 30_000);
});
