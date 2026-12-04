// The Examples_Builder: node tools/examples.ts (npm run build:examples).
// Analyzes ../crosscheck-demo and writes public/examples/crosscheck.json with only the kept functions.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Room, RoomPack } from "../src/engine/types.ts";
import { draftPack, proveRooms } from "./analyze.ts";
import { plantDefense, planterSteps } from "./defense.ts";
import { PackError, readPreparedInputs, repoNameOf, writePack } from "./pack.ts";

export const REPO = "../crosscheck-demo";
export const OUT = "public/examples/crosscheck.json";
export const KEEP_EXTRA = "src/lib/leaderboard.ts#topScores";
const UNEXPECTED = "build:examples stopped with an unexpected error.";

// This repo's folder. REPO and OUT resolve against it, not against the working folder.
const ROOT = fileURLToPath(new URL("../", import.meta.url));

type Built = { ok: true; pack: RoomPack } | { ok: false; message: string };

// The Start here ids in file order, then KEEP_EXTRA, each once.
function keepList(repoName: string): string[] {
  const prepared = readPreparedInputs(repoName);
  return [...new Set([...(prepared?.startHere ?? []), KEEP_EXTRA])];
}

async function build(repoPath: string, outPath: string): Promise<Built> {
  const draft = await draftPack(repoPath);
  const { rooms } = await proveRooms(draft.pack.rooms);
  const repo = repoNameOf(repoPath);
  const byId = new Map(rooms.map((r) => [r.id, r]));
  const ids = keepList(repo);
  const missing = ids.filter((id) => !byId.has(id));
  if (missing.length > 0) {
    return { ok: false, message: missing.map((id) => `Not found in ${repo}: ${id}`).join("\n") };
  }
  const kept = ids.map((id) => byId.get(id) as Room);
  const defenseBugs = await plantDefense(kept, planterSteps(draft.ctx, draft.files));
  const pack: RoomPack = { ...draft.pack, repo, rooms: kept, defenseBugs };
  writePack(outPath, pack, repoPath);
  return { ok: true, pack };
}

// A PackError names the repo by the path it was given. Show it relative to the working folder.
function shown(message: string, repoPath: string): string {
  return message.split(repoPath).join(path.relative(process.cwd(), repoPath) || ".");
}

// Prints the reason and exits with 1 on any failure. Writes the pack only when every kept id is found.
export async function buildExamples(
  repoPath: string = path.resolve(ROOT, REPO),
  outPath: string = path.resolve(ROOT, OUT),
): Promise<void> {
  let problem: string;
  try {
    const result = await build(repoPath, outPath);
    if (result.ok) {
      const { rooms, defenseBugs = [] } = result.pack;
      const bugs = `${defenseBugs.length} planted ${defenseBugs.length === 1 ? "bug" : "bugs"}`;
      console.log(`Wrote ${path.basename(outPath)} with ${rooms.length} functions and ${bugs}.`);
      return;
    }
    problem = result.message;
  } catch (error) {
    problem = error instanceof PackError ? shown(error.message, repoPath) : UNEXPECTED;
  }
  console.error(problem);
  process.exit(1);
}

const self = process.argv[1] ? fs.realpathSync(process.argv[1]) : "";
if (self === fs.realpathSync(fileURLToPath(import.meta.url))) await buildExamples();
