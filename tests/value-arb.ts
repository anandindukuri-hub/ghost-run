// The shared fast-check arbitrary for values that cross the sandbox boundary. It makes no
// functions, symbols or cycles, so every value it makes can be printed as a JavaScript literal.
import fc from "fast-check";

// Any code point including a lone surrogate, plus characters that are easy to get wrong.
const char = fc.oneof(
  fc.integer({ min: 0, max: 0x10ffff }).map((cp) => String.fromCodePoint(cp)),
  fc.constantFrom('"', "\\", "'", "\u2026", "\u00A0", "\u200B", "\t", "\n", "\uD800", "\uDFFF"),
);

// Short strings, some of them spelled like the encoding's own tags.
const str = fc.oneof(
  fc.string({ unit: char, maxLength: 6 }),
  fc.constantFrom("", "wait...", "undef", "fn", "NaN", "-0"),
);

// Object keys. "$t" clashes with the encoding and "__proto__" with how objects work, so those
// two come up most often. Some keys hold invisible characters.
const key = fc.oneof(
  fc.constantFrom("$t", "__proto__"),
  fc.constantFrom("v", "len", "constructor", "0", "", "a\u00A0b", "\u200B"),
  fc.string({ unit: char, maxLength: 3 }),
);

const num = fc.oneof(
  fc.constantFrom(NaN, -0, 0, Infinity, -Infinity),
  fc.integer({ min: -10, max: 10 }),
  fc.double(),
);

// fc.date() almost never makes an invalid date, so one comes from the fixed times: invalid,
// the epoch and the sandbox's frozen now.
const date = fc.oneof(
  fc.date(),
  fc.constantFrom(NaN, 0, 1767225600000).map((time) => new Date(time)),
);

const leaf = fc.oneof(
  fc.constantFrom(undefined, null, true, false),
  num,
  fc.bigInt({ min: -(2n ** 70n), max: 2n ** 70n }),
  str,
  date,
);

// Containers nest at most three deep. Deeper levels pick a leaf more often.
const tree = fc.letrec((tie) => ({
  value: fc.oneof(
    { maxDepth: 3, depthSize: "small", withCrossShrink: true },
    { arbitrary: leaf, weight: 6 },
    tie("array"),
    tie("holes"),
    tie("object"),
    tie("map"),
    tie("set"),
    tie("shared"),
  ),
  array: fc.array(tie("value"), { maxLength: 3 }),
  holes: fc.sparseArray(tie("value"), { maxLength: 5, maxNumElements: 3 }),
  // Every key is an own property, __proto__ too. Some objects have a null prototype.
  object: fc.dictionary(key, tie("value"), { maxKeys: 4 }),
  map: fc.map(tie("value"), tie("value"), { maxKeys: 3 }),
  set: fc.set(tie("value"), { maxLength: 3 }),
  // One value twice: a shared reference that is not a cycle.
  shared: tie("value").map((item) => [item, item]),
}));

export const valueArb: fc.Arbitrary<unknown> = tree.value;
