import fc from "fast-check";
import type { QuickJSWASMModule } from "quickjs-emscripten-core";
import { assert, beforeAll, describe, expect, it } from "vitest";
import { valueArb } from "../../tests/value-arb.ts";
import { loadQuickJS } from "../../tools/node-sandbox.ts";
import { readAnswer } from "./answer.ts";
import { decode, encode } from "./encode.ts";
import { grade } from "./grade.ts";
import { holdsFunction, printValue } from "./literal.ts";

let quickjs: QuickJSWASMModule;

// Loaded before any test starts, so the 200 ms budget measures only the read.
beforeAll(async () => {
  quickjs = await loadQuickJS();
});

// Prints a value from valueArb as the JavaScript literal a student would type for it.
function printLiteral(v: unknown): string {
  if (v === undefined) return "undefined";
  // String gives NaN, Infinity and -Infinity as written but turns -0 into 0.
  if (typeof v === "number") return Object.is(v, -0) ? "-0" : String(v);
  if (typeof v === "bigint") return String(v) + "n";
  // JSON.stringify escapes quotes, line breaks and lone surrogates.
  if (typeof v === "string") return JSON.stringify(v);
  if (v === null || typeof v !== "object") return String(v);
  // An invalid date's time is NaN, so it prints as new Date(NaN).
  if (v instanceof Date) return "new Date(" + v.getTime() + ")";
  if (v instanceof Map) {
    const pairs = [...v].map(([key, item]) => printArray([key, item]));
    return "new Map([" + pairs.join(", ") + "])";
  }
  if (v instanceof Set) return "new Set(" + printArray([...v]) + ")";
  if (Array.isArray(v)) return printArray(v);
  // A null prototype object prints as {} too. A __proto__ key needs the computed form.
  // Without it the literal sets the prototype instead of a property.
  const entries = Object.keys(v).map((key) => {
    const name = key === "__proto__" ? '["__proto__"]' : JSON.stringify(key);
    return name + ": " + printLiteral((v as Record<string, unknown>)[key]);
  });
  return "{" + entries.join(", ") + "}";
}

// A hole prints as nothing between two commas, as in [1, , 3]. A literal drops one comma at
// the end, so a hole at the end needs one more: [1, ,] has length 2.
function printArray(v: unknown[]): string {
  const items: string[] = [];
  for (let i = 0; i < v.length; i++) items.push(Object.hasOwn(v, i) ? printLiteral(v[i]) : "");
  const end = v.length > 0 && !Object.hasOwn(v, v.length - 1) ? "," : "";
  return "[" + items.join(", ") + end + "]";
}

describe("readAnswer", () => {
  // Without brackets the commas make three list elements, not one value.
  it("10, 9, 2 without brackets asks for one value", () => {
    expect(readAnswer(quickjs, "10, 9, 2")).toStrictEqual({
      ok: false,
      message: "Type one value. Use [ ] for a list.",
    });
  });

  // Feature: run-and-grade, Property 12: Answer reader single value round trip
  // **Validates: Requirements 12.2, 12.5**
  it("reads a printed value back as one value that grades equal to it", () => {
    const runs = 1000;
    let commas = 0;
    fc.assert(
      fc.property(valueArb, (v) => {
        const text = printLiteral(v);
        const read = readAnswer(quickjs, text);
        expect(read).toEqual({ ok: true, value: expect.any(String) });
        assert(read.ok);
        expect(grade(v, decode(read.value))).toEqual({ equal: true });
        // grade treats -0 as 0. The same text as encode shows that a -0 was read as -0.
        expect(read.value).toBe(encode(v));
        if (text.includes(",")) commas++;
      }),
      { numRuns: runs },
    );
    // Many of these answers hold commas. Each one still reads as one value.
    expect(commas).toBeGreaterThan(runs / 10);
  });
});

describe("readAnswer and printValue", () => {
  // Feature: website-and-deploy, Property 4: The Value_Printer and the Answer_Reader round trip
  // **Validates: Requirements 19.7, 14.3, 18.2**
  it("reads the printed text of every Printable value back as a value that grades equal", () => {
    const printable = valueArb.filter((v) => !holdsFunction(v));
    fc.assert(
      fc.property(printable, (v) => {
        const read = readAnswer(quickjs, printValue(v));
        expect(read).toEqual({ ok: true, value: expect.any(String) });
        assert(read.ok);
        expect(grade(v, decode(read.value))).toEqual({ equal: true });
      }),
      { numRuns: 300 },
    );
  });
});
