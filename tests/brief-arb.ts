// The fast-check arbitrary for the Brief_Builder and Brief_File properties: a small pack and
// Brief_Facts drawn from its Rooms. It lives in tests/ because the engine guard keeps
// fast-check out of non test engine files.
import fc from "fast-check";
import type { BriefFacts, Prediction } from "../src/engine/brief.ts";
import type { DefenseBug, Room, RoomPack } from "../src/engine/types.ts";

export type BriefCase = { pack: RoomPack; facts: BriefFacts };

// Run function names. None holds "score", "ready", "percent" or "and" in any case, so a
// property can check the Brief_Builder's own words and split joined names.
export const BRIEF_NAMES = [
  "smart",
  "subtract",
  "isFull",
  "average",
  "clamp",
  "median",
  "parseTime",
  "joinWords",
  "countDown",
  "firstWord",
] as const;

// The read Room some packs hold. Facts never name it, so a test can mutate a Prediction onto it.
export const READ_NAME = "drawChart";

const FILES = ["src/lib/math.ts", "src/lib/text.ts", "src/time.ts"];
const MAX_ROOMS = 5;
const MAX_INPUTS = 4;
const MAX_PREDICTIONS = 15;

// The function's source. Its second line holds the comparison the DefenseBug flips.
function codeOf(name: string, op: string): string {
  return `function ${name}(a, b) {\n  if (a ${op} b) {\n    return a - b;\n  }\n  return b - a;\n}`;
}

function bundleOf(name: string, op: string): string {
  return `globalThis.__room = function ${name}(a, b) { if (a ${op} b) { return a - b; } return b - a; };`;
}

function runRoom(name: string, file: string, line: number, inputCount: number, usedBy: number): Room {
  return {
    id: `${file}#${name}`,
    file,
    name,
    line,
    code: codeOf(name, ">"),
    tier: "run",
    usedBy,
    params: [
      { name: "a", type: "number" },
      { name: "b", type: "number" },
    ],
    returns: "number",
    bundle: bundleOf(name, ">"),
    inputs: Array.from({ length: inputCount }, (_, i) => `[${i}, ${inputCount - i}]`),
    ghosts: [],
  };
}

function readRoom(file: string): Room {
  return {
    id: `${file}#${READ_NAME}`,
    file,
    name: READ_NAME,
    line: 1,
    code: `function ${READ_NAME}(el) {\n  return el.getContext("2d");\n}`,
    tier: "read",
    why: "needs a browser",
    usedBy: 0,
    params: [{ name: "el", type: "HTMLCanvasElement" }],
    returns: "unknown",
    inputs: [],
    ghosts: [],
  };
}

// A usable Compare_Flip copy of a run Room: the changed line lies inside the code.
function defenseBugOf(room: Room): DefenseBug {
  return {
    roomId: room.id,
    rule: "compare-flip",
    line: room.line + 1,
    code: codeOf(room.name, ">="),
    bundle: bundleOf(room.name, ">="),
  };
}

const roomSpec = fc.record({
  file: fc.constantFrom(...FILES),
  line: fc.integer({ min: 1, max: 200 }),
  inputCount: fc.integer({ min: 1, max: MAX_INPUTS }),
  usedBy: fc.nat(5),
});

// 1 to 5 run Rooms with distinct names in random order, sometimes a read Room among them and
// zero or one usable DefenseBug on a run Room.
export const briefPackArb: fc.Arbitrary<RoomPack> = fc
  .shuffledSubarray([...BRIEF_NAMES], { minLength: 1, maxLength: MAX_ROOMS })
  .chain((names) =>
    fc.record({
      names: fc.constant(names),
      specs: fc.array(roomSpec, { minLength: names.length, maxLength: names.length }),
      readAt: fc.option(fc.nat(names.length), { nil: null }),
      readFile: fc.constantFrom(...FILES),
      bugAt: fc.option(fc.nat(names.length - 1), { nil: null }),
    }),
  )
  .map(({ names, specs, readAt, readFile, bugAt }) => {
    const runs = names.map((name, i) => runRoom(name, specs[i].file, specs[i].line, specs[i].inputCount, specs[i].usedBy));
    const rooms = [...runs];
    if (readAt !== null) rooms.splice(readAt, 0, readRoom(readFile));
    const pack: RoomPack = { repo: "brief-demo", generatedAt: "2026-01-01T00:00:00.000Z", rooms };
    pack.defenseBugs = bugAt === null ? [] : [defenseBugOf(runs[bugAt])];
    return pack;
  });

function runRooms(pack: RoomPack): Room[] {
  return pack.rooms.filter((r) => r.tier === "run");
}

// Predictions on the pack's run Rooms in answer order. Few Rooms, so repeats and ties come up.
function predictionsArb(runs: Room[]): fc.Arbitrary<Prediction[]> {
  const one = fc
    .record({ room: fc.nat(runs.length - 1), at: fc.nat(MAX_INPUTS - 1), right: fc.boolean() })
    .map(({ room, at, right }) => ({ roomId: runs[room].id, index: at % runs[room].inputs.length, right }));
  return fc.oneof(
    fc.array(one, { maxLength: MAX_PREDICTIONS }),
    // Every answer right, so the "no wrong Prediction" links come up too.
    fc.array(one.map((p) => ({ ...p, right: true })), { maxLength: 4 }),
  );
}

// One Filed_Bug per run Room for a random subset, in random first filed order.
function filedArb(runs: Room[]): fc.Arbitrary<BriefFacts["filed"]> {
  return fc
    .shuffledSubarray(runs.map((r) => r.id))
    .chain((ids) =>
      fc
        .array(fc.boolean(), { minLength: ids.length, maxLength: ids.length })
        .map((tests) => ids.map((roomId, i) => ({ roomId, test: tests[i] }))),
    );
}

// Brief_Facts drawn from a pack. planted is null exactly when the pack has no DefenseBug.
export function briefFactsArb(pack: RoomPack): fc.Arbitrary<BriefFacts> {
  const runs = runRooms(pack);
  const bug = pack.defenseBugs?.[0];
  return fc.record({
    predictions: predictionsArb(runs),
    planted: bug ? fc.boolean().map((found) => ({ roomId: bug.roomId, found })) : fc.constant(null),
    filed: filedArb(runs),
  });
}

export const briefCaseArb: fc.Arbitrary<BriefCase> = briefPackArb.chain((pack) =>
  briefFactsArb(pack).map((facts) => ({ pack, facts })),
);
