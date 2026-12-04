import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { copyFixture } from "./fixture-copy.ts";
import { REASONS } from "../tools/conditions.ts";
import { createResolver } from "../tools/imports.ts";
import { parseFile, parseFiles } from "../tools/parse.ts";
import { decideTiers } from "../tools/tier.ts";
import type { Tier } from "../tools/tier.ts";
import { walk } from "../tools/walk.ts";

const RUN: Tier = { tier: "run" };
const read = (why: string): Tier => ({ tier: "read", why });

const EXPECTED: Record<string, Tier> = {
  "src/alerts.ts#alertUser": read("calls the network"),
  "src/format.ts#label": RUN,
  "src/format.ts#total": RUN,
  "src/hidden.ts#double": RUN,
  "src/legacy.js#triple": RUN,
  "src/lib/leaderboard.ts#topScores": RUN,
  "src/math.ts#add": RUN,
  "src/math.ts#clamp": RUN,
  "src/notify.ts#notify": read("calls the network"),
  "src/pad.ts#padName": read("uses a package"),
  "src/pad.ts#shout": RUN,
  "src/theme.ts#accent": RUN,
};

// Decides the tiers on a fresh fixture copy the way the Analyzer will, then removes both temp folders.
async function withTiers(check: (tiers: Map<string, Tier>) => void): Promise<void> {
  const copy = await copyFixture();
  try {
    const walked = walk(copy.root);
    const parsed = parseFiles(copy.root, walked.files);
    const resolver = createResolver(copy.root);
    check(decideTiers(parsed.files, resolver, walked.skipped));
  } finally {
    await copy.cleanup();
  }
}

function tierOf(tiers: Map<string, Tier>, id: string): Tier {
  const tier = tiers.get(id);
  if (!tier) throw new Error(`${id} has no tier`);
  return tier;
}

describe("decideTiers on the fixture", () => {
  it("decides every one of the 12 functions as expected", () =>
    withTiers((tiers) => {
      expect(Object.fromEntries(tiers)).toStrictEqual(EXPECTED);
    }));

  it("reads the function that calls a package with uses a package", () =>
    withTiers((tiers) => {
      expect(tierOf(tiers, "src/pad.ts#padName")).toStrictEqual(read("uses a package"));
      expect(tierOf(tiers, "src/pad.ts#shout")).toStrictEqual(RUN);
    }));

  it("keeps the function that imports through the @/ alias run", () =>
    withTiers((tiers) => {
      expect(tierOf(tiers, "src/format.ts#total")).toStrictEqual(RUN);
      expect(tierOf(tiers, "src/math.ts#add")).toStrictEqual(RUN);
    }));

  it("reads both functions on the call chain into the ignored file as the network", () =>
    withTiers((tiers) => {
      expect(tierOf(tiers, "src/notify.ts#notify")).toStrictEqual(read(REASONS.network));
      expect(tierOf(tiers, "src/alerts.ts#alertUser")).toStrictEqual(read(REASONS.network));
    }));

  it("takes every reason from the fixed list and names no file, folder or package", () =>
    withTiers((tiers) => {
      const reasons = Object.values(REASONS);
      const whys = [...tiers.values()].flatMap((t) => (t.tier === "read" ? [t.why] : []));
      expect(whys.length).toBeGreaterThan(0);
      for (const why of whys) {
        expect(reasons).toContain(why);
        for (const word of ["report", "net/", "left-pad", "node:", "/", "\\", ".ts", ".js"]) {
          expect(why).not.toContain(word);
        }
      }
    }));

  it("gives a run function no why key at all", () =>
    withTiers((tiers) => {
      const runs = [...tiers.values()].filter((t) => t.tier === "run");
      expect(runs).toHaveLength(Object.values(EXPECTED).filter((t) => t.tier === "run").length);
      for (const t of runs) expect(t).not.toHaveProperty("why");
    }));
});

describe("decideTiers on inline files", () => {
  it("reads JSX, Math.random, new Date with arguments and Date.parse but runs new Date()", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ghost-run-tier-"));
    try {
      const view = parseFile("src/view.tsx", "export function Badge(n: number) {\n  return <b>{n}</b>;\n}\n");
      const time = parseFile(
        "src/time.ts",
        [
          "export function roll() {\n  return Math.random();\n}",
          "export function epoch() {\n  return new Date(0).getTime();\n}",
          "export function parsed(s: string) {\n  return Date.parse(s);\n}",
          "export function now() {\n  return new Date().getTime();\n}",
          "export function twice() {\n  return roll() * 2;\n}",
        ].join("\n"),
      );
      const tiers = decideTiers([view, time], createResolver(dir), []);
      expect(Object.fromEntries(tiers)).toStrictEqual({
        "src/view.tsx#Badge": read(REASONS.jsx),
        "src/time.ts#roll": read(REASONS.random),
        "src/time.ts#epoch": read(REASONS.time),
        "src/time.ts#parsed": read(REASONS.time),
        "src/time.ts#now": RUN,
        "src/time.ts#twice": read(REASONS.random),
      });
    } finally {
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
});
