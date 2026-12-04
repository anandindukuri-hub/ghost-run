import fs from "node:fs";
import fc from "fast-check";
import type { QuickJSWASMModule } from "quickjs-emscripten-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { decode } from "../src/engine/encode.ts";
import { grade } from "../src/engine/grade.ts";
import { runInSandbox } from "../src/engine/sandbox.ts";
import type { RunResult } from "../src/engine/sandbox.ts";
import { bundleContext, bundleFunction } from "../tools/bundle.ts";
import type { BundleContext } from "../tools/bundle.ts";
import { applySplice, ghostsFor } from "../tools/ghosts.ts";
import type { Splice } from "../tools/ghosts.ts";
import { createResolver } from "../tools/imports.ts";
import type { ChoiceTable, GhostDraft, InputRun, RoomDraft } from "../tools/inputs.ts";
import {
  ARRAY_CANDIDATES,
  BOOLEAN_CANDIDATES,
  GENERATED_BUDGET_MS,
  MAX_GENERATED,
  MAX_KEPT,
  NUMBER_CANDIDATES,
  STRING_CANDIDATES,
  argsEqual,
  candidates,
  chooseKept,
  drawArgs,
  drawWitnesses,
  planInputs,
  proveRoom,
  runInputs,
} from "../tools/inputs.ts";
import { loadQuickJS } from "../tools/node-sandbox.ts";
import { parseFiles } from "../tools/parse.ts";
import type { ParsedFile } from "../tools/parse.ts";
import { decideTiers, roomId } from "../tools/tier.ts";
import { walk } from "../tools/walk.ts";
import { copyGhostsFixture } from "./fixture-copy.ts";
import type { GhostsFixtureCopy } from "./fixture-copy.ts";
import { argsKey, choiceTableArb, sameArgs, tableRow } from "./room-arb.ts";

// Declared type texts the generator handles, with the candidate set each one draws from.
const TYPES: { type: string; set: readonly unknown[] }[] = [
  { type: "number", set: NUMBER_CANDIDATES },
  { type: "string", set: STRING_CANDIDATES },
  { type: "boolean", set: BOOLEAN_CANDIDATES },
  { type: "number[]", set: ARRAY_CANDIDATES },
  { type: "string[]", set: ARRAY_CANDIDATES },
  { type: "boolean[]", set: ARRAY_CANDIDATES },
  { type: "Array<number>", set: ARRAY_CANDIDATES },
];

const paramsArb = fc.array(fc.constantFrom(...TYPES), { minLength: 1, maxLength: 3 });

describe("candidates", () => {
  // Feature: ghosts-and-mirror, Property 2: Generated candidates respect the combination rule and the cap
  // **Validates: Requirements 10.6, 10.7, 10.8**
  it("builds the combination count up to the cap as distinct argument lists", () => {
    fc.assert(
      fc.property(paramsArb, (picked) => {
        const params = picked.map((p, i) => ({ name: `p${i}`, type: p.type }));
        const expected =
          picked.length === 1
            ? picked[0].set.length
            : picked.reduce((n, p) => n * Math.min(4, p.set.length), 1);

        const lists = candidates(params);

        expect(lists).not.toBeNull();
        expect(lists).toHaveLength(Math.min(expected, MAX_GENERATED));
        expect(lists!.length).toBeLessThanOrEqual(MAX_GENERATED);
        expect(new Set(lists).size).toBe(lists!.length);
        for (const text of lists!) {
          const args: unknown = JSON.parse(text);
          expect(Array.isArray(args)).toBe(true);
          expect(args).toHaveLength(params.length);
        }
      }),
      { numRuns: 100 },
    );
  });
});

// The stored result of a run: its value, or null for a failed run.
function stored(result: RunResult): string | null {
  return result.ok ? result.value : null;
}

// Checks one choice against Property 3. The pool is one row per input: the first prepared
// copy when there is one, else the first copy, each where the code returned.
function checkKept(table: ChoiceTable): void {
  const choice = chooseKept(table, sameArgs);
  const passed = [...new Set(table.passed)].sort((a, b) => a - b);
  const rep = new Map<string, InputRun>();
  for (const r of table.rows.filter((r) => r.real.ok)) {
    const have = rep.get(argsKey(r.args));
    if (have === undefined || (!have.prepared && r.prepared)) rep.set(argsKey(r.args), r);
  }
  const pool = table.rows.filter((r) => rep.get(argsKey(r.args)) === r);
  const restPool = pool.filter((r) => !r.prepared);
  const witnessAny = (r: InputRun) => passed.some((g) => r.witness[g]);
  const agreeing = (r: InputRun) => passed.every((g) => r.ghosts[g].ok && !r.witness[g]);

  // At most eight, each input once, each the pool's copy of that input (15.1, 15.7, 15.8, 15.12).
  expect(choice.inputs.length).toBeLessThanOrEqual(MAX_KEPT);
  expect(new Set(choice.inputs.map(argsKey)).size).toBe(choice.inputs.length);
  const kept = choice.inputs.map((text) => rep.get(argsKey(text)) as InputRun);
  kept.forEach((r, i) => expect(r?.args).toBe(choice.inputs[i]));
  expect(choice.outputs).toStrictEqual(kept.map((r) => stored(r.real)));

  // Prepared, then Witnesses, then agreeing inputs (15.2). The prepared part is every prepared
  // input in table order, cut to eight. A row that is neither is never kept.
  const kind = (r: InputRun) => (r.prepared ? 0 : witnessAny(r) ? 1 : agreeing(r) ? 2 : 3);
  const kinds = kept.map(kind);
  expect(kinds).toStrictEqual([...kinds].sort((a, b) => a - b));
  expect(kinds).not.toContain(3);
  const preparedKept = kept.filter((r) => r.prepared);
  expect(preparedKept).toStrictEqual(pool.filter((r) => r.prepared).slice(0, MAX_KEPT));
  const agreeKept = kept.filter((r) => kind(r) === 2);
  expect(agreeKept).toStrictEqual(restPool.filter((r) => !witnessAny(r) && agreeing(r)).slice(0, agreeKept.length));

  // Places left over mean nothing usable was left out.
  const spare = kept.length < MAX_KEPT;
  if (spare || agreeKept.length > 0) {
    for (const r of restPool.filter(witnessAny)) expect(kept).toContain(r);
  }
  if (spare) for (const r of restPool.filter(agreeing)) expect(kept).toContain(r);

  // Witness fairness (15.9, 15.10, 15.13). Counts start from the prepared inputs. A Witness
  // row that raises no ghost still under two comes only once every ghost has two or has no
  // more Witnesses to give. raised holds the earliest ghost under two each row raised.
  const avail = new Map(passed.map((g) => [g, [...preparedKept, ...restPool].filter((r) => r.witness[g]).length]));
  const count = new Map(passed.map((g) => [g, preparedKept.filter((r) => r.witness[g]).length]));
  const raised: number[] = [];
  for (const r of kept.filter((r) => kind(r) === 1)) {
    const low = passed.filter((g) => (count.get(g) as number) < 2 && r.witness[g]);
    if (low.length === 0) {
      for (const g of passed) {
        const c = count.get(g) as number;
        expect(c >= 2 || c === avail.get(g)).toBe(true);
      }
    } else raised.push(low[0]);
    for (const g of passed) if (r.witness[g]) count.set(g, (count.get(g) as number) + 1);
  }
  // A ghost left short of two it could have had means the places ran out on Witnesses
  // that went to it or to earlier ghosts.
  const short = passed.filter((g) => (count.get(g) as number) < Math.min(2, avail.get(g) as number));
  if (short.length > 0) {
    expect(kept).toHaveLength(MAX_KEPT);
    expect(agreeKept).toHaveLength(0);
    for (const g of raised) expect(g).toBeLessThanOrEqual(short[0]);
  }

  // A ghost stays only with two kept Witnesses and only then has outputs (13.2, 15.11).
  const stay = passed.filter((g) => (count.get(g) as number) >= 2);
  expect(choice.ghosts).toStrictEqual(stay.map((g) => ({ index: g, outputs: kept.map((r) => stored(r.ghosts[g])) })));
  expect(choice.proven).toBe(stay.length);
  expect(choice.dropped).toBe(table.ghostCount - stay.length);
}

describe("chooseKept", () => {
  // Feature: ghosts-and-mirror, Property 3: Kept input selection is well formed
  // **Validates: Requirements 13.2, 15.1, 15.2, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13**
  it("keeps a well formed set of inputs for any run table", () => {
    fc.assert(fc.property(choiceTableArb, checkKept), { numRuns: 300 });
  });

  it("keeps prepared inputs, then Witnesses, then agreeing inputs, each once", () => {
    const rows = [
      tableRow("[1]", true, "1", ["2"]),
      tableRow("[2]", true, null, ["2"]), // the code fails: left out
      tableRow("[ 1]", false, "1", ["2"]), // the same input as the prepared [1]
      tableRow("[3]", false, "3", ["3"]),
      tableRow("[4]", false, "4", [null]), // the ghost throws: neither Witness nor agreeing
      tableRow("[5]", false, "5", ["6"]),
      tableRow("[6]", false, "6", ["7"]),
    ];
    expect(chooseKept({ rows, ghostCount: 1, passed: [0] }, sameArgs)).toStrictEqual({
      inputs: ["[1]", "[5]", "[6]", "[3]"],
      outputs: ["1", "5", "6", "3"],
      ghosts: [{ index: 0, outputs: ["2", "6", "7", "3"] }],
      proven: 1,
      dropped: 0,
    });
  });

  it("stores null where a ghost threw on a prepared input", () => {
    const rows = [tableRow("[0]", true, "0", [null]), tableRow("[1]", false, "1", ["2"]), tableRow("[2]", false, "2", ["3"])];
    const choice = chooseKept({ rows, ghostCount: 1, passed: [0] }, sameArgs);
    expect(choice.inputs).toStrictEqual(["[0]", "[1]", "[2]"]);
    expect(choice.ghosts).toStrictEqual([{ index: 0, outputs: [null, "2", "3"] }]);
  });

  it("gives earlier ghosts their two Witnesses first when the places run out", () => {
    const agree = ["0", "0", "0", "0"];
    const rows = [
      ...[1, 2, 3, 4].map((n) => tableRow(`[${n}]`, true, "0", agree)),
      tableRow("[20]", false, "0", ["0", "0", "1", "0"]),
      tableRow("[21]", false, "0", ["0", "0", "1", "0"]),
      tableRow("[10]", false, "0", ["0", "1", "0", "0"]),
      tableRow("[11]", false, "0", ["0", "1", "0", "0"]),
      tableRow("[0]", false, "0", ["1", "0", "0", "0"]),
      tableRow("[01]", false, "0", ["1", "0", "0", "0"]),
      tableRow("[02]", false, "0", ["1", "0", "0", "0"]),
    ];
    // Ghost 3 did not pass the draw. Ghost 2 gets no place, so both are dropped.
    const choice = chooseKept({ rows, ghostCount: 4, passed: [1, 0, 2] }, sameArgs);
    expect(choice.inputs).toStrictEqual(["[1]", "[2]", "[3]", "[4]", "[0]", "[01]", "[10]", "[11]"]);
    expect(choice.ghosts.map((g) => g.index)).toStrictEqual([0, 1]);
    expect(choice).toMatchObject({ proven: 2, dropped: 2 });
  });

  it("counts prepared Witnesses and gives every ghost two before a third", () => {
    const rows = [
      tableRow("[1]", true, "0", ["1", "0"]),
      tableRow("[2]", true, "0", ["1", "0"]),
      tableRow("[3]", false, "0", ["1", "0"]),
      tableRow("[4]", false, "0", ["1", "0"]),
      tableRow("[5]", false, "0", ["0", "1"]),
      tableRow("[6]", false, "0", ["0", "1"]),
      tableRow("[7]", false, "0", ["0", "1"]),
      tableRow("[8]", false, "0", ["0", "0"]),
      tableRow("[9]", false, "0", ["0", "0"]),
    ];
    const choice = chooseKept({ rows, ghostCount: 2, passed: [0, 1] }, sameArgs);
    expect(choice.inputs).toStrictEqual(["[1]", "[2]", "[5]", "[6]", "[3]", "[7]", "[4]", "[8]"]);
    expect(choice).toMatchObject({ proven: 2, dropped: 0 });
  });
});

describe("the candidate sets", () => {
  it("hold exactly the required values", () => {
    expect(NUMBER_CANDIDATES).toStrictEqual([0, 1, -1, 2, 9, 10, 0.5]);
    expect(STRING_CANDIDATES).toStrictEqual(["", "a", "Ana", "wait...", "7 PM"]);
    expect(BOOLEAN_CANDIDATES).toStrictEqual([true, false]);
    expect(ARRAY_CANDIDATES).toStrictEqual([[], [1], [10, 9, 2], [100, 25, 3], [5, 40, 300], [1, 10, 2], [3, 1, 2], [0, 5]]);
  });

  it("become one argument list literal each for a function with one parameter", () => {
    const one = (type: string) => candidates([{ name: "x", type }]);
    expect(one("number")).toStrictEqual(["[0]", "[1]", "[-1]", "[2]", "[9]", "[10]", "[0.5]"]);
    expect(one("string")).toStrictEqual(['[""]', '["a"]', '["Ana"]', '["wait..."]', '["7 PM"]']);
    expect(one("boolean")).toStrictEqual(["[true]", "[false]"]);
    expect(one("number[]")).toStrictEqual([
      "[[]]",
      "[[1]]",
      "[[10, 9, 2]]",
      "[[100, 25, 3]]",
      "[[5, 40, 300]]",
      "[[1, 10, 2]]",
      "[[3, 1, 2]]",
      "[[0, 5]]",
    ]);
  });
});

// Drafts built from a copy of the ghosts fixture with the Analyzer's own steps: parse, tiers,
// the real bundle and one ghost bundle per rule. Every bundle runs only inside QuickJS.
type Fixture = { ctx: BundleContext; files: ParsedFile[]; drafts: Map<string, RoomDraft> };

async function built(pending: ReturnType<typeof bundleFunction>, what: string): Promise<string> {
  const result = await pending;
  if (!result.ok) throw new Error(`Could not bundle ${what}.`);
  return result.bundle;
}

async function ghostDraft(fx: Omit<Fixture, "drafts">, id: string, rule: GhostDraft["rule"], splice: Splice): Promise<GhostDraft> {
  const f = fx.files.find((file) => id.startsWith(`${file.file}#`));
  const fn = f?.functions.find((x) => roomId(f.file, x.name) === id);
  if (!f || !fn) throw new Error(`${id} is not in the fixture`);
  const changed = applySplice(fn.code, fn.line, splice);
  const edit = { line: fn.line, code: fn.code, changed };
  const bundle = await built(bundleFunction(fx.ctx, f.file, fn.name, fn.exportName, edit), `the ${rule} ghost of ${id}`);
  return { rule, ...splice, bundle };
}

async function buildFixture(root: string): Promise<Fixture> {
  const { files: listed, skipped } = walk(root);
  const resolver = createResolver(root);
  const { files } = parseFiles(resolver.root, listed);
  const tiers = decideTiers(files, resolver, skipped);
  const ctx = bundleContext(resolver, files, skipped);
  const drafts = new Map<string, RoomDraft>();
  for (const f of files) {
    for (const fn of f.functions) {
      const id = roomId(f.file, fn.name);
      if (tiers.get(id)?.tier !== "run") continue;
      const bundle = await built(bundleFunction(ctx, f.file, fn.name, fn.exportName), id);
      const ghosts: GhostDraft[] = [];
      for (const { id: rule, splice } of ghostsFor(fn.node, f.sourceFile)) {
        ghosts.push(await ghostDraft({ ctx, files }, id, rule, splice));
      }
      const { name, line, code, params, returns } = fn;
      drafts.set(id, { id, file: f.file, name, line, code, tier: "run", usedBy: 0, params, returns, bundle, inputs: [], ghosts });
    }
  }
  return { ctx, files, drafts };
}

// The prepared inputs, read as data from this repo's examples/inputs/ghosts-fixture.json.
const PREPARED = JSON.parse(
  fs.readFileSync(new URL("../examples/inputs/ghosts-fixture.json", import.meta.url), "utf8"),
) as { inputs: Record<string, string[]> };

describe("proveRoom on the ghosts fixture", () => {
  let quickjs: QuickJSWASMModule;
  let copy: GhostsFixtureCopy | undefined;
  let fixture: Fixture;

  beforeAll(async () => {
    quickjs = await loadQuickJS();
    copy = await copyGhostsFixture();
    fixture = await buildFixture(copy.root);
  }, 60_000);

  afterAll(async () => {
    await copy?.cleanup();
  });

  function draftOf(id: string): RoomDraft {
    const found = fixture.drafts.get(id);
    if (!found) throw new Error(`${id} is not a run function in the fixture`);
    return found;
  }

  const prepared = (id: string) => PREPARED.inputs[id] ?? [];

  it("keeps only the prepared inputs of the four parameter function and gives it no draw", () => {
    const orderTotal = draftOf("src/booking.ts#orderTotal");
    const inputs = prepared(orderTotal.id);
    expect(inputs).toStrictEqual(["[20, 5, 0, 8]", "[0, 0, 0, 8]", "[12, 0, 3, 8]", "[10, 0, 0, 5]"]);
    expect(candidates(orderTotal.params)).toBeNull();
    expect(planInputs(orderTotal, inputs).every((input) => input.prepared)).toBe(true);

    const result = proveRoom(quickjs, orderTotal, inputs);
    expect(result).toMatchObject({ tier: "run", inputs, outputs: ["25", "8", "15", "10"], proven: 1, dropped: 1 });
    // The or-keeps-zero ghost differs only on [0, 0, 0, 8], one Witness, so it is dropped.
    expect(result.ghosts.map((g) => [g.rule, g.outputs])).toStrictEqual([["or-precedence", ["33", "8", "15", "15"]]]);
    // Four inputs, each run by the code and its two ghosts. A draw would add runs.
    expect(result.runs).toBe(12);
  });

  it("drops the inputs where tableSize throws and stores null where its ghost throws", () => {
    const tableSize = draftOf("src/booking.ts#tableSize");
    const inputs = prepared(tableSize.id);
    expect(inputs).toStrictEqual(["[2, 2, 0]"]);

    const table = runInputs(quickjs, tableSize, planInputs(tableSize, inputs));
    const failed = table.rows.filter((row) => !row.real.ok);
    expect(failed.map((row) => row.args)).toStrictEqual(["[1, 2, 2]", "[2, 1, 2]", "[2, 2, 1]", "[2, 2, 2]"]);
    for (const row of failed) {
      expect(row.real).toMatchObject({ ok: false, kind: "error", message: "Error: A table seats at most 4 people." });
    }

    const result = proveRoom(quickjs, tableSize, inputs);
    expect(result.tier).toBe("run");
    for (const row of failed) expect(result.inputs).not.toContain(row.args);
    expect(result.outputs).toHaveLength(result.inputs.length);
    expect(result.inputs[0]).toBe("[2, 2, 0]");
    expect(result.outputs[0]).toBe("4");
    // The or-precedence ghost seats 2 + 2 + (0 || 1) = 5 and throws.
    expect(result.ghosts.map((g) => g.rule)).toStrictEqual(["or-precedence", "or-keeps-zero"]);
    const outputs = result.ghosts[0].outputs ?? [];
    expect(outputs).toHaveLength(result.inputs.length);
    expect(outputs[0]).toBeNull();
    expect(outputs.slice(1).every((value) => value !== null)).toBe(true);
  });

  it("sets leagueTable to read with the first failure's message", () => {
    const leagueTable = draftOf("src/race.ts#leagueTable");
    expect(proveRoom(quickjs, leagueTable, [])).toMatchObject({
      tier: "read",
      why: "Error: A league needs at least 4 teams.",
      inputs: [],
      outputs: [],
      ghosts: [],
      proven: 0,
      dropped: 1,
    });

    // A prepared input comes first in input order, so its failure gives the reason.
    const first = runInSandbox(quickjs, { bundle: leagueTable.bundle as string, args: "[null]" });
    expect(first.ok).toBe(false);
    const result = proveRoom(quickjs, leagueTable, ["[null]"]);
    expect(result.tier).toBe("read");
    expect(result.why).toBe(first.ok ? undefined : first.message);
    expect(result.why).not.toBe("Error: A league needs at least 4 teams.");
  });

  it("drops the lastDigits ghost, which finds no Witness even after the draw", () => {
    const lastDigits = draftOf("src/digits.ts#lastDigits");
    const first = runInputs(quickjs, lastDigits, planInputs(lastDigits, []));
    const drawn = drawWitnesses(quickjs, lastDigits, first);
    expect(drawn.runs).toBeGreaterThan(first.runs);
    expect(drawn.rows.some((row) => row.witness[0])).toBe(false);
    expect(proveRoom(quickjs, lastDigits, [])).toMatchObject({ tier: "run", ghosts: [], proven: 0, dropped: 1 });
  });

  it("adds the shortest new Witnesses from the seeded draw to a chosen topScores ghost, the same on two runs", async () => {
    // A chosen ghost of topScores that sorts as numbers only for lists longer than 3, so no
    // candidate is a Witness and the draw must find them.
    const id = "src/leaderboard.ts#topScores";
    const splice = {
      line: 3,
      before: "  return scores.sort().reverse();",
      after: "  return scores.length > 3 ? scores.sort((a, b) => a - b).reverse() : scores.sort().reverse();",
    };
    const chosen: RoomDraft = { ...draftOf(id), ghosts: [await ghostDraft(fixture, id, "sort-numeric", splice)] };
    const first = runInputs(quickjs, chosen, planInputs(chosen, []));
    expect(first.rows.some((row) => row.witness[0])).toBe(false);

    // The expected Witnesses, found here by running each drawn list in QuickJS, shortest first.
    const run = (bundle: string, args: string) => runInSandbox(quickjs, { bundle, args, timeoutMs: GENERATED_BUDGET_MS });
    const differs = (args: string) => {
      const real = run(chosen.bundle as string, args);
      const ghost = run(chosen.ghosts[0].bundle, args);
      return real.ok && ghost.ok && !grade(decode(real.value), decode(ghost.value)).equal;
    };
    const tried = first.rows.map((row) => row.args);
    const expected: string[] = [];
    for (const args of [...(drawArgs(chosen.params) ?? [])].sort((a, b) => a.length - b.length)) {
      if (expected.length === 2) break;
      if ([...tried, ...expected].some((t) => argsEqual(quickjs, t, args))) continue;
      if (differs(args)) expected.push(args);
    }
    expect(expected).toHaveLength(2);

    const once = proveRoom(quickjs, chosen, []);
    const twice = proveRoom(quickjs, chosen, []);
    expect(once).toMatchObject({ tier: "run", proven: 1, dropped: 0 });
    expect(once.inputs.slice(0, 2)).toStrictEqual(expected);
    expect(twice.inputs).toStrictEqual(once.inputs);
    expect(twice.ghosts).toStrictEqual(once.ghosts);
  });
});
