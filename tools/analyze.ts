// The Analyzer's entry point: node tools/analyze.ts <repo folder> --out <path>.
// Reads the analyzed repo as text and bundles it. Writes only the pack at --out.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { RoomPack } from "../src/engine/types.ts";
import { bundleContext, bundleRunFunctions } from "./bundle.ts";
import { createResolver } from "./imports.ts";
import { PackError, buildPack, readPreparedInputs, repoNameOf, writePack } from "./pack.ts";
import type { ParsedFile } from "./parse.ts";
import { parseFiles } from "./parse.ts";
import { decideTiers, roomId } from "./tier.ts";
import { walk } from "./walk.ts";

export type Counts = {
  filesRead: number;
  functionsFound: number; // every function with a body, nested ones included
  topLevel: number;
  run: number;
  read: number;
  runLong: number; // run functions whose code has 4 or more lines
  reasons: [string, number][]; // read reasons, most common first
};

export type AnalyzeResult = { pack: RoomPack; counts: Counts; summary: string };

const USAGE = "Usage: node tools/analyze.ts <repo folder> --out <path>";
const MAX_REASONS = 3;

// For each top-level function, the other top-level functions that call its name
// with a plain call. Same names in different files count together.
export function countUsedBy(files: ParsedFile[]): Map<string, number> {
  const callers = new Map<string, Set<string>>();
  for (const f of files) {
    for (const fn of f.functions) {
      const id = roomId(f.file, fn.name);
      for (const call of fn.calls) {
        if (call.kind !== "plain") continue;
        let set = callers.get(call.name);
        if (!set) callers.set(call.name, (set = new Set()));
        set.add(id);
      }
    }
  }
  const usedBy = new Map<string, number>();
  for (const f of files) {
    for (const fn of f.functions) {
      const id = roomId(f.file, fn.name);
      const set = callers.get(fn.name) ?? new Set();
      usedBy.set(id, set.size - (set.has(id) ? 1 : 0));
    }
  }
  return usedBy;
}

export function countsOf(pack: RoomPack, filesRead: number, functionsFound: number): Counts {
  const run = pack.rooms.filter((r) => r.tier === "run");
  const tally = new Map<string, number>();
  for (const r of pack.rooms) {
    if (r.tier === "read") tally.set(r.why ?? "", (tally.get(r.why ?? "") ?? 0) + 1);
  }
  const reasons = [...tally].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return {
    filesRead,
    functionsFound,
    topLevel: pack.rooms.length,
    run: run.length,
    read: pack.rooms.length - run.length,
    runLong: run.filter((r) => r.code.split("\n").length >= 4).length,
    reasons,
  };
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function summaryLine(c: Counts): string {
  const top = c.reasons.slice(0, MAX_REASONS).map(([why, n]) => `${why} (${n})`);
  return [
    `Read ${plural(c.filesRead, "file", "files")}.`,
    `Found ${plural(c.functionsFound, "function", "functions")} (${c.topLevel} top level):`,
    `${c.run} run, ${c.read} read, ${plural(c.runLong, "run function", "run functions")} with 4 or more lines.`,
    `Top read reasons: ${top.length > 0 ? top.join(", ") : "none"}.`,
  ].join(" ");
}

function checkFolder(repoPath: string): void {
  const stat = fs.statSync(repoPath, { throwIfNoEntry: false });
  if (!stat) throw new PackError(`${repoPath} does not exist.`);
  if (!stat.isDirectory()) throw new PackError(`${repoPath} is not a folder.`);
}

export async function analyze(repoPath: string, outPath: string): Promise<AnalyzeResult> {
  checkFolder(repoPath);
  const prepared = readPreparedInputs(repoNameOf(repoPath));
  const { files: listed, skipped } = walk(repoPath);
  const resolver = createResolver(repoPath);
  for (const note of resolver.notes) console.error(`Ignored a tsconfig.json problem: ${note}`);
  const { files, functionsFound } = parseFiles(resolver.root, listed);
  const firstTiers = decideTiers(files, resolver, skipped);
  const ctx = bundleContext(resolver, files, skipped);
  const { bundles, failed, tiers } = await bundleRunFunctions(ctx, files, firstTiers);
  for (const id of failed) console.error(`Could not bundle ${id}.`);
  const pack = buildPack({ repoPath, files, tiers, bundles, usedBy: countUsedBy(files), prepared });
  writePack(outPath, pack, repoPath);
  const counts = countsOf(pack, listed.length, functionsFound);
  return { pack, counts, summary: summaryLine(counts) };
}

function fail(message: string, usage = false): never {
  console.error(message);
  if (usage) console.error(USAGE);
  process.exit(1);
}

async function main(): Promise<void> {
  let repo: string | undefined;
  let out: string | undefined;
  try {
    const args = parseArgs({ options: { out: { type: "string" } }, allowPositionals: true });
    if (args.positionals.length > 1) fail("Give one repo folder.", true);
    repo = args.positionals[0];
    out = args.values.out;
  } catch {
    fail("Those options could not be read.", true);
  }
  if (!repo) fail("Give the repo folder to analyze.", true);
  if (!out) fail("Give the pack's path with --out.", true);
  try {
    const { summary } = await analyze(repo, out);
    console.log(summary);
  } catch (error) {
    if (error instanceof PackError) fail(error.message);
    fail("The Analyzer stopped with an unexpected error.");
  }
}

const self = process.argv[1] ? fs.realpathSync(process.argv[1]) : "";
if (self === fs.realpathSync(fileURLToPath(import.meta.url))) await main();
