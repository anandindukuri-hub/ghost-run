// The Value_Printer: prints a decoded value as JavaScript literal source text.
import { FN_VALUE } from "./encode.ts";
import { isInvisible } from "./invisible.ts";

const BARE_KEY = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const SHORT_ESCAPES = new Map<string, string>([
  ["\n", "\\n"],
  ["\r", "\\r"],
  ["\t", "\\t"],
  ['"', '\\"'],
  ["\\", "\\\\"],
]);

function hex(code: number): string {
  return code.toString(16).toUpperCase();
}

function isLoneSurrogate(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return ch.length === 1 && code >= 0xd800 && code <= 0xdfff;
}

function escapeChar(ch: string): string {
  const short = SHORT_ESCAPES.get(ch);
  if (short !== undefined) return short;
  const code = ch.codePointAt(0)!;
  if (isLoneSurrogate(ch) || (isInvisible(ch) && code <= 0xffff)) {
    return "\\u" + hex(code).padStart(4, "0");
  }
  if (isInvisible(ch)) return "\\u{" + hex(code) + "}";
  return ch;
}

// for...of walks code points and gives a lone surrogate as its own one unit string.
export function printString(text: string): string {
  let out = '"';
  for (const ch of text) out += escapeChar(ch);
  return out + '"';
}

function isDate(value: object): value is Date {
  return Object.prototype.toString.call(value) === "[object Date]";
}

function printKey(key: string): string {
  if (key === "__proto__") return '["__proto__"]';
  return BARE_KEY.test(key) ? key : printString(key);
}

function printArray(list: unknown[]): string {
  const items: string[] = [];
  for (let i = 0; i < list.length; i++) {
    items.push(Object.hasOwn(list, i) ? printValue(list[i]) : "");
  }
  // A hole at the end needs one more comma, or the literal would be one item short.
  const tail = list.length > 0 && !Object.hasOwn(list, list.length - 1) ? "," : "";
  return "[" + items.join(", ") + tail + "]";
}

function printObject(value: object): string {
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length === 0) return "{}";
  const entries = keys.map((key) => printKey(key) + ": " + printValue(record[key]));
  return "{ " + entries.join(", ") + " }";
}

function printNumber(n: number): string {
  if (Object.is(n, -0)) return "-0";
  return String(n);
}

export function printValue(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number") return printNumber(value);
  if (typeof value === "bigint") return String(value) + "n";
  if (typeof value === "string") return printString(value);
  if (value === FN_VALUE) throw new TypeError("A function value cannot be printed.");
  if (typeof value !== "object") throw new TypeError("This value cannot be printed.");
  if (Array.isArray(value)) return printArray(value);
  if (isDate(value)) {
    const time = value.getTime();
    return "new Date(" + (Number.isNaN(time) ? "NaN" : String(time)) + ")";
  }
  if (value instanceof Map) {
    if (value.size === 0) return "new Map()";
    const pairs = [...value].map(([k, v]) => "[" + printValue(k) + ", " + printValue(v) + "]");
    return "new Map([" + pairs.join(", ") + "])";
  }
  if (value instanceof Set) {
    if (value.size === 0) return "new Set()";
    return "new Set([" + [...value].map((item) => printValue(item)).join(", ") + "])";
  }
  return printObject(value);
}

export function holdsFunction(value: unknown): boolean {
  if (value === FN_VALUE) return true;
  if (value === null || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some((item) => holdsFunction(item));
  if (value instanceof Map) {
    return [...value].some(([k, v]) => holdsFunction(k) || holdsFunction(v));
  }
  if (value instanceof Set) return [...value].some((item) => holdsFunction(item));
  if (isDate(value)) return false;
  return Object.values(value).some((item) => holdsFunction(item));
}
