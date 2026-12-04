import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { decode } from "../src/engine/encode.ts";
import { bundleContext, bundleFunction, bundleRunFunctions } from "../tools/bundle.ts";
import type { BundleContext } from "../tools/bundle.ts";
import { createResolver } from "../tools/imports.ts";
import { runBundle } from "../tools/node-sandbox.ts";
import type { ParsedFile } from "../tools/parse.ts";
import { parseFiles } from "../tools/parse.ts";
import { decideTiers } from "../tools/tier.ts";
import type { Tier } from "../tools/tier.ts";
import { walk } from "../tools/walk.ts";
import { IGNORED_MARKER, OUTSIDE_MARKER, SKIPPED_MARKER, copyFixture } from "./fixture-copy.ts";
import type { FixtureCopy } from "./fixture-copy.ts";

// The markers inside the fixture's theme.css and colors.json.
const CSS_MARKER = "FIXTURE_CSS_CONTENT";
const JSON_MARKER = "FIXTURE_JSON_CONTENT";

const RUN_IDS = [
  "src/format.ts#label",
  "src/format.ts#total",
  "src/hidden.ts#double",
  "src/legacy.js#triple",
  "src/lib/leaderboard.ts#topScores",
  "src/math.ts#add",
  "src/math.ts#clamp",
  "src/pad.ts#shout",
  "src/theme.ts#accent",
];

type Analyzed = {
  copy: FixtureCopy;
  files: ParsedFile[];
  ctx: BundleContext;
  before: Map<string, Tier>;
  bundles: Map<string, string>;
  failed: string[];
  tiers: Map<string, Tier>;
};

// Builds the bundles on a fresh fixture copy the way the Analyzer will, then removes both
// temp folders. prepare edits the copy before the walk.
async function withBundles(
  check: (a: Analyzed) => Promise<void>,
  prepare?: (root: string) => Promise<void>,
): Promise<void> {
  const copy = await copyFixture();
  try {
    if (prepare) await prepare(copy.root);
    const walked = walk(copy.root);
    const { files } = parseFiles(copy.root, walked.files);
    const resolver = createResolver(copy.root);
    const before = decideTiers(files, resolver, walked.skipped);
    const ctx = bundleContext(resolver, files, walked.skipped);
    const { bundles, failed, tiers } = await bundleRunFunctions(ctx, files, before);
    await check({ copy, files, ctx, before, bundles, failed, tiers });
  } finally {
    await copy.cleanup();
  }
}

function bundleOf(bundles: Map<string, string>, id: string): string {
  const bundle = bundles.get(id);
  if (!bundle) throw new Error(`${id} has no bundle`);
  return bundle;
}

// Runs a bundle in QuickJS and returns the decoded result.
async function run(bundle: string, args: string): Promise<unknown> {
  const result = await runBundle({ bundle, args });
  expect(result).toMatchObject({ ok: true });
  if (!result.ok) throw new Error(result.message);
  return decode(result.value);
}

describe("bundleRunFunctions on the fixture", () => {
  it("bundles every run function and nothing else", () =>
    withBundles(async ({ bundles, failed, tiers, before }) => {
      expect([...bundles.keys()].sort()).toStrictEqual(RUN_IDS);
      expect(failed).toStrictEqual([]);
      expect(Object.fromEntries(tiers)).toStrictEqual(Object.fromEntries(before));
    }));

  it("runs bundles in QuickJS and each sets globalThis.__room to the function", () =>
    withBundles(async ({ bundles }) => {
      const cases: [string, string, unknown][] = [
        ["src/math.ts#add", "[2, 3]", 5],
        ["src/math.ts#clamp", "[12, 0, 10]", 10],
        ["src/lib/leaderboard.ts#topScores", "[[10, 9, 2]]", [9, 2, 10]],
        ["src/format.ts#total", "[[1, 2, 3]]", 6],
        ["src/format.ts#label", '["a", 2]', "a: 2"],
        ["src/hidden.ts#double", "[4]", 8],
        ["src/legacy.js#triple", "[4]", 12],
        ["src/pad.ts#shout", '["hi"]', "HI!"],
        ["src/theme.ts#accent", "[]", "#8ab4f8"],
      ];
      for (const [id, args, expected] of cases) {
        expect(await run(bundleOf(bundles, id), args), id).toStrictEqual(expected);
      }
    }));

  it("gives a package a stand-in that throws only when called", () =>
    withBundles(async ({ bundles, ctx, files }) => {
      expect(await run(bundleOf(bundles, "src/pad.ts#shout"), '["hi"]')).toBe("HI!");

      const pad = files.find((f) => f.file === "src/pad.ts");
      const padName = pad?.functions.find((fn) => fn.name === "padName");
      if (!padName) throw new Error("src/pad.ts#padName was not parsed");
      const bundled = await bundleFunction(ctx, "src/pad.ts", "padName", padName.exportName);
      if (!bundled.ok) throw new Error("padName did not bundle");

      const result = await runBundle({ bundle: bundled.bundle, args: '["ann"]' });
      expect(result).toMatchObject({ ok: false, kind: "error" });
      if (result.ok) return;
      expect(result.message).toContain("needs left-pad-fixture");
      for (const word of ["src", ".ts", ".js", "/", "\\", "node_modules"]) {
        expect(result.message).not.toContain(word);
      }
    }));

  it("leaves CSS and JSON out of the bundle and no path in any bundle", () =>
    withBundles(async ({ bundles, copy }) => {
      const accent = bundleOf(bundles, "src/theme.ts#accent");
      expect(accent).not.toContain(CSS_MARKER);
      expect(accent).not.toContain(JSON_MARKER);

      const paths = [copy.root, path.dirname(copy.root), copy.outside, os.tmpdir(), os.homedir()];
      const markers = [CSS_MARKER, JSON_MARKER, IGNORED_MARKER, OUTSIDE_MARKER, SKIPPED_MARKER];
      for (const [id, bundle] of bundles) {
        for (const text of [...paths, ...markers]) expect(bundle, id).not.toContain(text);
      }
    }));

  it("bundles changed function text from memory and leaves the file on disk alone", () =>
    withBundles(async ({ bundles, ctx, files, copy }) => {
      const cases: [string, string, string, string, string, unknown][] = [
        ["src/lib/leaderboard.ts", "topScores", ".sort()", ".sort((a, b) => a - b)", "[[10, 9, 2]]", [10, 9, 2]],
        ["src/hidden.ts", "double", "n * 2", "n * 3", "[4]", 12],
      ];
      for (const [file, name, from, to, args, expected] of cases) {
        const fn = files.find((f) => f.file === file)?.functions.find((x) => x.name === name);
        if (!fn) throw new Error(`${file}#${name} was not parsed`);
        const onDisk = await fs.readFile(path.join(copy.root, file), "utf8");
        const edit = { line: fn.line, code: fn.code, changed: fn.code.replace(from, to) };
        const bundled = await bundleFunction(ctx, file, name, fn.exportName, edit);
        if (!bundled.ok) throw new Error(`${name} did not bundle`);
        expect(await run(bundled.bundle, args), name).toStrictEqual(expected);
        expect(await fs.readFile(path.join(copy.root, file), "utf8")).toBe(onDisk);

        const wrongLine = await bundleFunction(ctx, file, name, fn.exportName, { ...edit, line: fn.line + 1 });
        expect(wrongLine).toStrictEqual({ ok: false });
      }
      const real = await bundleFunction(ctx, "src/lib/leaderboard.ts", "topScores", "topScores");
      if (!real.ok) throw new Error("topScores did not bundle");
      expect(real.bundle).toBe(bundleOf(bundles, "src/lib/leaderboard.ts#topScores"));
      expect(await run(real.bundle, "[[10, 9, 2]]")).toStrictEqual([9, 2, 10]);
    }));

  it("reads a function that cannot be bundled and still bundles the others", async () => {
    const write = vi.spyOn(process.stdout, "write");
    const log = vi.spyOn(console, "log");
    try {
      await withBundles(
        async ({ bundles, failed, tiers, before }) => {
          const broken = ["src/broken.ts#broken", "src/wrong-name.ts#useMissing"];
          expect(before.get(broken[0])).toStrictEqual({ tier: "run" });
          expect(before.get(broken[1])).toStrictEqual({ tier: "run" });
          expect([...failed].sort()).toStrictEqual(broken);
          for (const id of broken) {
            expect(tiers.get(id)).toStrictEqual({ tier: "read", why: "could not be bundled" });
          }
          expect([...bundles.keys()].sort()).toStrictEqual(RUN_IDS);
          for (const [id, tier] of before) if (!broken.includes(id)) expect(tiers.get(id), id).toStrictEqual(tier);
          expect(await run(bundleOf(bundles, "src/math.ts#add"), "[2, 3]")).toBe(5);
          expect(write).not.toHaveBeenCalled();
          expect(log).not.toHaveBeenCalled();
        },
        async (root) => {
          await fs.writeFile(
            path.join(root, "src/broken.ts"),
            "export function broken(n: number): number {\n  return n +;\n}\n",
          );
          await fs.writeFile(
            path.join(root, "src/wrong-name.ts"),
            'import { missing } from "./math";\n\nexport function useMissing(n: number): number {\n  return missing(n);\n}\n',
          );
        },
      );
    } finally {
      write.mockRestore();
      log.mockRestore();
    }
  });
});
