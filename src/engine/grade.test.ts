import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { valueArb } from "../../tests/value-arb.ts";
import { decode, encode, FN_VALUE } from "./encode.ts";
import { grade } from "./grade.ts";
import { showInvisible } from "./invisible.ts";

type Pair = [unknown, unknown];
type Change = "order" | "nudge" | "drop";

// Random choices from a seed that fast-check makes, so a failing pair replays and shrinks.
function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

// The items in a random order. In "drop" mode the last one is sometimes left out.
function reorder<T>(items: T[], rand: () => number, change: Change): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  if (change === "drop" && out.length > 0 && rand() < 0.5) out.pop();
  return out;
}

// Moves a number well within the grader's tolerance, just inside it or just past it.
function nudge(n: number, rand: () => number): number {
  if (!Number.isFinite(n)) return n;
  const share = [0.5, 1 - 1e-6, 1 + 1e-6][Math.floor(rand() * 3)];
  const sign = rand() < 0.5 ? -1 : 1;
  return n + sign * share * 1e-9 * Math.max(1, Math.abs(n));
}

// A copy of v with each Map, Set and object in a random order. "nudge" also moves its numbers.
// "drop" also takes a member out of some containers, which leaves a hole in an array.
function rebuild(v: unknown, rand: () => number, change: Change): unknown {
  const copy = (item: unknown): unknown => rebuild(item, rand, change);
  if (typeof v === "number") return change === "nudge" ? nudge(v, rand) : v;
  if (v === null || typeof v !== "object" || v instanceof Date) return v;
  if (Array.isArray(v)) {
    const out: unknown[] = new Array(v.length);
    v.forEach((item, i) => {
      out[i] = copy(item);
    });
    if (change === "drop" && out.length > 0 && rand() < 0.5) {
      delete out[Math.floor(rand() * out.length)];
    }
    return out;
  }
  if (v instanceof Map) {
    const members = reorder([...v], rand, change);
    return new Map(members.map(([key, item]) => [copy(key), copy(item)] as const));
  }
  if (v instanceof Set) return new Set(reorder([...v], rand, change).map(copy));
  const entries = reorder(Object.entries(v), rand, change);
  return Object.fromEntries(entries.map(([key, item]) => [key, copy(item)]));
}

// One value and a copy of it with one kind of change.
function nearCopy(change: Change): fc.Arbitrary<Pair> {
  return fc
    .tuple(valueArb, fc.integer())
    .map(([v, seed]): Pair => [v, rebuild(v, randomFrom(seed), change)]);
}

// Two values made apart almost never grade equal. So most pairs are one value and a near copy:
// its decoded form, its members in another order, its numbers nudged or a member dropped.
const pairArb: fc.Arbitrary<Pair> = fc.oneof(
  fc.tuple(valueArb, valueArb),
  valueArb.map((v): Pair => [v, decode(encode(v))]),
  nearCopy("order"),
  nearCopy("nudge"),
  nearCopy("drop"),
);

// A finite number that is not an integer, from 1e-15 up to near 2 ** 52, with either sign.
// From 2 ** 52 up every number is an integer.
const nonInteger: fc.Arbitrary<number> = fc
  .tuple(
    fc.double({ min: 1, max: 10, noNaN: true }),
    fc.integer({ min: -15, max: 15 }),
    fc.boolean(),
  )
  .map(([digits, power, negative]) => (negative ? -digits : digits) * 10 ** power)
  .filter((x) => !Number.isInteger(x));

// Object keys, most of them not integer like. JavaScript lists integer like keys such as "0"
// first in number order, so only the other keys can change place. "-1", "01" and "1.5" are
// not integer like.
const objectKey: fc.Arbitrary<string> = fc.oneof(
  { arbitrary: fc.string({ maxLength: 4 }), weight: 3 },
  { arbitrary: fc.constantFrom("__proto__", "constructor", "", "-1", "01", "1.5"), weight: 2 },
  { arbitrary: fc.constantFrom("0", "1", "42"), weight: 1 },
);

// A plain object with two to six keys and any values. Some have a null prototype.
const plainObject: fc.Arbitrary<Record<string, unknown>> = fc.dictionary(objectKey, valueArb, {
  minKeys: 2,
  maxKeys: 6,
});

// A key from objectKey or a short key made mostly of invisible characters, which where shows
// as markers.
const markedKey: fc.Arbitrary<string> = fc.oneof(
  objectKey,
  fc.string({
    unit: fc.constantFrom("a", " ", "\u00A0", "\t", "\n", "\u200B", "\u2009", "\u0007"),
    minLength: 1,
    maxLength: 3,
  }),
);

// A plain object with one to six keys and k, one of its own keys.
const objectAndKey: fc.Arbitrary<[Record<string, unknown>, string]> = fc
  .tuple(fc.dictionary(markedKey, valueArb, { minKeys: 1, maxKeys: 6 }), fc.nat())
  .map(([o, n]): [Record<string, unknown>, string] => {
    const keys = Object.keys(o);
    return [o, keys[n % keys.length]];
  });

// A container to put a value in: an array with other members around it or an object with
// other keys. Both values in a test get the same other members.
type Place =
  | { container: "array"; others: unknown[]; at: number }
  | { container: "object"; others: Record<string, unknown>; key: string };

const placeArb: fc.Arbitrary<Place> = fc.oneof(
  fc.record(
    {
      container: fc.constant("array" as const),
      others: fc.array(valueArb, { maxLength: 3 }),
      at: fc.nat({ max: 3 }),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      container: fc.constant("object" as const),
      others: fc.dictionary(objectKey, valueArb, { maxKeys: 3 }),
      key: markedKey,
    },
    { noNullPrototype: true },
  ),
);

// Puts the value in each place in turn, the first place innermost. Returns the result and the
// path to the value, written the way grade's where writes it.
function nest(value: unknown, places: Place[]): [unknown, string] {
  let outer = value;
  let path = "";
  for (const place of places) {
    if (place.container === "array") {
      const at = place.at % (place.others.length + 1);
      outer = [...place.others.slice(0, at), outer, ...place.others.slice(at)];
      path = "[" + at + "]" + path;
    } else {
      // The value comes last, so it wins over another member with the same key.
      outer = Object.fromEntries([...Object.entries(place.others), [place.key, outer]]);
      path = "." + showInvisible(place.key) + path;
    }
  }
  return [outer, path];
}

// The plan for an array with one to six indexes, each a hole or a value. At least one index
// is a hole. It can be the last one, where a hole adds to length but leaves no element.
type Slot = { hole: boolean; value: unknown };

const slotsArb: fc.Arbitrary<Slot[]> = fc
  .tuple(fc.array(fc.tuple(fc.boolean(), valueArb), { minLength: 1, maxLength: 6 }), fc.nat())
  .map(([parts, n]) =>
    // n picks one index that is a hole for sure.
    parts.map(([hole, value], i): Slot => ({ hole: hole || i === n % parts.length, value })),
  );

// The planned array, new on each call. A hole stays a hole or with "fill" becomes an own
// element set to undefined.
function fromSlots(slots: Slot[], holes: "keep" | "fill"): unknown[] {
  const out: unknown[] = new Array(slots.length);
  slots.forEach((slot, i) => {
    if (!slot.hole) out[i] = slot.value;
    else if (holes === "fill") out[i] = undefined;
  });
  return out;
}

// The indexes below length that hold no element.
function holesOf(list: unknown[]): number[] {
  const holes: number[] = [];
  for (let i = 0; i < list.length; i++) {
    if (!Object.hasOwn(list, i)) holes.push(i);
  }
  return holes;
}

// Non integers 0.6 of the grader's bound apart. Each one matches only its neighbors: the first
// matches the second and the second the third, but the first and the third do not match. So a
// pairing that keeps the first match it finds can get stuck.
const nearNumbers = [0, 1, 2, 3].map((k) => 1.5 + k * 0.9e-9);

// A new copy of v that grades equal to it. Its arrays, objects, Maps, Sets and Dates are new.
function twinOf(v: unknown): unknown {
  return decode(encode(v));
}

// Up to four members from arb, some of them followed by a twin. In half the runs the near
// members come last. So two members often grade equal without being the same reference, like
// two separate { a: 1 } objects.
function membersArb(arb: fc.Arbitrary<unknown>, near: unknown[]): fc.Arbitrary<unknown[]> {
  return fc
    .tuple(fc.array(fc.tuple(arb, fc.boolean()), { maxLength: 4 }), fc.boolean())
    .map(([parts, withNear]) => [
      ...parts.flatMap(([member, twin]) => (twin ? [member, twinOf(member)] : [member])),
      ...(withNear ? near : []),
    ]);
}

// The members of a Map are its entries. A twin of an entry has a twin key and a twin value.
type Collection = Map<unknown, unknown> | Set<unknown>;

const mapArb: fc.Arbitrary<Collection> = membersArb(
  fc.tuple(valueArb, valueArb),
  nearNumbers.map((x) => [x, x]),
).map((entries) => new Map(entries as [unknown, unknown][]));

const setArb: fc.Arbitrary<Collection> = membersArb(valueArb, nearNumbers).map(
  (members) => new Set(members),
);

// A new Map or Set, the same kind as c, with these members in this order.
function sameKind(c: Collection, members: unknown[]): Collection {
  return c instanceof Map ? new Map(members as [unknown, unknown][]) : new Set(members);
}

// A member of c changed to r. In a Map, r takes the place of the key or of the value.
function changeMember(c: Collection, member: unknown, r: unknown, inKey: boolean): unknown {
  if (!(c instanceof Map)) return r;
  const [key, value] = member as [unknown, unknown];
  return inKey ? [r, value] : [key, r];
}

// The twelve kinds in design.md. The test names the kind of each value it makes, so it does
// not rely on how grade finds a kind.
type Kind =
  | "number"
  | "BigInt"
  | "string"
  | "boolean"
  | "null"
  | "undefined"
  | "array"
  | "plain object"
  | "Map"
  | "Set"
  | "Date"
  | "function";

type Labeled = { kind: Kind; value: unknown };
type KindPair = [Labeled, Labeled];

const listArb: fc.Arbitrary<unknown[]> = fc.array(valueArb, { maxLength: 3 });
const smallObjectArb: fc.Arbitrary<Record<string, unknown>> = fc.dictionary(objectKey, valueArb, {
  maxKeys: 3,
});
const anyMapArb: fc.Arbitrary<Map<unknown, unknown>> = fc
  .array(fc.tuple(valueArb, valueArb), { maxLength: 3 })
  .map((entries) => new Map(entries));
// Valid dates, the epoch and an invalid date.
const dateArb: fc.Arbitrary<Date> = fc.oneof(
  fc.date(),
  fc.constantFrom(0, NaN).map((time) => new Date(time)),
);

// One generator per kind. tests/value-arb.ts makes no functions, so the function kind is
// FN_VALUE, the marker decode gives for a function.
const kindArbs: Record<Kind, fc.Arbitrary<unknown>> = {
  number: fc.oneof(fc.constantFrom(0, -0, NaN, Infinity, -Infinity), fc.double()),
  BigInt: fc.bigInt(),
  string: fc.string({ maxLength: 4 }),
  boolean: fc.boolean(),
  null: fc.constant(null),
  undefined: fc.constant(undefined),
  array: fc.oneof(listArb, fc.sparseArray(valueArb, { maxLength: 4 })),
  "plain object": smallObjectArb,
  Map: anyMapArb,
  Set: listArb.map((members) => new Set(members)),
  Date: dateArb,
  function: fc.constant(FN_VALUE),
};

// A value of any kind, each kind as likely as any other.
const labeledArb: fc.Arbitrary<Labeled> = fc.oneof(
  ...(Object.keys(kindArbs) as Kind[]).map((kind) =>
    kindArbs[kind].map((value): Labeled => ({ kind, value })),
  ),
);

function pairOf(kindA: Kind, a: unknown, kindB: Kind, b: unknown): KindPair {
  return [
    { kind: kindA, value: a },
    { kind: kindB, value: b },
  ];
}

// Pairs a careless grader might call equal, such as 0 and 0n, [] and {} or a Map and an
// object with the same entries.
const nearMissArb: fc.Arbitrary<KindPair> = fc.oneof(
  fc.oneof(fc.constant(0), fc.integer()).map((n) => pairOf("number", n, "BigInt", BigInt(n))),
  fc.oneof(fc.constant(1), fc.double()).map((x) => pairOf("string", String(x), "number", x)),
  fc.constant(pairOf("null", null, "undefined", undefined)),
  listArb.map((list) => pairOf("array", list, "plain object", { ...list })),
  smallObjectArb.map((o) => pairOf("Map", new Map(Object.entries(o)), "plain object", o)),
  listArb.map((list) => {
    const set = new Set(list);
    return pairOf("Set", set, "array", [...set]);
  }),
  anyMapArb.map((map) => pairOf("Map", map, "Set", new Set(map))),
  dateArb.map((date) => pairOf("Date", date, "number", date.getTime())),
  fc.constant(pairOf("function", FN_VALUE, "plain object", { kind: "function" })),
);

// Most pairs are two different kinds picked at random, so every pair of kinds can come up.
// The rest are near misses.
const kindPairArb: fc.Arbitrary<KindPair> = fc.oneof(
  { arbitrary: fc.tuple(labeledArb, labeledArb).filter(([a, b]) => a.kind !== b.kind), weight: 3 },
  { arbitrary: nearMissArb, weight: 1 },
);

// A step into a Map or a Set from Property 8: the value takes the place of the member at at.
// In a Map it takes the place of that entry's key or its value.
type CollectionStep = {
  container: "Map key" | "Map value" | "Set member";
  collection: Collection;
  at: number;
};

// One step from a container to the value inside it.
type Step = Place | CollectionStep;

function collectionStep(
  container: CollectionStep["container"],
  collection: fc.Arbitrary<Collection>,
): fc.Arbitrary<CollectionStep> {
  return fc.record(
    {
      container: fc.constant(container),
      collection: collection.filter((c) => c.size > 0),
      at: fc.nat(),
    },
    { noNullPrototype: true },
  );
}

const mapKeyStep = collectionStep("Map key", mapArb);
const mapValueStep = collectionStep("Map value", mapArb);
const setMemberStep = collectionStep("Set member", setArb);

// The steps from the spot out, the first one innermost. With no steps the spot is the whole
// value. A Map key or a Set member never holds -0 itself, because Map and Set turn -0 into 0.
// So the spot sits in one of them only inside another step.
const stepsArb: fc.Arbitrary<Step[]> = fc.oneof(
  { arbitrary: fc.constant<Step[]>([]), weight: 1 },
  {
    arbitrary: fc
      .tuple(
        fc.oneof({ arbitrary: placeArb, weight: 2 }, mapValueStep),
        fc.array(fc.oneof(placeArb, mapKeyStep, mapValueStep, setMemberStep), { maxLength: 2 }),
      )
      .map(([first, rest]): Step[] => [first, ...rest]),
    weight: 4,
  },
);

// A new value with this value at the spot, built like nest. Also returns where grade reports a
// difference at the spot. Members of a Map or a Set have no place, so where stops at the
// outermost Map or Set.
function fillSpot(value: unknown, steps: Step[]): [unknown, string] {
  let outer = value;
  let where = "";
  for (const step of steps) {
    if (step.container === "array" || step.container === "object") {
      const [wrapped, path] = nest(outer, [step]);
      outer = wrapped;
      where = path + where;
    } else {
      const c = step.collection;
      const members: unknown[] = [...c];
      const at = step.at % members.length;
      const member = changeMember(c, members[at], outer, step.container === "Map key");
      outer = sameKind(c, members.with(at, member));
      where = "";
    }
  }
  return [outer, where];
}

// The value at the spot, found by following the steps from the outside in.
function spotOf(value: unknown, steps: Step[]): unknown {
  let inner = value;
  for (const step of steps.toReversed()) {
    if (step.container === "array") {
      inner = (inner as unknown[])[step.at % (step.others.length + 1)];
    } else if (step.container === "object") {
      inner = (inner as Record<string, unknown>)[step.key];
    } else {
      const member: unknown = [...(inner as Collection)][step.at % step.collection.size];
      if (step.container === "Set member") inner = member;
      else inner = (member as [unknown, unknown])[step.container === "Map key" ? 0 : 1];
    }
  }
  return inner;
}

describe("grade", () => {
  // Feature: run-and-grade, Property 2: Grade is reflexive
  // **Validates: Requirements 10.1, 10.2, 10.8, 10.11, 10.17**
  it("grades every value equal to itself", () => {
    fc.assert(
      fc.property(valueArb, (v) => {
        // grade has no same instance shortcut, so this still walks every part of v.
        expect(grade(v, v)).toEqual({ equal: true });
      }),
      { numRuns: 1000 },
    );
  });

  // Feature: run-and-grade, Property 3: Grade is symmetric
  // **Validates: Requirements 10.1**
  it("gives the same answer with the two values swapped", () => {
    const runs = 1000;
    let equal = 0;
    fc.assert(
      fc.property(pairArb, ([a, b]) => {
        const forward = grade(a, b).equal;
        expect(grade(b, a).equal).toBe(forward);
        if (forward) equal++;
      }),
      { numRuns: runs },
    );
    // Many pairs grade equal, so the property does not pass only because most pairs differ.
    expect(equal).toBeGreaterThan(runs / 4);
  });

  // Feature: run-and-grade, Property 4: Float tolerance for non integers
  // **Validates: Requirements 10.4**
  it("grades a non integer equal within one part in a billion and not equal far past it", () => {
    // Shares of the bound. x + delta rounds, so a delta right at the bound can land just past it.
    // So the near delta is at most half the bound and the far one at least 10 times it.
    const nearShare = fc.integer({ min: -500, max: 500 }).map((n) => n / 1000);
    const farShare = fc.oneof(
      fc.double({ min: -1e6, max: -10, noNaN: true }),
      fc.double({ min: 10, max: 1e6, noNaN: true }),
    );
    const runs = 1000;
    let moved = 0;
    fc.assert(
      fc.property(nonInteger, nearShare, farShare, (x, near, far) => {
        const bound = 1e-9 * Math.max(1, Math.abs(x));
        const answer = x + near * bound;
        expect(grade(x, answer).equal).toBe(true);
        expect(grade(x, x + far * bound).equal).toBe(false);
        if (answer !== x) moved++;
      }),
      { numRuns: runs },
    );
    // Most near answers are not x itself, so they grade equal because of the tolerance.
    expect(moved).toBeGreaterThan(runs / 2);
  });

  // Feature: run-and-grade, Property 5: Plain object key order does not matter
  // **Validates: Requirements 10.5**
  it("grades an object equal to the same entries in another key order", () => {
    const runs = 1000;
    let moved = 0;
    fc.assert(
      fc.property(plainObject, fc.integer(), (o, seed) => {
        const entries = reorder(Object.entries(o), randomFrom(seed), "order");
        // fromEntries keeps __proto__ an own key. The copy keeps the prototype, null or not.
        const copy: object = Object.setPrototypeOf(
          Object.fromEntries(entries),
          Object.getPrototypeOf(o),
        );
        expect(grade(o, copy)).toEqual({ equal: true });
        const keys = Object.keys(o);
        if (Object.keys(copy).some((key, i) => key !== keys[i])) moved++;
      }),
      { numRuns: runs },
    );
    // Most copies list their keys in another order, so the property does not pass only
    // because the order stayed the same.
    expect(moved).toBeGreaterThan(runs / 2);
  });

  // Feature: run-and-grade, Property 6: Missing key differs from an undefined key
  // **Validates: Requirements 10.6**
  it("grades a key set to undefined as different from the same key left out", () => {
    const runs = 1000;
    let nested = 0;
    fc.assert(
      fc.property(objectAndKey, fc.array(placeArb, { maxLength: 2 }), ([o, k], places) => {
        // fromEntries keeps every key an own key, __proto__ too. Both copies keep the
        // prototype, null or not.
        const entries = Object.entries(o);
        const proto: object | null = Object.getPrototypeOf(o);
        const withUndefined: object = Object.setPrototypeOf(
          Object.fromEntries(
            entries.map(([key, item]): [string, unknown] => [key, key === k ? undefined : item]),
          ),
          proto,
        );
        const removed: object = Object.setPrototypeOf(
          Object.fromEntries(entries.filter(([key]) => key !== k)),
          proto,
        );
        expect(Object.hasOwn(withUndefined, k)).toBe(true);
        expect(Object.hasOwn(removed, k)).toBe(false);
        const [a, path] = nest(withUndefined, places);
        const [b] = nest(removed, places);
        const where = path + "." + showInvisible(k);
        expect(grade(a, b)).toEqual({ equal: false, where });
        expect(grade(b, a)).toEqual({ equal: false, where });
        if (places.length > 0) nested++;
      }),
      { numRuns: runs },
    );
    // About a third of the runs check the rule at the top and the rest inside a container.
    expect(nested).toBeGreaterThan(runs / 2);
    expect(runs - nested).toBeGreaterThan(runs / 10);
  });

  // Feature: run-and-grade, Property 7: Array holes differ from undefined
  // **Validates: Requirements 10.7, 10.14**
  it("grades a hole as different from undefined and equal to a hole at the same index", () => {
    const runs = 1000;
    let endsInHole = 0;
    let valueBeforeHole = 0;
    let nested = 0;
    fc.assert(
      fc.property(slotsArb, fc.array(placeArb, { maxLength: 2 }), (slots, places) => {
        const holes = slots.flatMap((slot, i) => (slot.hole ? [i] : []));
        const array = fromSlots(slots, "keep");
        const same = fromSlots(slots, "keep");
        const filled = fromSlots(slots, "fill");
        // Each array keeps the planned length, also when it ends in a hole. Only filled has
        // no hole.
        expect([array, same, filled].map((list) => [list.length, holesOf(list)])).toEqual([
          [slots.length, holes],
          [slots.length, holes],
          [slots.length, []],
        ]);
        expect(same).not.toBe(array);
        const [a, path] = nest(array, places);
        const [b] = nest(same, places);
        const [c] = nest(filled, places);
        expect(grade(a, b)).toEqual({ equal: true });
        // Before the first hole both arrays hold the same values.
        const where = path + "[" + holes[0] + "]";
        expect(grade(a, c)).toEqual({ equal: false, where });
        expect(grade(c, a)).toEqual({ equal: false, where });
        if (slots[slots.length - 1].hole) endsInHole++;
        if (holes[0] > 0) valueBeforeHole++;
        if (places.length > 0) nested++;
      }),
      { numRuns: runs },
    );
    // Most arrays end in a hole and many hold a value before their first hole, so where is
    // not always [0]. About a third of the runs check the rule at the top and the rest inside
    // a container.
    expect(endsInHole).toBeGreaterThan(runs / 4);
    expect(valueBeforeHole).toBeGreaterThan(runs / 10);
    expect(nested).toBeGreaterThan(runs / 2);
    expect(runs - nested).toBeGreaterThan(runs / 10);
  });

  // Feature: run-and-grade, Property 8: Map and Set order does not matter
  // **Validates: Requirements 10.8, 10.11**
  it("grades a Map or a Set equal to the same members in another order", () => {
    const runs = 1000;
    for (const [kind, collectionArb] of [
      ["Map", mapArb],
      ["Set", setArb],
    ] as const) {
      let reordered = 0;
      let twins = 0;
      let changedTwin = 0;
      fc.assert(
        fc.property(
          collectionArb,
          fc.integer(),
          fc.array(placeArb, { maxLength: 2 }),
          fc.nat(),
          valueArb,
          fc.boolean(),
          (c, seed, places, n, replacement, inKey) => {
            const members: unknown[] = [...c];
            const order = reorder(members, randomFrom(seed), "order");
            const copy = sameKind(c, order);
            expect(copy.size).toBe(c.size);
            const [a, path] = nest(c, places);
            const [b] = nest(copy, places);
            expect(grade(a, b)).toEqual({ equal: true });
            expect(grade(b, a)).toEqual({ equal: true });
            // The grader first tries the members in the same order. Only when that fails
            // does it pair them one to one.
            if (members.some((m, i) => !grade(m, order[i]).equal)) reordered++;
            const hasTwin = (i: number): boolean =>
              members.some((m, j) => j !== i && grade(m, members[i]).equal);
            if (members.some((_, i) => hasTwin(i))) twins++;
            if (members.length === 0) return;
            // A copy with one member left out holds fewer members.
            const at = n % members.length;
            const [fewer] = nest(sameKind(c, members.toSpliced(at, 1)), places);
            expect(grade(a, fewer)).toEqual({ equal: false, where: path });
            expect(grade(fewer, a)).toEqual({ equal: false, where: path });
            // A copy with one member changed to a value that matches no member of c differs,
            // because nothing in c can pair with it. When the old member has a twin, a check
            // that lets two members share one partner would call the copy equal.
            const member = changeMember(c, members[at], replacement, inKey);
            if (members.some((m) => grade(m, member).equal)) return;
            if (hasTwin(at)) changedTwin++;
            const [other] = nest(sameKind(c, members.with(at, member)), places);
            expect(grade(a, other)).toEqual({ equal: false, where: path });
            expect(grade(other, a)).toEqual({ equal: false, where: path });
          },
        ),
        { numRuns: runs },
      );
      // In most runs the same order does not pair and two members are twins. In many runs
      // the changed member had a twin.
      expect(reordered, kind).toBeGreaterThan(runs / 2);
      expect(twins, kind).toBeGreaterThan(runs / 2);
      expect(changedTwin, kind).toBeGreaterThan(runs / 4);
    }
  });

  // Feature: run-and-grade, Property 9: Different kinds are never equal
  // **Validates: Requirements 10.12, 10.13, 10.16**
  it("grades two values of different kinds as different", () => {
    const runs = 2000;
    const kindPairs = new Set<string>();
    let nested = 0;
    fc.assert(
      fc.property(kindPairArb, fc.array(placeArb, { maxLength: 2 }), ([a, b], places) => {
        const [x, path] = nest(a.value, places);
        const [y] = nest(b.value, places);
        expect(grade(x, y)).toEqual({ equal: false, where: path });
        expect(grade(y, x)).toEqual({ equal: false, where: path });
        kindPairs.add([a.kind, b.kind].sort().join(" and "));
        if (places.length > 0) nested++;
      }),
      { numRuns: runs },
    );
    // Every one of the 66 pairs of the twelve kinds came up. About a third of the runs check
    // the pair at the top and the rest inside a container.
    expect(kindPairs.size).toBe(66);
    expect(nested).toBeGreaterThan(runs / 2);
    expect(runs - nested).toBeGreaterThan(runs / 10);
  });

  // Feature: run-and-grade, Property 10: Negative zero equals zero
  // **Validates: Requirements 10.3**
  it("grades -0 equal to 0 at any position in a value", () => {
    const runs = 1000;
    const seen: Record<string, number> = {};
    fc.assert(
      fc.property(stepsArb, (steps) => {
        const [minus, where] = fillSpot(-0, steps);
        const [zero] = fillSpot(0, steps);
        const [one] = fillSpot(1, steps);
        // The spot holds -0 on one side and 0 on the other. Only Object.is tells them apart.
        expect(Object.is(spotOf(minus, steps), -0)).toBe(true);
        expect(Object.is(spotOf(zero, steps), 0)).toBe(true);
        expect(grade(minus, zero)).toEqual({ equal: true });
        expect(grade(zero, minus)).toEqual({ equal: true });
        // A grader that skips the spot would call these equal too.
        expect(grade(minus, one)).toEqual({ equal: false, where });
        expect(grade(one, minus)).toEqual({ equal: false, where });
        const positions = steps.length === 0 ? ["top level"] : steps.map((step) => step.container);
        for (const position of new Set(positions)) seen[position] = (seen[position] ?? 0) + 1;
      }),
      { numRuns: runs },
    );
    // Each position came up in many runs: the top in about one run in five and the inside of a
    // Map key or a Set member in about one in six. A run counts once for each kind of step on
    // its path.
    for (const position of ["top level", "array", "object", "Map key", "Map value", "Set member"]) {
      expect(seen[position] ?? 0, position).toBeGreaterThan(runs / 10);
    }
  });
});
