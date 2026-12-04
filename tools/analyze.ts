// The Analyzer's entry point: node tools/analyze.ts <repo folder> --out <path>.
// Reads the analyzed repo as text and bundles it. Writes only the pack at --out.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { QuickJSWASMModule } from "quickjs-emscripten-core";
import type { Ghost, Room, RoomPack } from "../src/engine/types.ts";
import { bundleContext, bundleFunction, bundleRunFunctions } from "./bundle.ts";
import type { BundleContext } from "./bundle.ts";
import { plantDefense, planterSteps } from "./defense.ts";
import { applySplice, ghostsFor } from "./ghosts.ts";
import { createResolver } from "./imports.ts";
import { proveRoom } from "./inputs.ts";
import { forgetQuickJS, loadQuickJS } from "./node-sandbox.ts";
import { PackError, buildPack, provenRoom, readPreparedInputs, repoNameOf, writePack } from "./pack.ts";
import type { ParsedFile } from "./parse.ts";
import { parseFiles } from "./parse.ts";
import { decideTiers, roomId } from "./tier.ts";
import type { Tier } from "./tier.ts";
import { walk } from "./walk.ts";

export type Counts = {
  filesRead: number;
  functionsFound: number; // every function with a body, nested ones included
  topLevel: number;
  run: number;
  read: number;
  runLong: number; // run functions whose code has 4 or more lines
  reasons: [string, number][]; // read reasons, most common first
  ghostsProven: number; // the ghosts left in the rooms
  ghostsDropped: number; // the ghosts found minus the ghosts proven
  loadSeconds: number; // loading QuickJS, reloads included
  runs: number; // sandbox runs while proving
  runSeconds: number; // the seconds those runs took
};

// What the proof step reports. ghostsFound: one per rule that applies, before any drop.
export type ProofStats = { ghostsFound: number; loadSeconds: number; runs: number; runSeconds: number };

// ghostsFound: the ghosts the rules found, one per rule that applies, before any drop.
export type AnalyzeResult = { pack: RoomPack; counts: Counts; summary: string; ghostsFound: number };

// The pack before proving: run rooms hold only their prepared inputs and every ghost that built.
export type Draft = {
  pack: RoomPack;
  filesRead: number;
  functionsFound: number;
  ghostsFound: number;
  files: ParsedFile[];
  ctx: BundleContext;
};

export type GhostsResult = { ghosts: Map<string, Ghost[]>; found: number };

const USAGE = "Usage: node tools/analyze.ts <repo folder> --out <path>";
export const UNEXPECTED = "The Analyzer stopped with an unexpected error.";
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

export function countsOf(pack: RoomPack, filesRead: number, functionsFound: number, proof: ProofStats): Counts {
  const run = pack.rooms.filter((r) => r.tier === "run");
  const proven = pack.rooms.reduce((n, r) => n + r.ghosts.length, 0);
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
    ghostsProven: proven,
    ghostsDropped: proof.ghostsFound - proven,
    loadSeconds: proof.loadSeconds,
    runs: proof.runs,
    runSeconds: proof.runSeconds,
  };
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function seconds(s: number): string {
  return `${s.toFixed(3)} seconds`;
}

export function summaryLine(c: Counts): string {
  const top = c.reasons.slice(0, MAX_REASONS).map(([why, n]) => `${why} (${n})`);
  return [
    `Read ${plural(c.filesRead, "file", "files")}.`,
    `Found ${plural(c.functionsFound, "function", "functions")} (${c.topLevel} top level):`,
    `${c.run} run, ${c.read} read, ${plural(c.runLong, "run function", "run functions")} with 4 or more lines.`,
    `Top read reasons: ${top.length > 0 ? top.join(", ") : "none"}.`,
    `Proved ${plural(c.ghostsProven, "ghost", "ghosts")} and dropped ${c.ghostsDropped}.`,
    `Loaded QuickJS in ${seconds(c.loadSeconds)}.`,
    `Ran the sandbox ${plural(c.runs, "time", "times")} in ${seconds(c.runSeconds)}.`,
  ].join(" ");
}

// One Ghost per rule that applies to each run function, in RULES order. Ghost.line comes
// from the splice. A ghost whose splice does not fit or whose bundle fails to build is left out.
export async function buildGhosts(ctx: BundleContext, files: ParsedFile[], tiers: Map<string, Tier>): Promise<GhostsResult> {
  const ghosts = new Map<string, Ghost[]>();
  let found = 0;
  for (const f of files) {
    for (const fn of f.functions) {
      const id = roomId(f.file, fn.name);
      if (tiers.get(id)?.tier !== "run") continue;
      const list: Ghost[] = [];
      for (const { id: rule, splice } of ghostsFor(fn.node, f.sourceFile)) {
        found++;
        let changed: string;
        try {
          changed = applySplice(fn.code, fn.line, splice);
        } catch {
          console.error(`Could not build the ${rule} ghost of ${id}.`);
          continue;
        }
        const edit = { line: fn.line, code: fn.code, changed };
        const result = await bundleFunction(ctx, f.file, fn.name, fn.exportName, edit);
        if (!result.ok) {
          console.error(`Could not build the ${rule} ghost of ${id}.`);
          continue;
        }
        list.push({ rule, line: splice.line, before: splice.before, after: splice.after, bundle: result.bundle });
      }
      ghosts.set(id, list);
    }
  }
  return { ghosts, found };
}

function checkFolder(repoPath: string): void {
  const stat = fs.statSync(repoPath, { throwIfNoEntry: false });
  if (!stat) throw new PackError(`${repoPath} does not exist.`);
  if (!stat.isDirectory()) throw new PackError(`${repoPath} is not a folder.`);
}

// Every step before proving. Reads the repo and writes nothing.
export async function draftPack(repoPath: string): Promise<Draft> {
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
  const { ghosts, found } = await buildGhosts(ctx, files, tiers);
  const pack = buildPack({ repoPath, files, tiers, bundles, ghosts, usedBy: countUsedBy(files), prepared });
  return { pack, filesRead: listed.length, functionsFound, ghostsFound: found, files, ctx };
}

async function timedLoad(): Promise<{ quickjs: QuickJSWASMModule; seconds: number }> {
  const started = performance.now();
  const quickjs = await loadQuickJS();
  return { quickjs, seconds: (performance.now() - started) / 1000 };
}

// Proves each run room with its prepared inputs inside one QuickJS. A host failure breaks
// that QuickJS: the room keeps its prepared inputs with no outputs and no ghosts, as in the
// first slice, and the next room gets a fresh QuickJS.
export async function proveRooms(rooms: Room[]): Promise<{ rooms: Room[]; stats: Omit<ProofStats, "ghostsFound"> }> {
  let loaded = await timedLoad();
  const stats = { loadSeconds: loaded.seconds, runs: 0, runSeconds: 0 };
  const out: Room[] = [];
  for (const room of rooms) {
    if (room.tier !== "run") {
      out.push(room);
      continue;
    }
    try {
      const proof = proveRoom(loaded.quickjs, room, room.inputs);
      stats.runs += proof.runs;
      stats.runSeconds += proof.runSeconds;
      out.push(provenRoom(room, proof));
    } catch {
      console.error(`QuickJS stopped while proving ${room.id}. It keeps its prepared inputs and no ghosts.`);
      out.push({ ...room, ghosts: [] });
      forgetQuickJS();
      loaded = await timedLoad();
      stats.loadSeconds += loaded.seconds;
    }
  }
  return { rooms: out, stats };
}

export async function analyze(repoPath: string, outPath: string): Promise<AnalyzeResult> {
  const draft = await draftPack(repoPath);
  const { rooms, stats } = await proveRooms(draft.pack.rooms);
  const defenseBugs = await plantDefense(rooms, planterSteps(draft.ctx, draft.files));
  const pack: RoomPack = { ...draft.pack, rooms, defenseBugs };
  writePack(outPath, pack, repoPath);
  const counts = countsOf(pack, draft.filesRead, draft.functionsFound, { ...stats, ghostsFound: draft.ghostsFound });
  return { pack, counts, summary: summaryLine(counts), ghostsFound: draft.ghostsFound };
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
    fail(UNEXPECTED);
  }
}

const self = process.argv[1] ? fs.realpathSync(process.argv[1]) : "";
if (self === fs.realpathSync(fileURLToPath(import.meta.url))) await main();
