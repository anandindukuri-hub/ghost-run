// POST /api/flip: checks the request, builds the two texts and previews or writes them.
import fs from "node:fs";
import path from "node:path";
import { decode } from "../src/engine/encode.ts";
import { buildFlip, handoffPath, isIdentifier, splitInputs, testPath } from "../src/engine/flip.ts";
import type { FlipReply, Split } from "../src/engine/flip.ts";
import type { Ghost, Room, RoomPack } from "../src/engine/types.ts";
import { readTypedAnswer } from "./node-sandbox.ts";
import { assertNoPrivatePaths } from "./pack.ts";
import { parseFile } from "./parse.ts";
import { planWrites, writePlanned } from "./safe-write.ts";

// root is the Real path of the Analyzed_Repo. repoName is its folder name, never a path.
export type FlipContext = { root: string; repoName: string; pack: RoomPack };
// handleState's result fits this type too, so the server sends both the same way.
export type Handled = {
  status: number;
  body: FlipReply | { ok: true } | { error: string; written?: string[] };
};

export const INSTALL_LINE = "npm install --save-dev vitest";

export function notExportedMessage(room: Room): string {
  return `This test needs ${room.name} exported from ${room.file}.`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function listsVitest(deps: unknown): boolean {
  return isRecord(deps) && Object.hasOwn(deps, "vitest");
}

// True when <root>/package.json lists vitest in dependencies or devDependencies.
// A missing or unreadable package.json counts as no vitest.
export function hasVitest(root: string): boolean {
  let pkg: unknown;
  try {
    pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  } catch {
    return false;
  }
  if (!isRecord(pkg)) return false;
  return listsVitest(pkg.dependencies) || listsVitest(pkg.devDependencies);
}

// True when the function's file exports it under its own name. Read with
// ts.createSourceFile through parseFile, no type checking. A file that cannot be read is false.
export function isExported(root: string, room: Room): boolean {
  let text: string;
  try {
    text = fs.readFileSync(path.join(root, room.file), "utf8");
  } catch {
    return false;
  }
  try {
    const parsed = parseFile(room.file, text);
    return parsed.functions.some((fn) => fn.name === room.name && fn.exportName === room.name);
  } catch {
    return false;
  }
}

type Checked = { room: Room; ghost: Ghost; answers: Map<number, unknown>; write: boolean };

function fail(status: number, error: string, written?: string[]): Handled {
  return { status, body: written === undefined ? { error } : { error, written } };
}

// Step 1: the request shape and Requirement 11.6. Returns null when anything is off.
function checkShape(pack: RoomPack, body: unknown): Checked | null {
  if (!isRecord(body)) return null;
  const { roomId, rule, answers, write } = body;
  if (typeof roomId !== "string" || typeof rule !== "string" || typeof write !== "boolean") return null;
  if (!Array.isArray(answers)) return null;
  const room = pack.rooms.find((r) => r.id === roomId);
  if (room === undefined || room.tier !== "run" || !Array.isArray(room.outputs)) return null;
  const ghost = room.ghosts.find((g) => g.rule === rule);
  if (ghost === undefined || !Array.isArray(ghost.outputs)) return null;
  const decoded = new Map<number, unknown>();
  for (const item of answers) {
    if (!isRecord(item)) return null;
    const { index, answer } = item;
    if (typeof index !== "number" || !Number.isInteger(index)) return null;
    if (index < 0 || index >= room.inputs.length || decoded.has(index)) return null;
    if (typeof answer !== "string") return null;
    try {
      decoded.set(index, decode(answer));
    } catch {
      return null;
    }
  }
  return { room, ghost, answers: decoded, write };
}

// Step 3 (design Decision 11): Room.file is plain repo relative parts whose Real path is inside root.
function fileInsideRepo(root: string, file: string): boolean {
  const parts = file.split("/");
  if (parts.some((p) => p === "" || p === "." || p === ".." || /[\\:\0]/.test(p))) return false;
  try {
    const real = fs.realpathSync(path.join(root, ...parts));
    return real.startsWith(root + path.sep);
  } catch {
    return false;
  }
}

// Step 6: each needed input literal read inside QuickJS into its argument array.
async function readArgs(room: Room, split: Split): Promise<Map<number, unknown[]> | null> {
  const args = new Map<number, unknown[]>();
  for (const index of [...split.matched, ...split.unchanged]) {
    try {
      const read = await readTypedAnswer(room.inputs[index]);
      if (!read.ok) return null;
      const value = decode(read.value);
      if (!Array.isArray(value)) return null;
      args.set(index, value);
    } catch {
      return null;
    }
  }
  return args;
}

// The checks run in the order of design Decision 3 for both write: false and write: true.
// The first check that fails decides the response. Error bodies name no path.
export async function handleFlip(ctx: FlipContext, body: unknown): Promise<Handled> {
  const checked = checkShape(ctx.pack, body);
  if (checked === null) return fail(400, "The flip request is not valid.");
  const { room, ghost, answers, write } = checked;
  if (!isIdentifier(room.name)) return fail(400, "This function's name cannot name a test file.");
  if (!fileInsideRepo(ctx.root, room.file)) return fail(400, "The function's file is not inside the repo.");

  let split: Split;
  try {
    split = splitInputs(room, ghost, answers);
  } catch {
    return fail(500, "Ghost Run could not read its own stored results.", []);
  }
  if (split.matched.length === 0) return fail(400, "None of your answers match this ghost.");

  if (!hasVitest(ctx.root)) return { status: 200, body: { files: [], written: [], install: INSTALL_LINE } };

  const args = await readArgs(room, split);
  if (args === null) return fail(500, "Ghost Run could not read its own stored inputs.", []);
  let texts: ReturnType<typeof buildFlip>;
  try {
    texts = buildFlip({ room, ghost, answers, args, split });
  } catch {
    return fail(500, "Ghost Run could not read its own stored results.", []);
  }
  if (!texts.ok) return { status: 200, body: { files: [], written: [], message: texts.message } };

  const exported = isExported(ctx.root, room);
  const message = exported ? undefined : notExportedMessage(room);
  const rels = exported ? [testPath(room.name), handoffPath(room.name)] : [handoffPath(room.name)];
  const fileTexts = exported ? [texts.test, texts.handoff] : [texts.handoff];

  const plan = planWrites(ctx.root, rels);
  if (!plan.ok) return fail(400, "Ghost Run can only write in tests/ghost-run and .ghost-run.");

  const extra = message === undefined ? {} : { message };
  const reply: FlipReply = write
    ? { files: [], written: [], ...extra }
    : {
        files: plan.files.map((f, i) => ({ path: f.rel, text: fileTexts[i], exists: f.exists })),
        written: [],
        ...extra,
      };
  try {
    for (const text of fileTexts) assertNoPrivatePaths(text, ctx.root);
    assertNoPrivatePaths(JSON.stringify(reply), ctx.root);
  } catch {
    return fail(400, "The files would hold a private path, so nothing was written.");
  }
  if (!write) return { status: 200, body: reply };

  const result = writePlanned(plan.files, fileTexts);
  if (!result.ok) return fail(500, "Could not write the files.", result.written);
  return { status: 200, body: { ...reply, written: result.written } };
}
