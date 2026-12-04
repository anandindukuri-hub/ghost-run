// The first screen the Web_App opens, picked from the mode and the address, and the routes
// the page moves between.
import type { BriefLine } from "../engine/brief.ts";
import type { Room } from "../engine/types.ts";
import type { Mode } from "./local.ts";
import { packValue } from "./pack.ts";
import type { PackResult } from "./pack.ts";

// A list with a name loads /examples/<name>.json. A list with no name is Local_Mode's /api/pack pack.
export type FirstRoute = { kind: "home" } | { kind: "list"; name?: string };

// Every screen but home names the pack it shows. The brief keeps the lines built when it opened.
export type Route =
  | { kind: "home" }
  | { kind: "list"; name: string }
  | { kind: "function"; name: string; room: Room; startAt?: number }
  | { kind: "planted"; name: string; text: string }
  | { kind: "brief"; name: string; lines: BriefLine[] };

// The cache key of Local_Mode's one pack. A pack name never holds a slash, so no name meets it.
export const LOCAL_PACK = "/api/pack";
export const CROSSCHECK = "crosscheck";
export const PACK_1978 = "buggy-1978";
export const RACE_ROOM = "src/lib/leaderboard.ts#topScores";
export const ROOM_1978 = "subtract.js#subtract";

export function routeFor(mode: Mode, search: string): FirstRoute {
  if (mode === "local") return { kind: "list" };
  const name = packValue(search);
  return name ? { kind: "list", name } : { kind: "home" };
}

export function startRoute(first: FirstRoute): Route {
  return first.kind === "home" ? first : { kind: "list", name: first.name ?? LOCAL_PACK };
}

// The pack a route shows. The home page shows the CrossCheck pack in its Replay.
export function packNameOf(route: Route): string {
  return route.kind === "home" ? CROSSCHECK : route.name;
}

// The address a route pushes: the bare path for home and ?pack=<name> for a pack's screens.
// Local_Mode ignores the address, so it keeps the one it has.
export function addressFor(route: Route, mode: Mode, path: string, search: string): string {
  if (mode === "local") return path + search;
  if (route.kind === "home") return path;
  return `${path}?pack=${encodeURIComponent(route.name)}`;
}

// The function screen for roomId when the pack loaded and can run it. Otherwise the pack's
// list, which shows the Could not load message for a failed load.
export function functionRoute(name: string, result: PackResult, roomId: string): Route {
  const room = result.ok ? result.pack.rooms.find((r) => r.id === roomId && r.tier === "run") : undefined;
  return room ? { kind: "function", name, room } : { kind: "list", name };
}
