// The committed CrossCheck pack and the 1978 pack, read as data (Requirements 3.3, 4, 5.2, 29.1).
// No bundle runs here. tests/rerun.test.ts reruns both packs inside QuickJS.
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { decode } from "../src/engine/encode.ts";
import { grade } from "../src/engine/grade.ts";
import type { Ghost, Room, RoomPack } from "../src/engine/types.ts";
import { usableDefenseBug } from "../src/player/pack.ts";
import { assertNoPrivatePaths, readPreparedInputs } from "../tools/pack.ts";

const EXAMPLES = new URL("../public/examples/", import.meta.url);
const PARTY = "src/lib/booking.ts#partySize";
const CLOCK = "src/components/new/hours.ts#clock";

async function readPack(name: string): Promise<{ text: string; pack: RoomPack }> {
  const text = await fs.readFile(fileURLToPath(new URL(name, EXAMPLES)), "utf8");
  return { text, pack: JSON.parse(text) as RoomPack };
}

// True when the Grader reports the ghost's stored result different from the code's.
// A stored throw (null) counts as different.
function differs(real: string, mine: string | null): boolean {
  if (mine === null) return true;
  return !grade(decode(real), decode(mine)).equal;
}

// How many of the first `count` inputs the ghost's stored result differs on.
function differences(room: Room, ghost: Ghost, count: number): number {
  const real = room.outputs ?? [];
  const mine = ghost.outputs ?? [];
  let n = 0;
  for (let i = 0; i < count; i++) {
    if (i < real.length && i < mine.length && differs(real[i], mine[i])) n++;
  }
  return n;
}

// The prepared inputs of a room: the Inputs_File's list when it has one, else every stored
// input (the hand written 1978 pack has no Inputs_File).
function preparedCount(pack: RoomPack, room: Room): number {
  const listed = readPreparedInputs(pack.repo)?.inputs[room.id];
  return listed === undefined ? room.inputs.length : listed.length;
}

function expectStartHereGhosts(pack: RoomPack): void {
  const start = pack.rooms.filter((room) => room.startHere === true);
  expect(start.length).toBeGreaterThan(0);
  for (const room of start) {
    const count = preparedCount(pack, room);
    const best = Math.max(0, ...room.ghosts.map((ghost) => differences(room, ghost, count)));
    expect({ room: room.id, best: best >= 2 }).toEqual({ room: room.id, best: true });
  }
}

describe("public/examples/crosscheck.json", () => {
  let text = "";
  let pack: RoomPack;

  beforeAll(async () => {
    ({ text, pack } = await readPack("crosscheck.json"));
  });

  it("names the analyzed repo by its folder name", () => {
    expect(pack.repo).toBe("crosscheck-demo");
  });

  it("marks partySize and clock as Start here with their prepared inputs first", () => {
    const prepared = readPreparedInputs("crosscheck-demo");
    expect(prepared).not.toBeNull();
    for (const id of [PARTY, CLOCK]) {
      const room = pack.rooms.find((r) => r.id === id);
      expect(room?.startHere).toBe(true);
      const listed = prepared?.inputs[id] ?? [];
      expect(listed.length).toBeGreaterThan(0);
      expect(room?.inputs.slice(0, listed.length)).toEqual(listed);
    }
  });

  it("gives every Start here function a ghost that differs on at least 2 prepared inputs", () => {
    expectStartHereGhosts(pack);
  });

  it("holds exactly one usable planted bug on one of its functions", () => {
    expect(pack.defenseBugs).toHaveLength(1);
    const usable = usableDefenseBug(pack);
    expect(usable).not.toBeNull();
    expect(pack.rooms.map((r) => r.id)).toContain(usable?.bug.roomId);
  });

  it("holds no private path", () => {
    expect(() => assertNoPrivatePaths(text, "/tmp/crosscheck-demo")).not.toThrow();
  });
});

describe("public/examples/buggy-1978.json", () => {
  let pack: RoomPack;

  beforeAll(async () => {
    ({ pack } = await readPack("buggy-1978.json"));
  });

  it("keeps subtract as its Start here function with four inputs and two ghosts", () => {
    const start = pack.rooms.filter((room) => room.startHere === true);
    expect(start.map((room) => room.name)).toEqual(["subtract"]);
    expect(start[0].inputs).toHaveLength(4);
    expect(start[0].ghosts).toHaveLength(2);
  });

  it("gives its Start here function a ghost that differs on at least 2 prepared inputs", () => {
    expectStartHereGhosts(pack);
  });
});
