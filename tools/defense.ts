// The Defense_Planter: plants one hidden change in a copy of a function for the mock defense.
// Reads the syntax tree only. No type checking.
import ts from "typescript";
import { decode } from "../src/engine/encode.ts";
import { grade } from "../src/engine/grade.ts";
import type { RunResult } from "../src/engine/sandbox.ts";
import type { DefenseBug, Room, RuleId } from "../src/engine/types.ts";
import { bundleFunction } from "./bundle.ts";
import type { BundleContext } from "./bundle.ts";
import { applySplice, firstSplice, RULES } from "./ghosts.ts";
import type { Rule, Splice } from "./ghosts.ts";
import { GENERATED_BUDGET_MS } from "./inputs.ts";
import { runBundle } from "./node-sandbox.ts";
import type { ParsedFile, ParsedFunction } from "./parse.ts";

export const COMPARE_FLIP: RuleId = "compare-flip";

export type Change = { rule: RuleId; splice: Splice };

// Run functions that are not planted, most usedBy first, pack order on ties.
export function plantOrder(rooms: Room[]): Room[] {
  return rooms
    .filter((r) => r.tier === "run" && r.planted !== true)
    .sort((a, b) => b.usedBy - a.usedBy);
}

// compare-flip, then RULES in order, minus any rule id already a Ghost of the Room.
export function changeOrder(room: Room): RuleId[] {
  const taken = new Set(room.ghosts.map((g) => g.rule));
  return [COMPARE_FLIP, ...RULES.map((r) => r.id)].filter((id) => !taken.has(id));
}

// True when some input has an original that returned and a Copy that returned a result
// the Grader reports different or failed with "error" or "memory".
export function copyDiffers(original: (RunResult | null)[], copy: (RunResult | null)[]): boolean {
  const n = Math.min(original.length, copy.length);
  for (let i = 0; i < n; i++) {
    const a = original[i];
    const b = copy[i];
    if (a === null || b === null || !a.ok) continue;
    if (b.ok) {
      if (!grade(decode(a.value), decode(b.value)).equal) return true;
    } else if (b.kind === "error" || b.kind === "memory") {
      return true;
    }
  }
  return false;
}

// The flipped text for a comparison token, or null for any other token.
export function flipOperator(kind: ts.SyntaxKind): string | null {
  switch (kind) {
    case ts.SyntaxKind.GreaterThanToken:
      return ">=";
    case ts.SyntaxKind.GreaterThanEqualsToken:
      return ">";
    case ts.SyntaxKind.LessThanToken:
      return "<=";
    case ts.SyntaxKind.LessThanEqualsToken:
      return "<";
    default:
      return null;
  }
}

// The first comparison in source order, flipped.
export const compareFlip: Rule = (fn, source) =>
  firstSplice(fn, source, (node) => {
    if (!ts.isBinaryExpression(node)) return null;
    const op = node.operatorToken;
    const text = flipOperator(op.kind);
    if (text === null) return null;
    const start = op.getStart(source);
    return { at: start, start, end: op.end, text };
  });

export type Built = { code: string; bundle: string };

export type PlantSteps = {
  changes(room: Room): Change[];
  build(room: Room, change: Change): Promise<Built | null>;
  run(bundle: string, args: string): Promise<RunResult | null>;
};

async function runAll(steps: PlantSteps, bundle: string, inputs: string[]): Promise<(RunResult | null)[]> {
  const results: (RunResult | null)[] = [];
  for (const args of inputs) results.push(await steps.run(bundle, args));
  return results;
}

// The first Copy in try order that builds and differs, or none.
export async function plantDefense(rooms: Room[], steps: PlantSteps): Promise<DefenseBug[]> {
  for (const room of plantOrder(rooms)) {
    let original: (RunResult | null)[] | null = null;
    for (const change of steps.changes(room)) {
      const built = await steps.build(room, change);
      if (built === null) continue;
      original ??= await runAll(steps, room.bundle ?? "", room.inputs);
      const copy = await runAll(steps, built.bundle, room.inputs);
      if (copyDiffers(original, copy)) {
        return [{ roomId: room.id, rule: change.rule, line: change.splice.line, code: built.code, bundle: built.bundle }];
      }
    }
  }
  return [];
}

function ruleOf(id: RuleId): Rule | null {
  if (id === COMPARE_FLIP) return compareFlip;
  return RULES.find((r) => r.id === id)?.rule ?? null;
}

// The real steps: TypeScript nodes from files, bundleFunction with ctx, runBundle at 200 ms.
export function planterSteps(ctx: BundleContext, files: ParsedFile[]): PlantSteps {
  const find = (room: Room): { f: ParsedFile; fn: ParsedFunction } | null => {
    for (const f of files) {
      if (f.file !== room.file) continue;
      const fn = f.functions.find((x) => x.name === room.name);
      if (fn) return { f, fn };
    }
    return null;
  };
  return {
    changes(room) {
      const found = find(room);
      if (!found) return [];
      const list: Change[] = [];
      for (const id of changeOrder(room)) {
        const splice = ruleOf(id)?.(found.fn.node, found.f.sourceFile) ?? null;
        if (splice) list.push({ rule: id, splice });
      }
      return list;
    },
    async build(room, change) {
      const found = find(room);
      if (!found) return null;
      const { f, fn } = found;
      let changed: string;
      try {
        changed = applySplice(fn.code, fn.line, change.splice);
      } catch {
        return null;
      }
      const result = await bundleFunction(ctx, f.file, fn.name, fn.exportName, { line: fn.line, code: fn.code, changed });
      return result.ok ? { code: changed, bundle: result.bundle } : null;
    },
    async run(bundle, args) {
      try {
        return await runBundle({ bundle, args, timeoutMs: GENERATED_BUDGET_MS });
      } catch {
        return null;
      }
    },
  };
}
