import { describe, expect, it } from "vitest";
import type { Room, RoomPack } from "../engine/types.ts";
import type { PackResult } from "./pack.ts";
import {
  addressFor,
  functionRoute,
  LOCAL_PACK,
  packNameOf,
  RACE_ROOM,
  routeFor,
  startRoute,
} from "./route.ts";

describe("routeFor in Website_Mode", () => {
  it("opens the home page with no pack value", () => {
    expect(routeFor("website", "")).toEqual({ kind: "home" });
    expect(routeFor("website", "?other=1")).toEqual({ kind: "home" });
  });

  it("opens the home page with an empty pack value", () => {
    expect(routeFor("website", "?pack=")).toEqual({ kind: "home" });
    expect(routeFor("website", "?pack")).toEqual({ kind: "home" });
  });

  it("opens the function list of a named pack", () => {
    expect(routeFor("website", "?pack=smart")).toEqual({ kind: "list", name: "smart" });
    expect(routeFor("website", "?pack=buggy-1978")).toEqual({ kind: "list", name: "buggy-1978" });
  });
});

describe("routeFor in Local_Mode", () => {
  const searches = ["", "?pack=", "?pack", "?pack=smart", "?pack=crosscheck&x=1"];

  it("opens the student's function list with no name whatever the address holds", () => {
    for (const search of searches) {
      expect(routeFor("local", search)).toEqual({ kind: "list" });
    }
  });

  it("never gives home", () => {
    for (const search of searches) {
      expect(routeFor("local", search).kind).not.toBe("home");
    }
  });
});

const topScores: Room = {
  id: RACE_ROOM,
  file: "src/lib/leaderboard.ts",
  name: "topScores",
  line: 1,
  code: "export function topScores(scores: number[]) {\n  return scores.sort((a, b) => b - a);\n}",
  tier: "run",
  usedBy: 0,
  params: [{ name: "scores", type: "number[]" }],
  returns: "number[]",
  bundle: "globalThis.__room = (s) => s.sort((a, b) => b - a);",
  inputs: ["[[10, 9, 2]]"],
  ghosts: [],
};

const crosscheck: RoomPack = { repo: "crosscheck-demo", generatedAt: "2025-01-01T00:00:00.000Z", rooms: [topScores] };

describe("startRoute and packNameOf", () => {
  it("keeps home and names Local_Mode's list by the /api/pack key", () => {
    expect(startRoute({ kind: "home" })).toEqual({ kind: "home" });
    expect(startRoute({ kind: "list", name: "smart" })).toEqual({ kind: "list", name: "smart" });
    expect(startRoute({ kind: "list" })).toEqual({ kind: "list", name: LOCAL_PACK });
  });

  it("shows the CrossCheck pack on home and the named pack elsewhere", () => {
    expect(packNameOf({ kind: "home" })).toBe("crosscheck");
    expect(packNameOf({ kind: "list", name: "buggy-1978" })).toBe("buggy-1978");
  });
});

describe("addressFor", () => {
  it("gives the bare path for home and ?pack=<name> for a pack's screens on the website", () => {
    expect(addressFor({ kind: "home" }, "website", "/", "?pack=smart")).toBe("/");
    expect(addressFor({ kind: "list", name: "buggy-1978" }, "website", "/", "")).toBe("/?pack=buggy-1978");
    const fn = { kind: "function", name: "crosscheck", room: topScores } as const;
    expect(addressFor(fn, "website", "/", "")).toBe("/?pack=crosscheck");
  });

  it("keeps the address in Local_Mode", () => {
    expect(addressFor({ kind: "list", name: LOCAL_PACK }, "local", "/", "?x=1")).toBe("/?x=1");
  });
});

describe("functionRoute", () => {
  it("opens the function when the pack loaded and can run it", () => {
    const result = { ok: true, name: "crosscheck", pack: crosscheck } as const;
    expect(functionRoute("crosscheck", result, RACE_ROOM)).toEqual({
      kind: "function",
      name: "crosscheck",
      room: topScores,
    });
  });

  it("falls back to the pack's list for a failed load, a missing room or a read room", () => {
    const failed = { ok: false, message: 'Could not load "crosscheck". Check the name in the address.' } as const;
    expect(functionRoute("crosscheck", failed, RACE_ROOM)).toEqual({ kind: "list", name: "crosscheck" });
    const empty: PackResult = { ok: true, name: "crosscheck", pack: { ...crosscheck, rooms: [] } };
    expect(functionRoute("crosscheck", empty, RACE_ROOM)).toEqual({ kind: "list", name: "crosscheck" });
    const read = { ...crosscheck, rooms: [{ ...topScores, tier: "read" as const }] };
    expect(functionRoute("crosscheck", { ok: true, name: "crosscheck", pack: read }, RACE_ROOM)).toEqual({
      kind: "list",
      name: "crosscheck",
    });
  });
});
