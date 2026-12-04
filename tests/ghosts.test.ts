import fc from "fast-check";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { applySplice, ghostsFor, RULES } from "../tools/ghosts.ts";

// One line of code text: anything but a line break.
const lineArb = fc.string({ maxLength: 40 }).map((s) => s.replace(/[\r\n]/g, ""));

describe("applySplice", () => {
  // Feature: ghosts-and-mirror, Property 1: A ghost changes exactly one line
  // **Validates: Requirements 1.1, 1.3**
  it("changes only the spliced line and puts after on it", () => {
    fc.assert(
      fc.property(
        fc.array(lineArb, { minLength: 2, maxLength: 20 }),
        fc.integer({ min: 1, max: 10_000 }),
        fc.nat(),
        lineArb,
        fc.boolean(),
        (lines, roomLine, pick, after, crlf) => {
          const index = pick % lines.length;
          const eol = crlf ? "\r\n" : "\n";
          const code = lines.join(eol);
          const splice = { line: roomLine + index, before: lines[index], after };

          const result = applySplice(code, roomLine, splice).split(eol);

          expect(result).toHaveLength(lines.length);
          result.forEach((line, i) => {
            expect(line).toBe(i === index ? after : lines[i]);
          });
        },
      ),
      { numRuns: 200 },
    );
  });

  // Feature: mock-defense-and-brief, Property 1: A splice keeps the line count and every other line
  // **Validates: Requirements 3.6, 3.7**
  it("throws or keeps the line count and every other line", () => {
    const breakArb = fc.constantFrom("\n", "\r", "\u2028", "\u2029");
    // after: a plain line or a line with a break put somewhere inside it.
    const afterArb = fc.oneof(
      lineArb,
      fc.tuple(lineArb, breakArb, fc.nat()).map(([s, br, at]) => {
        const i = at % (s.length + 1);
        return s.slice(0, i) + br + s.slice(i);
      }),
    );
    fc.assert(
      fc.property(
        fc.array(lineArb, { minLength: 2, maxLength: 20 }),
        fc.boolean(),
        fc.integer({ min: 1, max: 10_000 }),
        fc.oneof(fc.constant(0), fc.nat({ max: 25 }), fc.integer({ min: -5, max: -1 })),
        fc.constantFrom("same", "prefix", "random"),
        lineArb,
        afterArb,
        (lines, crlf, roomLine, offset, beforeKind, extra, after) => {
          const code = lines.join(crlf ? "\r\n" : "\n");
          const codeLines = code.split("\n");
          const line = roomLine + offset;
          const current = (codeLines[offset] ?? "").replace(/\r$/, "");
          // prefix: text before the function starts, which after keeps too.
          const before =
            beforeKind === "same" ? current : beforeKind === "prefix" ? extra + current : extra;
          const spliceAfter = beforeKind === "prefix" ? extra + after : after;
          const splice = { line, before, after: spliceAfter };

          let result: string;
          try {
            result = applySplice(code, roomLine, splice);
          } catch {
            return;
          }

          const out = result.split("\n");
          expect(out).toHaveLength(codeLines.length);
          const index = splice.line - roomLine;
          expect(index).toBeGreaterThanOrEqual(0);
          expect(index).toBeLessThan(codeLines.length);
          out.forEach((text, i) => {
            if (i !== index) expect(text).toBe(codeLines[i]);
          });
          const cr = codeLines[index].endsWith("\r") ? "\r" : "";
          const changed = out[index];
          expect(changed.endsWith(cr)).toBe(true);
          const body = cr ? changed.slice(0, -1) : changed;
          expect(body).not.toMatch(/[\n\r\u2028\u2029]/);
          const lead = splice.before.slice(0, splice.before.length - current.length);
          expect(splice.after).toBe(lead + body);
          if (index > 0) expect(body).toBe(splice.after);
        },
      ),
      { numRuns: 300 },
    );
  });

  it("throws when the change holds a line break", () => {
    const code = "function f() {\n  return 1;\n}";
    for (const br of ["\n", "\r", "\u2028", "\u2029"]) {
      const splice = { line: 11, before: "  return 1;", after: `  return${br}2;` };
      expect(() => applySplice(code, 10, splice)).toThrow("Line 11 of the change holds a line break.");
    }
  });
});

// Parse source text held in the test and return its first function.
function firstFunction(text: string): { fn: ts.FunctionDeclaration; source: ts.SourceFile } {
  const source = ts.createSourceFile("room.ts", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const fn = source.statements.find(ts.isFunctionDeclaration);
  if (!fn) throw new Error("No function in the test source.");
  return { fn, source };
}

function ruleFor(id: string) {
  const entry = RULES.find((r) => r.id === id);
  if (!entry) throw new Error(`No rule ${id}.`);
  return entry.rule;
}

const sortNumeric = ruleFor("sort-numeric");
const orPrecedence = ruleFor("or-precedence");
const plusAdds = ruleFor("plus-adds");

describe("the foundation rules", () => {
  it("keeps RULES in the order sort-numeric, or-precedence, sort-copy, slice-inclusive, or-keeps-zero then plus-adds", () => {
    expect(RULES.map((r) => r.id)).toEqual([
      "sort-numeric",
      "or-precedence",
      "sort-copy",
      "slice-inclusive",
      "or-keeps-zero",
      "plus-adds",
    ]);
  });

  it("sort-numeric matches x.sort() and adds a numeric compare", () => {
    const { fn, source } = firstFunction(
      ["function sorted(xs: number[]) {", "  return xs.sort();", "}"].join("\n"),
    );
    expect(sortNumeric(fn, source)).toEqual({
      line: 2,
      before: "  return xs.sort();",
      after: "  return xs.sort((a, b) => a - b);",
    });
  });

  it("sort-numeric skips x.sort(cmp)", () => {
    const { fn, source } = firstFunction(
      ["function sorted(xs: number[], cmp: (a: number, b: number) => number) {", "  return xs.sort(cmp);", "}"].join("\n"),
    );
    expect(sortNumeric(fn, source)).toBeNull();
  });

  it("gives the planted topScores copy line 3", () => {
    const { fn, source } = firstFunction(
      [
        "// ghost-run: planted",
        "export function topScores(scores: number[]) {",
        "  return scores.sort().reverse();",
        "}",
        "",
      ].join("\n"),
    );
    expect(sortNumeric(fn, source)).toEqual({
      line: 3,
      before: "  return scores.sort().reverse();",
      after: "  return scores.sort((a, b) => a - b).reverse();",
    });
  });

  it("or-precedence rewrites a + b + c || d to a + b + (c || d)", () => {
    const { fn, source } = firstFunction(
      ["function label(a: string, b: string, c: string, d: string) {", "  return a + b + c || d;", "}"].join("\n"),
    );
    expect(orPrecedence(fn, source)).toEqual({
      line: 2,
      before: "  return a + b + c || d;",
      after: "  return a + b + (c || d);",
    });
  });

  it("changes only the first of two matching spots", () => {
    const { fn, source } = firstFunction(
      [
        "function both(xs: number[], ys: number[], a: string, b: string, c: string, d: string) {",
        "  xs.sort();",
        "  const first = a + b + c || d;",
        "  const second = a + b + d || c;",
        "  return [ys.sort(), first, second];",
        "}",
      ].join("\n"),
    );
    expect(sortNumeric(fn, source)).toEqual({
      line: 2,
      before: "  xs.sort();",
      after: "  xs.sort((a, b) => a - b);",
    });
    expect(orPrecedence(fn, source)).toEqual({
      line: 3,
      before: "  const first = a + b + c || d;",
      after: "  const first = a + b + (c || d);",
    });
  });

  it("returns null for every rule but or-keeps-zero on a + b || 0", () => {
    const { fn, source } = firstFunction(
      ["function add(a: number, b: number) {", "  return a + b || 0;", "}"].join("\n"),
    );
    for (const { id, rule } of RULES) if (id !== "or-keeps-zero") expect(rule(fn, source)).toBeNull();
    expect(ghostsFor(fn, source).map((g) => g.id)).toEqual(["or-keeps-zero"]);
  });

  it("ghostsFor lists sort-numeric before or-precedence when both apply", () => {
    const { fn, source } = firstFunction(
      [
        "function board(xs: number[], a: string, b: string, c: string, d: string) {",
        "  const title = a + b + c || d;",
        "  return [title, xs.sort()];",
        "}",
      ].join("\n"),
    );
    expect(ghostsFor(fn, source).map((g) => [g.id, g.splice.line])).toEqual([
      ["sort-numeric", 3],
      ["or-precedence", 2],
      ["or-keeps-zero", 2],
      ["plus-adds", 2],
    ]);
  });
});

describe("plus-adds", () => {
  it("gives partySize a plus-adds ghost that adds numbers", () => {
    const { fn, source } = firstFunction(
      ["export function partySize(adults: string, kids: string) {", "  return adults + kids;", "}"].join("\n"),
    );
    const splice = {
      line: 2,
      before: "  return adults + kids;",
      after: "  return Number(adults) + Number(kids);",
    };
    expect(plusAdds(fn, source)).toEqual(splice);
    expect(ghostsFor(fn, source)).toEqual([{ id: "plus-adds", splice }]);
  });

  it("matches a string literal side", () => {
    const { fn, source } = firstFunction(
      ["function total(n: number) {", '  return "1" + n;', "}"].join("\n"),
    );
    expect(plusAdds(fn, source)).toEqual({
      line: 2,
      before: '  return "1" + n;',
      after: '  return Number("1") + Number(n);',
    });
  });

  it("matches a template literal side", () => {
    const { fn, source } = firstFunction(
      ["function total(n: number) {", "  return n + `${n}`;", "}"].join("\n"),
    );
    expect(plusAdds(fn, source)).toEqual({
      line: 2,
      before: "  return n + `${n}`;",
      after: "  return Number(n) + Number(`${n}`);",
    });
  });

  it("skips two number parameters", () => {
    const { fn, source } = firstFunction(
      ["function add(a: number, b: number) {", "  return a + b;", "}"].join("\n"),
    );
    expect(plusAdds(fn, source)).toBeNull();
  });

  it("skips +=", () => {
    const { fn, source } = firstFunction(
      ["function grow(s: string) {", "  let n = 1;", "  n += s;", "  return n;", "}"].join("\n"),
    );
    expect(plusAdds(fn, source)).toBeNull();
  });

  it("skips a string parameter whose name is declared again inside", () => {
    const { fn, source } = firstFunction(
      ["function shift(a: string, b: number) {", "  return [1, 2].map((a) => a + b);", "}"].join("\n"),
    );
    expect(plusAdds(fn, source)).toBeNull();
  });

  it("rewrites only the first + in a + b + c", () => {
    const { fn, source } = firstFunction(
      ["function join(a: string, b: string, c: string) {", "  return a + b + c;", "}"].join("\n"),
    );
    expect(plusAdds(fn, source)).toEqual({
      line: 2,
      before: "  return a + b + c;",
      after: "  return Number(a) + Number(b) + c;",
    });
  });
});

const sortCopy = ruleFor("sort-copy");

describe("sort-copy", () => {
  it("matches a used sort result when x is used again and keeps the arguments", () => {
    const { fn, source } = firstFunction(
      [
        "function ranked(xs: number[]) {",
        "  const top = xs.sort((a, b) => b - a);",
        "  return [top[0], xs.length];",
        "}",
      ].join("\n"),
    );
    expect(sortCopy(fn, source)).toEqual({
      line: 2,
      before: "  const top = xs.sort((a, b) => b - a);",
      after: "  const top = [...xs].sort((a, b) => b - a);",
    });
  });

  it("skips a sort whose result is unused", () => {
    const { fn, source } = firstFunction(
      ["function sorted(xs: number[]) {", "  xs.sort();", "  return xs;", "}"].join("\n"),
    );
    expect(sortCopy(fn, source)).toBeNull();
  });

  it("skips a sort whose x is not used again", () => {
    const { fn, source } = firstFunction(
      ["function sorted(xs: number[]) {", "  const s = xs.sort();", "  return s;", "}"].join("\n"),
    );
    expect(sortCopy(fn, source)).toBeNull();
  });

  it("skips a receiver that is not a name", () => {
    const { fn, source } = firstFunction(
      ["function sorted(xs: number[]) {", "  const s = [...xs].sort();", "  return [s, xs];", "}"].join("\n"),
    );
    expect(sortCopy(fn, source)).toBeNull();
  });

  it("does not count a property name o.xs as a later use", () => {
    const { fn, source } = firstFunction(
      [
        "function sorted(xs: number[], o: { xs: number }) {",
        "  const s = xs.sort();",
        "  return [s, o.xs];",
        "}",
      ].join("\n"),
    );
    expect(sortCopy(fn, source)).toBeNull();
  });

  it("ghostsFor lists sort-numeric before sort-copy when both apply", () => {
    const { fn, source } = firstFunction(
      ["function both(xs: number[]) {", "  const s = xs.sort();", "  return [s, xs];", "}"].join("\n"),
    );
    expect(ghostsFor(fn, source)).toEqual([
      {
        id: "sort-numeric",
        splice: { line: 2, before: "  const s = xs.sort();", after: "  const s = xs.sort((a, b) => a - b);" },
      },
      {
        id: "sort-copy",
        splice: { line: 2, before: "  const s = xs.sort();", after: "  const s = [...xs].sort();" },
      },
    ]);
  });
});

const sliceInclusive = ruleFor("slice-inclusive");

// Wrap one line of code in a function and return the slice-inclusive splice for it.
function sliceSplice(line: string) {
  const { fn, source } = firstFunction(
    ["function cut(s: string, n: number, i: number, r: number[]) {", `  return ${line};`, "}"].join("\n"),
  );
  return sliceInclusive(fn, source);
}

describe("slice-inclusive", () => {
  const cases: [string, string][] = [
    ["s.slice(0, n)", "s.slice(0, n + 1)"],
    ["s.slice(0, 3)", "s.slice(0, 3 + 1)"],
    ["s.slice(2, -1)", "s.slice(2)"],
    ["s.slice(2, -2)", "s.slice(2, -2 + 1)"],
    ["s.slice(0, i * 2)", "s.slice(0, (i * 2) + 1)"],
    ["s.substring(0, n)", "s.substring(0, n + 1)"],
    ["s.substring(0, 3)", "s.substring(0, 3 + 1)"],
    ["s.substring(2, -1)", "s.substring(2)"],
    ["s.substring(2, -2)", "s.substring(2, -2 + 1)"],
    ["s.substring(0, i * 2)", "s.substring(0, (i * 2) + 1)"],
  ];

  it.each(cases)("rewrites %s to %s", (before, after) => {
    expect(sliceSplice(before)).toEqual({
      line: 2,
      before: `  return ${before};`,
      after: `  return ${after};`,
    });
  });

  it.each(["s.slice(1)", "s.substring(1)", "s.slice(1, ...r)"])("skips %s", (line) => {
    expect(sliceSplice(line)).toBeNull();
  });

  it("ghostsFor lists the slice-inclusive ghost", () => {
    const { fn, source } = firstFunction(
      ["function head(s: string, n: number) {", "  return s.slice(0, n);", "}"].join("\n"),
    );
    expect(ghostsFor(fn, source)).toEqual([
      {
        id: "slice-inclusive",
        splice: { line: 2, before: "  return s.slice(0, n);", after: "  return s.slice(0, n + 1);" },
      },
    ]);
  });
});

const orKeepsZero = ruleFor("or-keeps-zero");

// Wrap one expression in a function and return the or-keeps-zero splice for it.
function orSplice(expr: string) {
  const { fn, source } = firstFunction(
    ["function pick(v: number, fallback: number, a: boolean, b: boolean, c: boolean, x: boolean) {", `  return ${expr};`, "}"].join("\n"),
  );
  return orKeepsZero(fn, source);
}

// Grammar errors for one line placed in a plain JavaScript function. Only parses and binds.
// A .js file without checkJs reports grammar errors only, such as ?? mixed with a bare ||.
function grammarErrors(line: string): number[] {
  const name = "ghost.js";
  const source = ts.createSourceFile(name, `function ghost() {\n${line}\n}\n`, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const host: ts.CompilerHost = {
    getSourceFile: (file) => (file === name ? source : undefined),
    getDefaultLibFileName: () => "lib.d.ts",
    writeFile: () => {},
    getCurrentDirectory: () => "",
    getCanonicalFileName: (file) => file,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
    fileExists: (file) => file === name,
    readFile: () => undefined,
  };
  const program = ts.createProgram([name], { allowJs: true, noLib: true, noResolve: true, types: [] }, host);
  return [...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source)].map((d) => d.code);
}

describe("or-keeps-zero", () => {
  const cases: [string, string][] = [
    ["v || fallback", "v ?? fallback"],
    ["a || b || c", "(a ?? b) || c"],
    ["a && b || c", "(a && b) ?? c"],
    ["a || b && c", "a ?? (b && c)"],
    ["x && (a || b)", "x && (a ?? b)"],
  ];

  it.each(cases)("rewrites %s to %s as valid JavaScript", (before, after) => {
    const splice = orSplice(before);
    expect(splice).toEqual({ line: 2, before: `  return ${before};`, after: `  return ${after};` });
    expect(grammarErrors(splice?.after ?? "")).toEqual([]);
  });

  it("grammarErrors catches ?? mixed with a bare ||", () => {
    expect(grammarErrors("  return a ?? b || c;")).not.toEqual([]);
  });

  it("skips a function with no ||", () => {
    expect(orSplice("v ?? fallback")).toBeNull();
    expect(orSplice("a && b")).toBeNull();
  });

  it("skips ||=", () => {
    const { fn, source } = firstFunction(
      ["function pick(v: number, fallback: number) {", "  v ||= fallback;", "  return v;", "}"].join("\n"),
    );
    expect(orKeepsZero(fn, source)).toBeNull();
  });
});
