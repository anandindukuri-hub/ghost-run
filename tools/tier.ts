// Decides each function's tier: "run" in the sandbox or "read" only, with a plain reason.
// Follows the call graph across files, so a function that reaches a read condition is read too.
import type { Resolved, Resolver } from "./imports.ts";
import type { Call, ParsedFile } from "./parse.ts";
import { PRIORITY, REASONS, scanFunction, topLevelNames } from "./conditions.ts";
import type { Condition, Reference } from "./conditions.ts";

export type Tier = { tier: "run" | "read"; why?: string };

// A use of a name leads to a repo function or straight to a condition.
type Target = { fn: string } | { condition: Condition };
type Binding = { specifier: string; imported: string };

const PACKAGE: Target = { condition: "package" };
const NETWORK: Target = { condition: "network" };

export function roomId(file: string, name: string): string {
  return `${file}#${name}`;
}

export function readTier(condition: Condition): Tier {
  return { tier: "read", why: REASONS[condition] };
}

function best(conditions: Iterable<Condition>): Condition | undefined {
  const set = new Set(conditions);
  return PRIORITY.find((c) => set.has(c));
}

function bindingsOf(f: ParsedFile): Map<string, Binding> {
  const out = new Map<string, Binding>();
  for (const imp of f.imports) {
    for (const b of imp.bindings) out.set(b.local, { specifier: imp.specifier, imported: b.imported });
  }
  return out;
}

function callReference(call: Call): Reference | null {
  if (call.kind === "plain") return { name: call.name, member: null };
  return call.object ? { name: call.object, member: call.name } : null;
}

// skipped lists the files the walk never reads. A use of one, or of any own file
// the Analyzer did not parse, counts as a call to the network.
export function decideTiers(files: ParsedFile[], resolver: Resolver, skipped: string[]): Map<string, Tier> {
  const byFile = new Map(files.map((f) => [f.file, f]));
  const skippedSet = new Set(skipped);
  const unread = (file: string) => skippedSet.has(file) || !byFile.has(file);
  const bindings = new Map(files.map((f) => [f.file, bindingsOf(f)]));
  const resolved = new Map<string, Resolved>();

  const resolve = (from: string, specifier: string): Resolved => {
    const key = `${from}\n${specifier}`;
    let r = resolved.get(key);
    if (!r) resolved.set(key, (r = resolver.resolve(from, specifier)));
    return r;
  };

  const allExports = (file: string): Target[] =>
    byFile.get(file)!.functions.filter((fn) => fn.exportName !== null).map((fn) => ({ fn: roomId(file, fn.name) }));

  const exportTargets = (file: string, name: string, seen: Set<string>): Target[] => {
    const key = roomId(file, name);
    if (seen.has(key)) return [];
    seen.add(key);
    if (unread(file)) return [NETWORK];
    const f = byFile.get(file)!;
    const fn = f.functions.find((x) => x.exportName === name);
    if (fn) return [{ fn: roomId(file, fn.name) }];
    for (const re of f.reExports) {
      const b = re.bindings.find((x) => x.exported === name);
      if (b) return importTargets(file, { specifier: re.specifier, imported: b.imported }, null, seen);
    }
    const local = bindings.get(file)!.get(name);
    if (local) return importTargets(file, local, null, seen);
    for (const re of f.reExports) {
      if (!re.bindings.some((x) => x.exported === "*")) continue;
      const r = resolve(file, re.specifier);
      const found = r.kind === "own" ? exportTargets(r.file, name, seen) : [];
      if (found.length > 0) return found;
    }
    return [];
  };

  const importTargets = (from: string, b: Binding, member: string | null, seen: Set<string>): Target[] => {
    const r = resolve(from, b.specifier);
    if (r.kind === "package") return [PACKAGE];
    if (r.kind !== "own") return [];
    if (unread(r.file)) return [NETWORK];
    if (b.imported !== "*") return exportTargets(r.file, b.imported, seen);
    return member === null ? allExports(r.file) : exportTargets(r.file, member, seen);
  };

  const referenceTargets = (f: ParsedFile, ref: Reference): Target[] => {
    const b = bindings.get(f.file)!.get(ref.name);
    if (b) return importTargets(f.file, b, ref.member, new Set());
    const fn = f.functions.find((x) => x.name === ref.name);
    return fn ? [{ fn: roomId(f.file, fn.name) }] : [];
  };

  // A package or skipped file called while the file loads makes every function in it read.
  const loadTime = (f: ParsedFile): Condition[] => {
    const out: Condition[] = [];
    for (const call of f.loadTimeCalls) {
      const ref = callReference(call);
      if (!ref || !bindings.get(f.file)!.has(ref.name)) continue;
      for (const t of referenceTargets(f, ref)) if ("condition" in t) out.push(t.condition);
    }
    return out;
  };

  const own = new Map<string, Set<Condition>>();
  const edges = new Map<string, string[]>();
  for (const f of files) {
    const top = topLevelNames(f.sourceFile);
    const fileConditions = loadTime(f);
    for (const fn of f.functions) {
      const id = roomId(f.file, fn.name);
      const scan = scanFunction(fn.node, top);
      const conditions = new Set([...scan.conditions, ...fileConditions]);
      const next: string[] = [];
      for (const ref of scan.references) {
        for (const t of referenceTargets(f, ref)) {
          if ("condition" in t) conditions.add(t.condition);
          else if (t.fn !== id) next.push(t.fn);
        }
      }
      own.set(id, conditions);
      edges.set(id, next);
    }
  }

  // Every condition reached through the call graph. The seen set handles cycles.
  const reached = (start: string): Condition[] => {
    const out: Condition[] = [];
    const seen = new Set([start]);
    const queue = [...(edges.get(start) ?? [])];
    while (queue.length > 0) {
      const id = queue.shift()!;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push(...(own.get(id) ?? []));
      queue.push(...(edges.get(id) ?? []));
    }
    return out;
  };

  const tiers = new Map<string, Tier>();
  for (const [id, conditions] of own) {
    const why = best(conditions) ?? best(reached(id));
    tiers.set(id, why ? readTier(why) : { tier: "run" });
  }
  return tiers;
}
