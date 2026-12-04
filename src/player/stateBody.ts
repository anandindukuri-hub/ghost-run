// The function's state the page sends to POST /api/state in local mode.
import type { StateBody } from "../engine/flip.ts";
import type { Attempt } from "../engine/fit.ts";
import type { Room, RuleId } from "../engine/types.ts";
import type { Mode } from "./local.ts";

// The rule ids fit named on the function, in naming order, and the ones the student beat.
export type Saved = { ghosts: RuleId[]; beaten: RuleId[] };

export const NOTHING_SAVED: Saved = { ghosts: [], beaten: [] };

export type StatePoster = (body: StateBody) => unknown;

function addOnce(list: RuleId[], rule: RuleId | null): RuleId[] {
  return rule === null || list.includes(rule) ? list : [...list, rule];
}

// After one graded check: the rule fit named, if any, and the rule just beaten, if any.
export function afterCheck(saved: Saved, named: RuleId | null, beaten: RuleId | null): Saved {
  return { ghosts: addOnce(saved.ghosts, named), beaten: addOnce(saved.beaten, beaten) };
}

// Only rule ids of the function's own ghosts go out, so the server's checks always pass.
export function stateBody(room: Room, attempts: Attempt[], saved: Saved): StateBody {
  const own = (rule: RuleId) => room.ghosts.some((ghost) => ghost.rule === rule);
  return {
    roomId: room.id,
    attempts,
    ghosts: saved.ghosts.filter(own),
    beaten: saved.beaten.filter(own),
  };
}

// One post in local mode and none in website mode. A failed post is not retried.
export function sendState(mode: Mode, post: StatePoster, body: StateBody): boolean {
  if (mode !== "local") return false;
  try {
    void Promise.resolve(post(body)).catch(() => undefined);
  } catch {
    // A failed post changes nothing on screen.
  }
  return true;
}
