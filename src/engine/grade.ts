// The grader in design.md. It compares two decoded values and finds the first path that differs.
import { FN_VALUE } from "./encode.ts";
import { showInvisible } from "./invisible.ts";

export type GradeResult = { equal: boolean; where?: string };

type Plain = Record<string, unknown>;

// where is set only when the values differ. It is "" when they differ as a whole.
export function grade(expected: unknown, answer: unknown): GradeResult {
  const where = diff(expected, answer);
  return where === undefined ? { equal: true } : { equal: false, where };
}

// The kinds in design.md. typeof gives number, bigint, string, boolean, undefined
// and object, which here is a plain object.
function kindOf(value: unknown): string {
  if (value === null) return "null";
  if (value === FN_VALUE) return "function";
  if (Array.isArray(value)) return "array";
  if (value instanceof Map) return "map";
  if (value instanceof Set) return "set";
  if (value instanceof Date) return "date";
  return typeof value;
}

// The path below a and b to the first difference. It is undefined when they are equal.
function diff(a: unknown, b: unknown): string | undefined {
  const kind = kindOf(a);
  if (kind !== kindOf(b)) return "";
  if (kind === "array") return diffArray(a as unknown[], b as unknown[]);
  if (kind === "object") return diffObject(a as Plain, b as Plain);
  return sameWhole(kind, a, b) ? undefined : "";
}

function same(a: unknown, b: unknown): boolean {
  return diff(a, b) === undefined;
}

// A hole matches only a hole. When the lengths differ, the index where the shorter one ends differs.
function diffArray(a: unknown[], b: unknown[]): string | undefined {
  const shorter = Math.min(a.length, b.length);
  for (let i = 0; i < shorter; i++) {
    if (Object.hasOwn(a, i) !== Object.hasOwn(b, i)) return "[" + i + "]";
    const inner = diff(a[i], b[i]);
    if (inner !== undefined) return "[" + i + "]" + inner;
  }
  return a.length === b.length ? undefined : "[" + shorter + "]";
}

// Key order does not matter. A missing key differs from a key set to undefined.
function diffObject(a: Plain, b: Plain): string | undefined {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  const inB = new Set(keysB);
  for (const key of keysA) {
    if (!inB.has(key)) return "." + showInvisible(key);
    const inner = diff(a[key], b[key]);
    if (inner !== undefined) return "." + showInvisible(key) + inner;
  }
  const inA = new Set(keysA);
  const extra = keysB.find((key) => !inA.has(key));
  return extra === undefined ? undefined : "." + showInvisible(extra);
}

// Kinds compared whole, so a difference points at the value itself. Members of a Map or a Set
// have no fixed place to point at.
function sameWhole(kind: string, a: unknown, b: unknown): boolean {
  switch (kind) {
    case "number":
      return sameNumber(a as number, b as number);
    case "map":
      return pairUp(
        [...(a as Map<unknown, unknown>)],
        [...(b as Map<unknown, unknown>)],
        sameEntry,
      );
    case "set":
      return pairUp([...(a as Set<unknown>)], [...(b as Set<unknown>)], same);
    case "date":
      // Object.is calls two invalid dates equal, because both times are NaN.
      return Object.is((a as Date).getTime(), (b as Date).getTime());
    case "null":
    case "undefined":
    case "function":
      return true;
    default:
      return a === b;
  }
}

function sameNumber(a: number, b: number): boolean {
  if (a === b) return true; // this also makes -0 equal 0
  if (Number.isNaN(a) && Number.isNaN(b)) return true;
  // Infinity is not an integer, so it would pass the bound below, which is then Infinity too.
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  if (Number.isInteger(a) && Number.isInteger(b)) return false;
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}

// A Map entry matches only when its key and its value both match.
function sameEntry(a: [unknown, unknown], b: [unknown, unknown]): boolean {
  return same(a[0], b[0]) && same(a[1], b[1]);
}

// True when each member of a pairs with its own matching member of b. A member with no free
// match may take one that an earlier member holds, if that member can move to another. So
// neither the order nor two members that equal each other can change the result.
function pairUp<T>(a: T[], b: T[], match: (x: T, y: T) => boolean): boolean {
  if (a.length !== b.length) return false;
  if (a.every((x, i) => match(x, b[i]))) return true; // the same order pairs at once
  const holder = b.map(() => -1);
  const place = (i: number, tried: Set<number>): boolean => {
    for (let j = 0; j < b.length; j++) {
      if (tried.has(j) || !match(a[i], b[j])) continue;
      tried.add(j);
      if (holder[j] === -1 || place(holder[j], tried)) {
        holder[j] = i;
        return true;
      }
    }
    return false;
  };
  for (let i = 0; i < a.length; i++) {
    if (!place(i, new Set())) return false;
  }
  return true;
}
