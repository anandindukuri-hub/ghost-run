import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { walk } from "../tools/walk.ts";
import { copyFixture } from "./fixture-copy.ts";
import type { FixtureCopy } from "./fixture-copy.ts";

const READ = [
  "src/alerts.ts",
  "src/format.ts",
  "src/hidden.ts",
  "src/legacy.js",
  "src/lib/leaderboard.ts",
  "src/math.ts",
  "src/notify.ts",
  "src/pad.ts",
  "src/theme.ts",
];

// Each skip rule and the file the fixture copy holds for it.
const DROPPED: Record<string, string> = {
  dist: "dist/index.js",
  build: "build/index.js",
  ".next": ".next/server.js",
  coverage: "coverage/report.js",
  "test file": "src/math.test.ts",
  "spec file": "src/math.spec.ts",
  "config file": "app.config.ts",
  "over 200 KB": "src/huge.ts",
  "ignore glob": "src/net/report.ts",
};

describe("walk", () => {
  let copy: FixtureCopy;

  beforeEach(async () => {
    copy = await copyFixture();
  });

  afterEach(async () => {
    await copy.cleanup();
  });

  it("reads exactly the repo's own source files", () => {
    expect(walk(copy.root).files).toEqual(READ);
  });

  it.each(Object.entries(DROPPED))("drops the %s file", async (_rule, rel) => {
    await expect(fs.stat(path.join(copy.root, rel))).resolves.toBeTruthy();
    const { files, skipped } = walk(copy.root);
    expect(files).not.toContain(rel);
    expect(skipped).toContain(rel);
  });

  it("lists nothing under node_modules", async () => {
    await expect(fs.stat(path.join(copy.root, "node_modules"))).resolves.toBeTruthy();
    const { files, skipped } = walk(copy.root);
    const all = [...files, ...skipped];
    expect(all.filter((rel) => rel.split("/").includes("node_modules"))).toEqual([]);
  });

  it("excludes the symbolic link to the outside file", async () => {
    expect((await fs.lstat(path.join(copy.root, "src/outside.ts"))).isSymbolicLink()).toBe(true);
    const { files } = walk(copy.root);
    expect(files).not.toContain("src/outside.ts");
  });

  it("returns only repo relative paths", async () => {
    const { files, skipped } = walk(copy.root);
    const realRoot = await fs.realpath(copy.root);
    const realOutside = await fs.realpath(copy.outside);
    const tempNames = [path.basename(path.dirname(copy.root)), path.basename(copy.outside)];
    for (const rel of [...files, ...skipped]) {
      expect(path.isAbsolute(rel)).toBe(false);
      for (const dir of [copy.root, copy.outside, realRoot, realOutside, ...tempNames]) {
        expect(rel).not.toContain(dir);
      }
    }
  });

  it("reads src/net/report.ts when there is no ignore file", async () => {
    await fs.rm(path.join(copy.root, ".ghost-run", "ignore"));
    const { files, skipped } = walk(copy.root);
    expect(files).toContain("src/net/report.ts");
    expect(skipped).not.toContain("src/net/report.ts");
  });
});
