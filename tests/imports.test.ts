import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createResolver, OUTSIDE } from "../tools/imports.ts";
import type { Resolved } from "../tools/imports.ts";
import { copyFixture } from "./fixture-copy.ts";
import type { FixtureCopy } from "./fixture-copy.ts";

// Every import the fixture holds and what it resolves to with its tsconfig.json.
const IMPORTS: [string, string, Resolved][] = [
  ["src/format.ts", "@/math", { kind: "own", file: "src/math.ts" }],
  ["src/pad.ts", "left-pad-fixture", { kind: "package", name: "left-pad-fixture" }],
  ["src/pad.ts", "node:fs", { kind: "package", name: "node:fs" }],
  ["src/theme.ts", "./theme.css", { kind: "asset", file: "src/theme.css" }],
  ["src/theme.ts", "./colors.json", { kind: "asset", file: "src/colors.json" }],
  ["src/alerts.ts", "./notify", { kind: "own", file: "src/notify.ts" }],
  ["src/lib/leaderboard.ts", "../math", { kind: "own", file: "src/math.ts" }],
  ["src/math.ts", "./math.js", { kind: "own", file: "src/math.ts" }],
  ["src/math.ts", "./nope", { kind: "missing", specifier: "./nope" }],
  ["src/math.ts", "@scope/pkg/x", { kind: "package", name: "@scope/pkg" }],
  ["src/math.ts", "./outside", { kind: "package", name: OUTSIDE }],
];

describe("imports", () => {
  let copy: FixtureCopy;

  beforeEach(async () => {
    copy = await copyFixture();
  });

  afterEach(async () => {
    await copy.cleanup();
  });

  it("reads the tsconfig.json with its comment and trailing commas", async () => {
    const text = await fs.readFile(path.join(copy.root, "tsconfig.json"), "utf8");
    expect(text).toContain("//");
    expect(() => JSON.parse(text)).toThrow();
    const resolver = createResolver(copy.root);
    expect(resolver.hasTsconfig).toBe(true);
    expect(resolver.aliases).toEqual(["@/*"]);
    expect(resolver.notes).toEqual([]);
  });

  it.each(IMPORTS)("resolves %s importing %s", (from, specifier, expected) => {
    expect(createResolver(copy.root).resolve(from, specifier)).toEqual(expected);
  });

  it("resolves an @/ import to the repo's own file", () => {
    const resolver = createResolver(copy.root);
    expect(resolver.resolve("src/format.ts", "@/math")).toEqual({ kind: "own", file: "src/math.ts" });
  });

  it("treats bare and node: imports as packages with node_modules present", async () => {
    await expect(fs.stat(path.join(copy.root, "node_modules/left-pad-fixture"))).resolves.toBeTruthy();
    const resolver = createResolver(copy.root);
    expect(resolver.resolve("src/pad.ts", "left-pad-fixture")).toEqual({ kind: "package", name: "left-pad-fixture" });
    expect(resolver.resolve("src/pad.ts", "node:fs")).toEqual({ kind: "package", name: "node:fs" });
  });

  it("treats bare and node: imports as packages with node_modules deleted", async () => {
    await fs.rm(path.join(copy.root, "node_modules"), { recursive: true, force: true });
    const resolver = createResolver(copy.root);
    expect(resolver.resolve("src/pad.ts", "left-pad-fixture")).toEqual({ kind: "package", name: "left-pad-fixture" });
    expect(resolver.resolve("src/pad.ts", "node:fs")).toEqual({ kind: "package", name: "node:fs" });
  });

  it("treats CSS and JSON imports as assets", () => {
    const resolver = createResolver(copy.root);
    expect(resolver.resolve("src/theme.ts", "./theme.css")).toEqual({ kind: "asset", file: "src/theme.css" });
    expect(resolver.resolve("src/theme.ts", "./colors.json")).toEqual({ kind: "asset", file: "src/colors.json" });
  });

  it("names the symbolic link to the outside file a package outside the repo", async () => {
    expect((await fs.lstat(path.join(copy.root, "src/outside.ts"))).isSymbolicLink()).toBe(true);
    const resolver = createResolver(copy.root);
    expect(resolver.resolve("src/math.ts", "./outside")).toEqual({ kind: "package", name: "outside the repo" });
  });

  it("returns only repo relative files", async () => {
    const resolver = createResolver(copy.root);
    const realRoot = await fs.realpath(copy.root);
    const realOutside = await fs.realpath(copy.outside);
    const dirs = [copy.root, copy.outside, realRoot, realOutside];
    const tempNames = [path.basename(path.dirname(copy.root)), path.basename(copy.outside)];
    for (const [from, specifier] of IMPORTS) {
      const result = resolver.resolve(from, specifier);
      const text = JSON.stringify(result);
      for (const part of [...dirs, ...tempNames]) expect(text).not.toContain(part);
      if (result.kind === "own" || result.kind === "asset") {
        expect(path.isAbsolute(result.file)).toBe(false);
        expect(result.file.startsWith("..")).toBe(false);
      }
    }
  });

  it("treats only relative imports as own without a tsconfig.json", async () => {
    await fs.rm(path.join(copy.root, "tsconfig.json"));
    const resolver = createResolver(copy.root);
    expect(resolver.hasTsconfig).toBe(false);
    expect(resolver.aliases).toEqual([]);
    expect(resolver.resolve("src/format.ts", "@/math")).toEqual({ kind: "package", name: "@/math" });
    expect(resolver.resolve("src/alerts.ts", "./notify")).toEqual({ kind: "own", file: "src/notify.ts" });
    expect(resolver.resolve("src/lib/leaderboard.ts", "../math")).toEqual({ kind: "own", file: "src/math.ts" });
  });
});
