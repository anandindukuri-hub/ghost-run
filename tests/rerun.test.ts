// The Rerun_Test (Requirement 17). Reruns the stored outputs of every committed pack inside
// QuickJS and fails on any result that no longer matches.
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decode, encode } from "../src/engine/encode.ts";
import { grade } from "../src/engine/grade.ts";
import type { Ghost, Room, RoomPack } from "../src/engine/types.ts";
import { analyze } from "../tools/analyze.ts";
import { GENERATED_BUDGET_MS } from "../tools/inputs.ts";
import { runBundle } from "../tools/node-sandbox.ts";
import { readPreparedInputs } from "../tools/pack.ts";
import { copyGhostsFixture } from "./fixture-copy.ts";
import type { GhostsFixtureCopy } from "./fixture-copy.ts";

const EXAMPLES = fileURLToPath(new URL("../public/examples/", import.meta.url));

type Rerun = { ok: true; text: string; value: unknown } | { ok: false; message: string };

// One run inside QuickJS. A prepared input gets the sandbox default budget and every other
// input 200 ms, the budgets the Analyzer used (Decision 4). A result that does not decode
// counts as a throw, as in the Analyzer.
async function rerun(bundle: string, args: string, prepared: boolean): Promise<Rerun> {
  const opts = prepared ? { bundle, args } : { bundle, args, timeoutMs: GENERATED_BUDGET_MS };
  const result = await runBundle(opts);
  if (!result.ok) return { ok: false, message: `${result.kind}: ${result.message}` };
  try {
    return { ok: true, text: result.value, value: decode(result.value) };
  } catch (error) {
    return { ok: false, message: String(error) };
  }
}

function readStored(text: string): { value: unknown } | undefined {
  try {
    return { value: decode(text) };
  } catch {
    return undefined;
  }
}

// True when the pack's inputs file lists args for the room. The Analyzer keeps a prepared
// input's text as written, so the text matches exactly.
type IsPrepared = (roomId: string, args: string) => boolean;

function preparedOf(repo: string, inputsDir?: string): IsPrepared {
  const prepared = readPreparedInputs(repo, inputsDir);
  return (roomId, args) =>
    prepared !== null && Object.hasOwn(prepared.inputs, roomId) && prepared.inputs[roomId].includes(args);
}

function plainName(repo: string): boolean {
  return repo !== "" && repo !== "." && repo !== ".." && !/[\\/]/.test(repo);
}

// Compares one live result with its stored one. null stored means a Ghost_Throw.
function compare(who: string, live: Rerun, stored: string | null): string | undefined {
  if (stored === null) return live.ok ? `${who} returned ${live.text}. The pack stores a throw.` : undefined;
  if (!live.ok) return `${who} did not return (${live.message}). The pack stores ${stored}.`;
  const read = readStored(stored);
  if (read === undefined) return `${who}: the stored ${stored} does not decode.`;
  const result = grade(read.value, live.value);
  if (result.equal) return undefined;
  const where = result.where ? ` They differ at ${result.where}.` : "";
  return `${who} returned ${live.text}. The pack stores ${stored}.${where}`;
}

async function checkRoom(room: Room, isPrepared: IsPrepared): Promise<string[]> {
  const outputs = room.outputs;
  if (outputs === undefined) return [];
  if (room.bundle === undefined) return [`${room.id}: it stores outputs but has no bundle.`];
  if (outputs.length !== room.inputs.length) {
    return [`${room.id}: it stores ${outputs.length} outputs for ${room.inputs.length} inputs.`];
  }
  const failures: string[] = [];
  const real: Rerun[] = [];
  for (const [i, args] of room.inputs.entries()) {
    const live = await rerun(room.bundle, args, isPrepared(room.id, args));
    real.push(live);
    const failure = compare("The code", live, outputs[i]);
    if (failure) failures.push(`${room.id} on ${args}: ${failure}`);
  }
  for (const ghost of room.ghosts) failures.push(...(await checkGhost(room, ghost, real, isPrepared)));
  return failures;
}

async function checkGhost(room: Room, ghost: Ghost, real: Rerun[], isPrepared: IsPrepared): Promise<string[]> {
  const label = `${room.id} ${ghost.rule}`;
  const outputs = ghost.outputs;
  if (outputs === undefined) return [`${label}: the ghost stores no outputs.`];
  if (outputs.length !== room.inputs.length) {
    return [`${label}: the ghost stores ${outputs.length} outputs for ${room.inputs.length} inputs.`];
  }
  const failures: string[] = [];
  let differs = 0;
  for (const [i, args] of room.inputs.entries()) {
    const live = await rerun(ghost.bundle, args, isPrepared(room.id, args));
    const failure = compare("Your ghost", live, outputs[i]);
    if (failure) failures.push(`${label} on ${args}: ${failure}`);
    // A throw never counts as differing (Decision 3).
    const code = real[i];
    if (live.ok && code.ok && !grade(code.value, live.value).equal) differs++;
  }
  if (differs < 2) {
    failures.push(`${label}: Your ghost differs from the code on ${differs} stored inputs. It needs at least 2.`);
  }
  return failures;
}

// Reruns every pack in packDir except local-*.json. failures holds one plain message per
// mismatch and is empty when every stored result still holds. checked names each room
// that stored outputs as "<pack file>: <room id>". inputsDir defaults to this repo's
// examples/inputs.
async function rerunPacks(packDir: string, inputsDir?: string): Promise<{ failures: string[]; checked: string[] }> {
  const names = (await fs.readdir(packDir)).filter((n) => n.endsWith(".json") && !n.startsWith("local-"));
  const failures: string[] = [];
  const checked: string[] = [];
  for (const name of names.sort()) {
    const pack = JSON.parse(await fs.readFile(path.join(packDir, name), "utf8")) as RoomPack;
    if (!plainName(pack.repo)) {
      failures.push(`${name}: repo must be a folder name.`);
      continue;
    }
    const isPrepared = preparedOf(pack.repo, inputsDir);
    for (const room of pack.rooms) {
      if (room.outputs !== undefined) checked.push(`${name}: ${room.id}`);
      for (const failure of await checkRoom(room, isPrepared)) failures.push(`${name}: ${failure}`);
    }
  }
  return { failures, checked };
}

// Writes the pack alone into a temp folder, reruns that folder and deletes it.
async function rerunOne(pack: RoomPack, name = "pack.json"): Promise<string[]> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "ghost-run-rerun-"));
  try {
    await fs.writeFile(path.join(dir, name), JSON.stringify(pack));
    return (await rerunPacks(dir)).failures;
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

const TOP_SCORES = "src/leaderboard.ts#topScores";
const TABLE_SIZE = "src/booking.ts#tableSize";

function roomIn(pack: RoomPack, id: string): Room {
  const room = pack.rooms.find((r) => r.id === id);
  if (room === undefined) throw new Error(`The fixture pack has no ${id}.`);
  return room;
}

function firstGhost(room: Room): Ghost & { outputs: (string | null)[] } {
  const ghost = room.ghosts[0];
  if (ghost?.outputs === undefined) throw new Error(`${room.id} has no ghost with outputs.`);
  return ghost as Ghost & { outputs: (string | null)[] };
}

describe("the committed packs", () => {
  it("rerun to their stored outputs", async () => {
    const { failures, checked } = await rerunPacks(EXAMPLES);
    expect(failures).toEqual([]);
    expect(checked).toContain("buggy-1978.json: subtract.js#subtract");
  });
});

describe("the 1978 pack", () => {
  const INPUTS = ["[143, 28]", "[52, 17]", "[400, 1]", "[81, 9]"];
  const EXPECTED: [string, number[]][] = [
    ["The code", [115, 35, 399, 72]],
    ["buggy-1978", [125, 45, 401, 88]],
    ["buggy-no-decrement", [125, 45, 409, 82]],
  ];

  it("returns the 1978 numbers when run in QuickJS", async () => {
    const pack = JSON.parse(await fs.readFile(path.join(EXAMPLES, "buggy-1978.json"), "utf8")) as RoomPack;
    const room = roomIn(pack, "subtract.js#subtract");
    expect(room.inputs).toEqual(INPUTS);
    const isPrepared = preparedOf(pack.repo);
    for (const [who, numbers] of EXPECTED) {
      const bundle = who === "The code" ? room.bundle : room.ghosts.find((g) => g.rule === who)?.bundle;
      if (bundle === undefined) throw new Error(`The 1978 pack has no bundle for ${who}.`);
      const values: unknown[] = [];
      for (const args of INPUTS) {
        const live = await rerun(bundle, args, isPrepared(room.id, args));
        values.push(live.ok ? live.value : live.message);
      }
      expect({ who, values }).toEqual({ who, values: numbers });
    }
  });
});

describe("the check on a pack the Analyzer built", () => {
  let copy: GhostsFixtureCopy | undefined;
  let outDir = "";
  let pack: RoomPack;

  beforeAll(async () => {
    copy = await copyGhostsFixture();
    outDir = await fs.mkdtemp(path.join(os.tmpdir(), "ghost-run-rerun-out-"));
    const out = path.join(outDir, "pack.json");
    await analyze(copy.root, out);
    pack = JSON.parse(await fs.readFile(out, "utf8")) as RoomPack;
  }, 60_000);

  afterAll(async () => {
    await copy?.cleanup();
    if (outDir) await fs.rm(outDir, { recursive: true, force: true });
  });

  // Each case changes one stored fact and names the one failure it must cause.
  const cases: [string, (p: RoomPack) => void, RegExp][] = [
    [
      "a changed real output",
      (p) => {
        roomIn(p, TOP_SCORES).outputs![0] = encode([1, 2, 3]);
      },
      /topScores on \[\[10, 9, 2\]\]: The code returned/,
    ],
    [
      "a changed ghost output",
      (p) => {
        firstGhost(roomIn(p, TOP_SCORES)).outputs[0] = encode([1]);
      },
      /topScores sort-numeric on \[\[10, 9, 2\]\]: Your ghost returned/,
    ],
    [
      "a stored throw where the ghost returns",
      (p) => {
        firstGhost(roomIn(p, TABLE_SIZE)).outputs[1] = null;
      },
      /tableSize or-precedence on \[0, 1, 0\]: Your ghost returned .* The pack stores a throw\./,
    ],
    [
      "a stored result where the ghost throws",
      (p) => {
        firstGhost(roomIn(p, TABLE_SIZE)).outputs[0] = encode(4);
      },
      /tableSize or-precedence on \[2, 2, 0\]: Your ghost did not return/,
    ],
    [
      "a ghost that equals the code",
      (p) => {
        const room = roomIn(p, TOP_SCORES);
        const ghost = firstGhost(room);
        ghost.bundle = room.bundle!;
        ghost.outputs = [...room.outputs!];
      },
      /topScores sort-numeric: Your ghost differs from the code on 0 stored inputs/,
    ],
  ];

  it("passes the pack unchanged", async () => {
    expect(firstGhost(roomIn(pack, TABLE_SIZE)).outputs[0]).toBeNull();
    expect(await rerunOne(pack)).toEqual([]);
  });

  it.each(cases)("fails on %s", async (_name, change, message) => {
    const changed = structuredClone(pack);
    change(changed);
    const failures = await rerunOne(changed);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatch(message);
  });

  it("skips a room with no outputs", async () => {
    const changed = structuredClone(pack);
    const room = roomIn(changed, TOP_SCORES);
    delete room.outputs;
    room.bundle = "throw new Error('not run');";
    expect(await rerunOne(changed)).toEqual([]);
  });

  it("skips a pack whose name starts with local-", async () => {
    const changed = structuredClone(pack);
    roomIn(changed, TOP_SCORES).outputs![0] = encode([1, 2, 3]);
    expect(await rerunOne(changed, "local-changed.json")).toEqual([]);
  });
});
