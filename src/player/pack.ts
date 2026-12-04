// Loads a room pack from /examples/<name>.json on the page's own origin.
import { showInvisible } from "../engine/invisible.ts";
import type { DefenseBug, Room, RoomPack } from "../engine/types.ts";

// The part of fetch this file uses, so a test can pass a stub.
export type FetchFn = (url: string) => Promise<{ ok: boolean; text(): Promise<string> }>;

export type PackResult =
  | { ok: true; name: string; pack: RoomPack }
  | { ok: false; message: string };

const DEFAULT_NAME = "smart";
const NAME_RULE = /^[A-Za-z0-9_-]+$/;

// The pack value from a search string such as location.search, or null when it is absent.
export function packValue(search: string): string | null {
  return new URLSearchParams(search).get("pack");
}

// An absent or empty value loads smart. Every failure gives the Could not load message
// and never loads smart in its place.
export async function loadPack(value: string | null, fetchFn: FetchFn): Promise<PackResult> {
  const name = value || DEFAULT_NAME;
  if (!NAME_RULE.test(name)) return couldNotLoad(name);
  try {
    const response = await fetchFn(`/examples/${name}.json`);
    if (!response.ok) return couldNotLoad(name);
    // A missing file can come back as index.html with status 200, so the body may not be JSON.
    const body: unknown = JSON.parse(await response.text());
    return isRoomPack(body) ? { ok: true, name, pack: body } : couldNotLoad(name);
  } catch {
    return couldNotLoad(name);
  }
}

const LOCAL_FAILED: PackResult = {
  ok: false,
  message: "Could not load the functions from your repo. Check the terminal where Ghost Run runs.",
};

// In local mode the Local_Server serves the analyzed repo's pack at /api/pack.
export async function loadLocalPack(fetchFn: FetchFn): Promise<PackResult> {
  try {
    const response = await fetchFn("/api/pack");
    if (!response.ok) return LOCAL_FAILED;
    const body: unknown = JSON.parse(await response.text());
    return isRoomPack(body) ? { ok: true, name: body.repo, pack: body } : LOCAL_FAILED;
  } catch {
    return LOCAL_FAILED;
  }
}

// Invisible characters show as markers, so a name that looks right still shows what is wrong.
function couldNotLoad(name: string): PackResult {
  const shown = showInvisible(name);
  return { ok: false, message: `Could not load "${shown}". Check the name in the address.` };
}

// The light shape check in design.md.
function isRoomPack(body: unknown): body is RoomPack {
  return (
    isObject(body) &&
    typeof body.repo === "string" &&
    Array.isArray(body.rooms) &&
    body.rooms.every(isRoom)
  );
}

function isRoom(room: unknown): room is Room {
  return (
    isObject(room) &&
    typeof room.id === "string" &&
    typeof room.file === "string" &&
    typeof room.name === "string" &&
    typeof room.line === "number" &&
    typeof room.code === "string" &&
    (room.tier === "run" || room.tier === "read") &&
    Array.isArray(room.params) &&
    Array.isArray(room.inputs) &&
    room.inputs.every((input) => typeof input === "string") &&
    Array.isArray(room.ghosts)
  );
}

export type UsableBug = { bug: DefenseBug; room: Room };

// The first DefenseBug the page can run and draw, with its Room. Every other entry is ignored.
export function usableDefenseBug(pack: RoomPack): UsableBug | null {
  const bugs: unknown = pack.defenseBugs;
  if (!Array.isArray(bugs)) return null;
  for (const bug of bugs) {
    if (!isDefenseBug(bug)) continue;
    const room = pack.rooms.find((r) => r.id === bug.roomId);
    if (!room || room.tier !== "run" || typeof room.bundle !== "string" || room.bundle === "") continue;
    const count = Math.min(lineCount(room.code), lineCount(bug.code));
    if (bug.line >= room.line && bug.line < room.line + count) return { bug, room };
  }
  return null;
}

function isDefenseBug(bug: unknown): bug is DefenseBug {
  return (
    isObject(bug) &&
    typeof bug.roomId === "string" &&
    typeof bug.rule === "string" &&
    Number.isInteger(bug.line) &&
    typeof bug.code === "string" &&
    typeof bug.bundle === "string" &&
    bug.bundle !== ""
  );
}

function lineCount(code: string): number {
  return code.split(/\r?\n/).length;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
