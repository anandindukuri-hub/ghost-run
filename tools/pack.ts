// Builds the room pack from the Analyzer's steps and writes it to the --out path.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Ghost, Room, RoomPack } from "../src/engine/types.ts";
import type { InputResult } from "./inputs.ts";
import type { ParsedFunction } from "./parse.ts";
import type { Tier } from "./tier.ts";
import { roomId } from "./tier.ts";

// This repo's examples/inputs folder. Never the analyzed repo's.
const INPUTS_DIR = fileURLToPath(new URL("../examples/inputs/", import.meta.url));

// A plain message for the user. The entry point prints it and exits with 1.
export class PackError extends Error {}

export type Prepared = { startHere: string[]; inputs: Record<string, string[]> };

export type PackFunction = Pick<ParsedFunction, "name" | "line" | "code" | "params" | "returns" | "planted">;
export type PackFile = { file: string; functions: PackFunction[] }; // a ParsedFile fits

export type PackInput = {
  repoPath: string; // the analyzed repo as given; only its folder name is written
  files: PackFile[]; // in file order
  tiers: Map<string, Tier>; // by room id, after bundle failures
  bundles: Map<string, string>; // by room id, run rooms only
  ghosts: Map<string, Ghost[]>; // by room id, run rooms only, in RULES order
  usedBy: Map<string, number>; // by room id
  prepared: Prepared | null;
};

export function repoNameOf(repoPath: string): string {
  return path.basename(path.resolve(repoPath));
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === "string");
}

// Checks the inputs file's shape. Returns the problem in plain words, or null.
function problemOf(data: unknown): string | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "it must be an object";
  const { startHere, inputs } = data as { startHere?: unknown; inputs?: unknown };
  if (startHere !== undefined && !isStringArray(startHere)) return "startHere must be a list of function ids";
  if (!inputs || typeof inputs !== "object" || Array.isArray(inputs)) return "inputs must be an object";
  for (const [id, list] of Object.entries(inputs)) {
    if (!isStringArray(list)) return `inputs for ${id} must be a list of strings`;
  }
  return null;
}

// Reads examples/inputs/<repoName>.json. Returns null when it does not exist.
export function readPreparedInputs(repoName: string, dir: string = INPUTS_DIR): Prepared | null {
  if (!repoName) return null;
  const label = `examples/inputs/${repoName}.json`;
  let text: string;
  try {
    text = fs.readFileSync(path.join(dir, `${repoName}.json`), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw new PackError(`Could not read ${label}.`);
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new PackError(`${label} is not valid JSON.`);
  }
  const problem = problemOf(data);
  if (problem) throw new PackError(`${label} is not valid: ${problem}.`);
  const { startHere, inputs } = data as { startHere?: string[]; inputs: Record<string, string[]> };
  return { startHere: startHere ?? [], inputs };
}

function roomOf(file: string, fn: PackFunction, input: PackInput): Room {
  const id = roomId(file, fn.name);
  const tier = input.tiers.get(id);
  if (!tier) throw new Error(`No tier for ${id}.`);
  const bundle = input.bundles.get(id);
  if (tier.tier === "run" && bundle === undefined) throw new Error(`No bundle for ${id}.`);
  const prepared = input.prepared?.inputs;
  return {
    id,
    file,
    name: fn.name,
    line: fn.line,
    code: fn.code,
    tier: tier.tier,
    ...(tier.tier === "read" ? { why: tier.why } : {}),
    usedBy: input.usedBy.get(id) ?? 0,
    params: fn.params.map((p) => ({ name: p.name, type: p.type })),
    returns: fn.returns,
    ...(tier.tier === "run" ? { bundle } : {}),
    inputs: prepared && Object.hasOwn(prepared, id) ? [...prepared[id]] : [],
    ghosts: tier.tier === "run" ? [...(input.ghosts.get(id) ?? [])] : [],
    ...(fn.planted ? { planted: true } : {}),
    ...(input.prepared?.startHere.includes(id) ? { startHere: true } : {}),
  };
}

// The room after proveRoom: its final tier, the kept inputs, the real outputs and the ghosts
// that stayed, each with its outputs. A room set to read keeps no bundle, outputs or ghosts.
export function provenRoom(room: Room, proof: InputResult): Room {
  if (proof.tier === "run") {
    return { ...room, inputs: [...proof.inputs], outputs: [...proof.outputs], ghosts: proof.ghosts };
  }
  const { bundle: _bundle, outputs: _outputs, ...rest } = room;
  return { ...rest, tier: "read", why: proof.why, inputs: [...proof.inputs], ghosts: [] };
}

// Rooms in file order, then function order. Prepared ids with no room are ignored with one line each.
export function buildPack(input: PackInput): RoomPack {
  const rooms = input.files.flatMap((f) => f.functions.map((fn) => roomOf(f.file, fn, input)));
  const ids = new Set(rooms.map((r) => r.id));
  const named = [...Object.keys(input.prepared?.inputs ?? {}), ...(input.prepared?.startHere ?? [])];
  for (const id of new Set(named)) {
    if (!ids.has(id)) console.error(`Prepared inputs name a function that was not found: ${id}`);
  }
  return { repo: repoNameOf(input.repoPath), generatedAt: new Date().toISOString(), rooms };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function realOrSelf(p: string): string {
  try {
    return fs.realpathSync(p);
  } catch {
    return p;
  }
}

// Throws when the pack text holds the repo root, the home folder or the user name as a path part.
export function assertNoPrivatePaths(text: string, repoPath: string): void {
  const roots = [path.resolve(repoPath), realOrSelf(path.resolve(repoPath)), os.homedir(), realOrSelf(os.homedir())];
  for (const root of roots) {
    const p = root.replace(/[\\/]+$/, "");
    if (!p || p === path.parse(root).root.replace(/[\\/]+$/, "")) continue;
    for (const spelling of new Set([p, JSON.stringify(p).slice(1, -1)])) {
      if (new RegExp(`${escapeRegExp(spelling)}(?![\\w.-])`).test(text)) {
        throw new PackError("The pack would hold an absolute path, so it was not written.");
      }
    }
  }
  let user = "";
  try {
    user = os.userInfo().username;
  } catch {
    // No user name to check for.
  }
  if (user && new RegExp(`[\\\\/](Users|home)[\\\\/]+${escapeRegExp(user)}(?![\\w.-])`, "i").test(text)) {
    throw new PackError("The pack would hold a user name, so it was not written.");
  }
}

// The real path of p, following the part of it that exists.
function realTarget(p: string): string {
  const missing: string[] = [];
  let at = path.resolve(p);
  while (!fs.existsSync(at)) {
    const parent = path.dirname(at);
    if (parent === at) break;
    missing.unshift(path.basename(at));
    at = parent;
  }
  return path.join(realOrSelf(at), ...missing);
}

function isInside(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  const up = rel === ".." || rel.startsWith(`..${path.sep}`);
  return !up && !path.isAbsolute(rel);
}

// Writes the pack as JSON to outPath. Refuses a path inside the analyzed repo.
export function writePack(outPath: string, pack: RoomPack, repoPath: string): void {
  if (isInside(realTarget(outPath), realOrSelf(path.resolve(repoPath)))) {
    throw new PackError("The pack cannot be written inside the analyzed repo. Pick an --out path outside it.");
  }
  const text = JSON.stringify(pack, null, 2) + "\n";
  assertNoPrivatePaths(text, repoPath);
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(outPath, text);
}
