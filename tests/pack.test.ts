import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { RoomPack } from "../src/engine/types.ts";
import { analyze } from "../tools/analyze.ts";
import { PackError } from "../tools/pack.ts";
import { IGNORED_MARKER, OUTSIDE_MARKER, SKIPPED_MARKER, copyFixture } from "./fixture-copy.ts";
import type { FixtureCopy } from "./fixture-copy.ts";

// The markers inside the fixture's theme.css and colors.json.
const CSS_MARKER = "FIXTURE_CSS_CONTENT";
const JSON_MARKER = "FIXTURE_JSON_CONTENT";

const ADD = "src/math.ts#add";
const TOP_SCORES = "src/lib/leaderboard.ts#topScores";

type Written = { copy: FixtureCopy; outDir: string; out: string; text: string; pack: RoomPack; before: string[] };

// Every file and folder in the copy, repo relative and sorted.
async function listCopy(root: string): Promise<string[]> {
  return (await fs.readdir(root, { recursive: true })).sort();
}

// A fresh fixture copy and an out folder outside it, both removed even when the check fails.
async function withCopy(check: (copy: FixtureCopy, outDir: string) => Promise<void>): Promise<void> {
  const copy = await copyFixture();
  let outDir = "";
  try {
    outDir = await fs.mkdtemp(path.join(os.tmpdir(), "ghost-run-out-"));
    await check(copy, outDir);
  } finally {
    await copy.cleanup();
    if (outDir) await fs.rm(outDir, { recursive: true, force: true });
  }
}

// Analyzes a fresh copy into the out folder and reads the written pack back as text.
function withPack(check: (w: Written) => Promise<void>): Promise<void> {
  return withCopy(async (copy, outDir) => {
    const before = await listCopy(copy.root);
    const out = path.join(outDir, "pack.json");
    await analyze(copy.root, out);
    const text = await fs.readFile(out, "utf8");
    await check({ copy, outDir, out, text, pack: JSON.parse(text) as RoomPack, before });
  });
}

async function realOrSelf(p: string): Promise<string> {
  try {
    return await fs.realpath(p);
  } catch {
    return p;
  }
}

describe("the written room pack", () => {
  it("puts the prepared inputs on add in file order and gives every other function none", () =>
    withPack(async ({ pack }) => {
      const add = pack.rooms.find((r) => r.id === ADD);
      expect(add?.tier).toBe("run");
      expect(add?.inputs).toStrictEqual(["[2, 3]", "[143, 28]"]);
      for (const room of pack.rooms) {
        if (room.id !== ADD) expect(room.inputs, room.id).toStrictEqual([]);
      }
    }));

  it("matches the RoomPack shape for this slice", () =>
    withPack(async ({ pack }) => {
      expect(pack.repo).toBe("ghost-run-fixture");
      expect(new Date(pack.generatedAt).toISOString()).toBe(pack.generatedAt);
      expect(pack.rooms.length).toBeGreaterThan(0);
      for (const room of pack.rooms) {
        expect(room.ghosts, room.id).toStrictEqual([]);
        expect(Object.hasOwn(room, "outputs"), room.id).toBe(false);
        expect(Object.hasOwn(room, "startHere"), room.id).toBe(false);
        if (room.tier === "read") {
          expect(typeof room.why === "string" && room.why.length > 0, room.id).toBe(true);
          expect(Object.hasOwn(room, "bundle"), room.id).toBe(false);
        } else {
          expect(room.tier, room.id).toBe("run");
          expect(Object.hasOwn(room, "why"), room.id).toBe(false);
          expect(typeof room.bundle === "string" && room.bundle.length > 0, room.id).toBe(true);
        }
      }
      const planted = pack.rooms.filter((r) => Object.hasOwn(r, "planted")).map((r) => [r.id, r.planted]);
      expect(planted).toStrictEqual([[TOP_SCORES, true]]);
    }));

  it("holds only repo relative paths and nothing from outside the repo", () =>
    withPack(async ({ copy, outDir, text, pack }) => {
      for (const room of pack.rooms) {
        expect(path.isAbsolute(room.file), room.id).toBe(false);
        expect(room.file.split("/"), room.id).not.toContain("..");
        expect(room.file, room.id).not.toContain("\\");
        expect(room.id).toBe(`${room.file}#${room.name}`);
      }
      expect(pack.rooms.some((r) => r.file === "src/outside.ts")).toBe(false);

      const given = [copy.root, path.dirname(copy.root), copy.outside, outDir, os.tmpdir(), os.homedir()];
      const paths = new Set([...given, ...(await Promise.all(given.map(realOrSelf)))]);
      for (const p of paths) expect(text, p).not.toContain(p);
      for (const marker of [OUTSIDE_MARKER, IGNORED_MARKER, SKIPPED_MARKER, CSS_MARKER, JSON_MARKER]) {
        expect(text).not.toContain(marker);
      }
    }));

  it("writes the pack only at the out path and nothing into the copy", () =>
    withPack(async ({ copy, outDir, before }) => {
      expect(await listCopy(copy.root)).toStrictEqual(before);
      expect(await fs.readdir(outDir)).toStrictEqual(["pack.json"]);
    }));

  it("refuses an out path inside the copy and writes nothing there", () =>
    withCopy(async (copy) => {
      const before = await listCopy(copy.root);
      const real = await fs.realpath(copy.root);
      const outs = [
        path.join(copy.root, "pack.json"),
        path.join(copy.root, "public/examples/pack.json"),
        path.join(real, "pack.json"),
      ];
      for (const out of outs) {
        await expect(analyze(copy.root, out), out).rejects.toBeInstanceOf(PackError);
      }
      expect(await listCopy(copy.root)).toStrictEqual(before);
    }));
});
