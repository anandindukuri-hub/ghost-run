import fs from "node:fs";
import { decode } from "../src/engine/encode.ts";
import type { Attempt } from "../src/engine/fit.ts";
import type { RoomPack, RuleId } from "../src/engine/types.ts";
import { assertNoPrivatePaths } from "./pack.ts";
import { planWrites, writePlanned } from "./safe-write.ts";

// root is the Real path of the Analyzed_Repo. repoName is its folder name, never a path.
export type StateContext = { root: string; repoName: string; pack: RoomPack };
export type RoomEntry = { attempts: Attempt[]; ghosts: RuleId[]; beaten: RuleId[] };
export type StateHandled = { status: number; body: { ok: true } | { error: string } };

export const STATE_PATH = ".ghost-run/state.json";

const NOFOLLOW = fs.constants.O_NOFOLLOW ?? 0;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function decodes(text: unknown): text is string {
  if (typeof text !== "string") return false;
  try {
    decode(text);
    return true;
  } catch {
    return false;
  }
}

// Checks a posted body against the pack (Requirement 9.6). Returns the entry to store or null.
export function validState(pack: RoomPack, body: unknown): { roomId: string; entry: RoomEntry } | null {
  if (!isRecord(body)) return null;
  const { roomId, attempts, ghosts, beaten } = body;
  if (typeof roomId !== "string") return null;
  if (!Array.isArray(attempts) || !Array.isArray(ghosts) || !Array.isArray(beaten)) return null;
  const room = pack.rooms.find((r) => r.id === roomId);
  if (room === undefined) return null;
  const rules = new Set<string>(room.ghosts.map((g) => g.rule));
  const kept: Attempt[] = [];
  for (const a of attempts) {
    if (!isRecord(a)) return null;
    const { index, answer, real } = a;
    if (typeof index !== "number" || !Number.isInteger(index)) return null;
    if (index < 0 || index >= room.inputs.length) return null;
    if (!decodes(answer) || !decodes(real)) return null;
    if (!Array.isArray(a.ghosts) || a.ghosts.length !== room.ghosts.length) return null;
    const results: (string | null)[] = [];
    for (const g of a.ghosts) {
      if (g !== null && typeof g !== "string") return null;
      results.push(g);
    }
    kept.push({ index, answer, real, ghosts: results });
  }
  const ruleList = (list: unknown[]): RuleId[] | null =>
    list.every((r) => typeof r === "string" && rules.has(r)) ? (list as RuleId[]) : null;
  const named = ruleList(ghosts);
  const won = ruleList(beaten);
  if (named === null || won === null) return null;
  return { roomId, entry: { attempts: kept, ghosts: [...named], beaten: [...won] } };
}

// The old entries when the old text has the State_File shape, else null.
function oldEntries(oldText: string | null): Map<string, RoomEntry> | null {
  if (oldText === null) return null;
  let state: unknown;
  try {
    state = JSON.parse(oldText);
  } catch {
    return null;
  }
  if (!isRecord(state) || typeof state.repo !== "string" || !isRecord(state.rooms)) return null;
  const entries = new Map<string, RoomEntry>();
  for (const key of Object.keys(state.rooms)) {
    const value = state.rooms[key];
    if (!isRecord(value)) return null;
    const { attempts, ghosts, beaten } = value;
    if (!Array.isArray(attempts) || !Array.isArray(ghosts) || !Array.isArray(beaten)) return null;
    entries.set(key, { attempts, ghosts, beaten });
  }
  return entries;
}

// The new State_File text. Keeps the other entries when the old text has the shape (9.4, 9.5).
export function mergeState(oldText: string | null, repoName: string, roomId: string, entry: RoomEntry): string {
  const entries = oldEntries(oldText) ?? new Map<string, RoomEntry>();
  entries.set(roomId, entry);
  // Object.fromEntries defines own properties, so a room id "__proto__" stays a plain key.
  const state = { repo: repoName, rooms: Object.fromEntries(entries) };
  return JSON.stringify(state, null, 2) + "\n";
}

function readOld(target: string): string | null {
  let fd: number;
  try {
    fd = fs.openSync(target, fs.constants.O_RDONLY | NOFOLLOW);
  } catch {
    return null;
  }
  try {
    return fs.readFileSync(fd, "utf8");
  } catch {
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

// POST /api/state. Every step is a sync call, so two posts never mix up the file.
export function handleState(ctx: StateContext, body: unknown): StateHandled {
  const valid = validState(ctx.pack, body);
  if (valid === null) return { status: 400, body: { error: "The state is not valid." } };
  const plan = planWrites(ctx.root, [STATE_PATH]);
  if (!plan.ok) return { status: 400, body: { error: "The state file cannot be written there." } };
  const file = plan.files[0];
  const oldText = file.exists ? readOld(file.target) : null;
  const text = mergeState(oldText, ctx.repoName, valid.roomId, valid.entry);
  try {
    assertNoPrivatePaths(text, ctx.root);
  } catch {
    return { status: 400, body: { error: "The state would hold a private path, so it was not saved." } };
  }
  const result = writePlanned(plan.files, [text]);
  if (!result.ok) return { status: 500, body: { error: "Could not save the state." } };
  return { status: 200, body: { ok: true } };
}
