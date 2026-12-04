// Display text for a decoded value, written like a JavaScript value. Two values that grade
// different never show the same text, except a string that already holds marker text like <TAB>.
import { FN_VALUE } from "../engine/encode.ts";
import { showInvisible } from "../engine/invisible.ts";

// The kinds in the order grade.ts finds them, so FN_VALUE never shows as a plain object.
export function showValue(value: unknown): string {
  if (value === null) return "null";
  if (value === FN_VALUE) return "a function";
  if (Array.isArray(value)) return showArray(value);
  if (value instanceof Map) {
    const entries = [...value].map(([key, item]) => showArray([key, item]));
    return entries.length === 0 ? "new Map()" : "new Map([" + entries.join(", ") + "])";
  }
  if (value instanceof Set) {
    const items = [...value].map((item) => showValue(item));
    return items.length === 0 ? "new Set()" : "new Set([" + items.join(", ") + "])";
  }
  if (value instanceof Date) {
    // toISOString throws for an invalid date.
    if (Number.isNaN(value.getTime())) return "new Date(NaN)";
    return 'new Date("' + value.toISOString() + '")';
  }
  if (typeof value === "string") return showString(value);
  if (typeof value === "bigint") return String(value) + "n";
  if (typeof value === "object") return showObject(value as Record<string, unknown>);
  // String writes undefined, true, NaN and Infinity as JavaScript does but turns -0 into 0.
  return Object.is(value, -0) ? "-0" : String(value);
}

// A hole is an empty slot, as in [1, , 3]. A literal drops one comma at the end, so a hole
// at the end needs one more: [1, ,] has length 2.
function showArray(list: unknown[]): string {
  const items: string[] = [];
  for (let i = 0; i < list.length; i++) {
    items.push(Object.hasOwn(list, i) ? showValue(list[i]) : "");
  }
  const end = list.length > 0 && !Object.hasOwn(list, list.length - 1) ? "," : "";
  return "[" + items.join(", ") + end + "]";
}

function showObject(object: Record<string, unknown>): string {
  const entries = Object.keys(object).map((key) => showKey(key) + ": " + showValue(object[key]));
  return entries.length === 0 ? "{}" : "{ " + entries.join(", ") + " }";
}

// A plain name shows bare and any other key in quotes. In a literal, __proto__: 1 and
// "__proto__": 1 both set the prototype instead of making a key, so that key shows
// as ["__proto__"].
function showKey(key: string): string {
  if (key === "__proto__") return '["__proto__"]';
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : showString(key);
}

// Quotes and backslashes get a backslash, so where a string ends is never in doubt. Invisible
// characters get the grader's markers. A lone surrogate, half of a character such as an emoji,
// would draw as a broken glyph, so it gets a marker in the same <U+XXXX> form.
function showString(text: string): string {
  const marked = showInvisible(text).replace(
    /\p{Cs}/gu,
    (ch) => "<U+" + ch.charCodeAt(0).toString(16).toUpperCase() + ">",
  );
  return '"' + marked.replace(/["\\]/g, "\\$&") + '"';
}
