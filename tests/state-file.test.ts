import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { encode } from "../src/engine/encode.ts";
import type { Room, RoomPack, RuleId } from "../src/engine/types.ts";
import { attemptFor } from "../src/player/inputFlow.ts";
import { afterCheck, NOTHING_SAVED, stateBody } from "../src/player/stateBody.ts";
import { handleState, mergeState, validState, type RoomEntry, type StateContext } from "../tools/state-file.ts";

const ROOM_ID = "src/lib/leaderboard.ts#topScores";
const OTHER_ID = "src/math.ts#subtract";

const room: Room = {
  id: ROOM_ID,
  file: "src/lib/leaderboard.ts",
  name: "topScores",
  line: 1,
  code: "export function topScores(scores) {\n  return scores.sort().reverse();\n}",
  tier: "run",
  usedBy: 0,
  params: [{ name: "scores", type: "number[]" }],
  returns: "number[]",
  inputs: ["[[10, 9, 2]]", "[[100, 25, 3]]"],
  outputs: [encode([9, 2, 10]), encode([3, 25, 100])],
  ghosts: [{ rule: "sort-numeric", line: 2, before: "a", after: "b", bundle: "", outputs: [encode([10, 9, 2]), null] }],
};

const pack: RoomPack = { repo: "crosscheck-demo", generatedAt: "2025-01-01T00:00:00.000Z", rooms: [room] };

const body = {
  roomId: ROOM_ID,
  attempts: [{ index: 0, answer: encode([10, 9, 2]), real: encode([9, 2, 10]), ghosts: [encode([10, 9, 2])], extra: "x" }],
  ghosts: ["sort-numeric"],
  beaten: [],
};

const cleanups: string[] = [];

afterEach(() => {
  for (const dir of cleanups.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function setup(): StateContext {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ghost-run-state-")));
  cleanups.push(base);
  const root = path.join(base, "crosscheck-demo");
  fs.mkdirSync(root);
  return { root, repoName: "crosscheck-demo", pack };
}

const statePath = (ctx: StateContext) => path.join(ctx.root, ".ghost-run", "state.json");

describe("handleState", () => {
  it("writes the State_File with only the four Attempt fields", () => {
    const ctx = setup();
    expect(handleState(ctx, body)).toEqual({ status: 200, body: { ok: true } });
    const state = JSON.parse(fs.readFileSync(statePath(ctx), "utf8"));
    expect(state.repo).toBe("crosscheck-demo");
    expect(state.rooms[ROOM_ID]).toEqual({
      attempts: [{ index: 0, answer: "[10,9,2]", real: "[9,2,10]", ghosts: ["[10,9,2]"] }],
      ghosts: ["sort-numeric"],
      beaten: [],
    });
    expect(fs.readFileSync(statePath(ctx), "utf8")).not.toContain(ctx.root);
  });

  it("keeps the entry of another function", () => {
    const ctx = setup();
    const other = { attempts: [], ghosts: [], beaten: [] };
    fs.mkdirSync(path.join(ctx.root, ".ghost-run"));
    fs.writeFileSync(statePath(ctx), JSON.stringify({ repo: "crosscheck-demo", rooms: { [OTHER_ID]: other } }));
    expect(handleState(ctx, body).status).toBe(200);
    const state = JSON.parse(fs.readFileSync(statePath(ctx), "utf8"));
    expect(Object.keys(state.rooms)).toEqual([OTHER_ID, ROOM_ID]);
    expect(state.rooms[OTHER_ID]).toEqual(other);
  });

  it("refuses a bad body and writes nothing", () => {
    const ctx = setup();
    const bad = [
      { ...body, roomId: "src/nope.ts#f" },
      { ...body, attempts: [{ ...body.attempts[0], index: 2 }] },
      { ...body, attempts: [{ ...body.attempts[0], answer: "[1," }] },
      { ...body, attempts: [{ ...body.attempts[0], ghosts: [] }] },
      { ...body, beaten: ["plus-adds"] },
      null,
    ];
    for (const b of bad) expect(handleState(ctx, b).status).toBe(400);
    expect(fs.readdirSync(ctx.root)).toEqual([]);
  });

  it("refuses a .ghost-run that is a link and writes on neither side", () => {
    const ctx = setup();
    const outside = path.join(path.dirname(ctx.root), "outside");
    fs.mkdirSync(outside);
    fs.symlinkSync(outside, path.join(ctx.root, ".ghost-run"));
    const reply = handleState(ctx, body);
    expect(reply.status).toBe(400);
    expect(JSON.stringify(reply.body)).not.toContain(path.sep + "outside");
    expect(fs.readdirSync(outside)).toEqual([]);
  });
});

describe("validState", () => {
  const attempt = body.attempts[0];
  const withAttempt = (changes: Record<string, unknown>) => ({ ...body, attempts: [{ ...attempt, ...changes }] });

  it("gives null for each bad body", () => {
    const bad: [string, unknown][] = [
      ["unknown room id", { ...body, roomId: "src/lib/leaderboard.ts#nope" }],
      ["room id not a string", { ...body, roomId: 1 }],
      ["index past the end", withAttempt({ index: 2 })],
      ["negative index", withAttempt({ index: -1 })],
      ["index not an integer", withAttempt({ index: 0.5 })],
      ["index as text", withAttempt({ index: "0" })],
      ["answer that does not decode", withAttempt({ answer: "[1," })],
      ["real that does not decode", withAttempt({ real: "{" })],
      ["too many ghost results", withAttempt({ ghosts: [null, null] })],
      ["ghost result not a string", withAttempt({ ghosts: [3] })],
      ["unknown rule id in ghosts", { ...body, ghosts: ["plus-adds"] }],
      ["unknown rule id in beaten", { ...body, beaten: ["sort-copy"] }],
      ["beaten not an array", { ...body, beaten: "sort-numeric" }],
    ];
    for (const [label, b] of bad) expect(validState(pack, b), label).toBeNull();
  });

  it("keeps only the four Attempt fields", () => {
    const valid = validState(pack, withAttempt({ extra: "x", note: { deep: true } }));
    expect(valid).not.toBeNull();
    expect(valid?.roomId).toBe(ROOM_ID);
    for (const a of valid?.entry.attempts ?? []) expect(Object.keys(a).sort()).toEqual(["answer", "ghosts", "index", "real"]);
    expect(valid?.entry).toEqual({
      attempts: [{ index: 0, answer: attempt.answer, real: attempt.real, ghosts: attempt.ghosts }],
      ghosts: ["sort-numeric"],
      beaten: [],
    });
  });
});

describe("the body the page sends", () => {
  it("passes validState after an attempt, a named ghost and a beaten ghost", () => {
    const attempts = [attemptFor(room, 0, [10, 9, 2], [9, 2, 10]), attemptFor(room, 1, [3, 25, 100], [3, 25, 100])];
    let saved = afterCheck(NOTHING_SAVED, null, null);
    expect(validState(pack, stateBody(room, attempts.slice(0, 1), saved))).not.toBeNull();
    saved = afterCheck(saved, "sort-numeric", "sort-numeric");
    const sent = stateBody(room, attempts, saved);
    expect(validState(pack, sent)?.entry).toEqual({ attempts, ghosts: ["sort-numeric"], beaten: ["sort-numeric"] });
  });
});

describe("mergeState", () => {
  it("starts over when the old text has the wrong shape", () => {
    const entry = { attempts: [], ghosts: [], beaten: [] };
    const text = mergeState('{"repo":"x","rooms":{"a":{"attempts":[]}}}', "crosscheck-demo", ROOM_ID, entry);
    expect(JSON.parse(text)).toEqual({ repo: "crosscheck-demo", rooms: { [ROOM_ID]: entry } });
    expect(text.endsWith("}\n")).toBe(true);
  });

  it("keeps a __proto__ room id as a plain key", () => {
    const entry = { attempts: [], ghosts: [], beaten: [] };
    const old = '{"repo":"x","rooms":{"__proto__":{"attempts":[],"ghosts":[],"beaten":[]}}}';
    const state = JSON.parse(mergeState(old, "crosscheck-demo", ROOM_ID, entry));
    expect(Object.keys(state.rooms)).toEqual(["__proto__", ROOM_ID]);
    expect(Object.getPrototypeOf(state.rooms)).toBe(Object.prototype);
  });
});

// Feature: local-mode-and-flip, Property 12: Saving one function's state keeps the others
describe("Property 12: Saving one function's state keeps the others", () => {
  type OldEntry = Record<string, unknown>;
  type Pairs = [string, OldEntry][];

  const roomIdArb = fc.oneof(
    fc.constantFrom("__proto__", "constructor", "toString", "hasOwnProperty", "src/x.ts#f", ROOM_ID, OTHER_ID),
    fc
      .tuple(fc.stringMatching(/^[a-z]{1,6}(\/[a-z]{1,6}){0,2}\.ts$/), fc.stringMatching(/^[A-Za-z_$][A-Za-z0-9_$]{0,6}$/))
      .map(([file, name]) => `${file}#${name}`),
    fc.string({ maxLength: 8 }),
  );
  const ruleArb = fc.constantFrom<RuleId>("sort-numeric", "sort-copy", "plus-adds", "loop-bound", "div-floor");
  const valueArb = fc.oneof(fc.integer(), fc.string({ maxLength: 6 }), fc.array(fc.integer(), { maxLength: 3 }));
  const encodedArb = valueArb.map((v) => encode(v));
  const attemptArb = fc.record({
    index: fc.nat({ max: 20 }),
    answer: encodedArb,
    real: encodedArb,
    ghosts: fc.array(fc.option(encodedArb, { nil: null }), { maxLength: 3 }),
  });
  const entryArb: fc.Arbitrary<RoomEntry> = fc.record({
    attempts: fc.array(attemptArb, { maxLength: 3 }),
    ghosts: fc.uniqueArray(ruleArb, { maxLength: 3 }),
    beaten: fc.uniqueArray(ruleArb, { maxLength: 3 }),
  });
  // A prior entry in the shape, sometimes with an extra field the merge drops.
  const oldEntryArb: fc.Arbitrary<OldEntry> = fc
    .tuple(
      fc.record({
        attempts: fc.array(fc.jsonValue({ maxDepth: 2 }), { maxLength: 3 }),
        ghosts: fc.array(fc.jsonValue({ maxDepth: 1 }), { maxLength: 3 }),
        beaten: fc.array(fc.jsonValue({ maxDepth: 1 }), { maxLength: 3 }),
      }),
      fc.option(fc.jsonValue({ maxDepth: 1 }), { nil: undefined }),
    )
    .map(([base, note]) => (note === undefined ? base : { ...base, note }));
  const pairsArb: fc.Arbitrary<Pairs> = fc.uniqueArray(fc.tuple(roomIdArb, oldEntryArb), {
    selector: (pair) => pair[0],
    maxLength: 5,
  });
  const repoArb = fc.string({ minLength: 1, maxLength: 12 });

  const stateText = (repo: unknown, rooms: unknown) => JSON.stringify({ repo, rooms });
  const roomsOf = (pairs: Pairs) => Object.fromEntries(pairs);
  const threeArrays = (e: OldEntry) => ({ attempts: e.attempts, ghosts: e.ghosts, beaten: e.beaten });

  function checkFrame(text: string, repoName: string) {
    expect(text.endsWith("\n")).toBe(true);
    expect(text.endsWith("\n\n")).toBe(false);
    const state = JSON.parse(text);
    expect(Object.keys(state)).toEqual(["repo", "rooms"]);
    expect(state.repo).toBe(repoName);
    return state as { repo: string; rooms: Record<string, unknown> };
  }

  it("keeps every other prior entry and replaces only the posted one", () => {
    fc.assert(
      fc.property(
        repoArb,
        pairsArb,
        roomIdArb,
        fc.boolean(),
        oldEntryArb,
        repoArb,
        entryArb,
        (oldRepo, pairs, roomId, includePosted, postedOld, repoName, entry) => {
          const prior: Pairs = includePosted && !pairs.some(([k]) => k === roomId) ? [...pairs, [roomId, postedOld]] : pairs;
          const oldText = stateText(oldRepo, roomsOf(prior));
          const state = checkFrame(mergeState(oldText, repoName, roomId, entry), repoName);
          const oldRooms = JSON.parse(oldText).rooms as Record<string, OldEntry>;
          const others = Object.keys(oldRooms).filter((k) => k !== roomId);
          expect(Object.keys(state.rooms).sort()).toEqual([...others, roomId].sort());
          expect(Object.hasOwn(state.rooms, roomId)).toBe(true);
          expect(state.rooms[roomId]).toEqual(entry);
          for (const key of others) expect(state.rooms[key]).toEqual(threeArrays(oldRooms[key]));
        },
      ),
      { numRuns: 200 },
    );
  });

  const badKinds = [
    "missing",
    "empty",
    "not json",
    "cut short",
    "null",
    "array",
    "number",
    "repo not a string",
    "no repo",
    "rooms null",
    "rooms array",
    "rooms string",
    "entry null",
    "entry missing an array",
    "entry array not an array",
  ] as const;
  type BadKind = (typeof badKinds)[number];

  function badText(kind: BadKind, repo: string, pairs: Pairs, field: string, junk: string): string | null {
    const rooms = roomsOf(pairs);
    const withEntry = (bad: unknown): Pairs => [...pairs.slice(1), [pairs[0]?.[0] ?? OTHER_ID, bad as OldEntry]];
    switch (kind) {
      case "missing":
        return null;
      case "empty":
        return "";
      case "not json":
        return junk.length > 0 ? `{${junk}` : "nope";
      case "cut short":
        return stateText(repo, rooms).slice(0, -1);
      case "null":
        return "null";
      case "array":
        return JSON.stringify([{ repo, rooms }]);
      case "number":
        return "42";
      case "repo not a string":
        return stateText(1, rooms);
      case "no repo":
        return JSON.stringify({ rooms });
      case "rooms null":
        return stateText(repo, null);
      case "rooms array":
        return stateText(repo, Object.values(rooms));
      case "rooms string":
        return stateText(repo, "rooms");
      case "entry null":
        return stateText(repo, roomsOf(withEntry(null)));
      case "entry missing an array": {
        const entry = { attempts: [], ghosts: [], beaten: [] } as OldEntry;
        delete entry[field];
        return stateText(repo, roomsOf(withEntry(entry)));
      }
      case "entry array not an array":
        return stateText(repo, roomsOf(withEntry({ attempts: [], ghosts: [], beaten: [], [field]: junk })));
    }
  }

  it("holds only the posted entry when the prior text does not have the shape", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...badKinds),
        repoArb,
        pairsArb,
        fc.constantFrom("attempts", "ghosts", "beaten"),
        fc.string({ maxLength: 6 }),
        roomIdArb,
        repoArb,
        entryArb,
        (kind, oldRepo, pairs, field, junk, roomId, repoName, entry) => {
          const oldText = badText(kind, oldRepo, pairs, field, junk);
          const state = checkFrame(mergeState(oldText, repoName, roomId, entry), repoName);
          expect(Object.keys(state.rooms)).toEqual([roomId]);
          expect(state.rooms[roomId]).toEqual(entry);
        },
      ),
      { numRuns: 300 },
    );
  });
});
