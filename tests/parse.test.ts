import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { copyFixture } from "./fixture-copy.ts";
import { PLANTED_MARKER, parseFile, parseFiles } from "../tools/parse.ts";
import type { ParsedFile, ParsedFunction } from "../tools/parse.ts";
import { walk } from "../tools/walk.ts";

type Parsed = { root: string; files: ParsedFile[]; functionsFound: number };

// Parses a fresh fixture copy and removes both temp folders, even when the check fails.
async function withFixture(check: (parsed: Parsed) => void): Promise<void> {
  const copy = await copyFixture();
  try {
    const { files, functionsFound } = parseFiles(copy.root, walk(copy.root).files);
    check({ root: copy.root, files, functionsFound });
  } finally {
    await copy.cleanup();
  }
}

function allFunctions(files: ParsedFile[]): { file: string; fn: ParsedFunction }[] {
  return files.flatMap((f) => f.functions.map((fn) => ({ file: f.file, fn })));
}

function find(files: ParsedFile[], file: string, name: string): ParsedFunction {
  const fn = files.find((f) => f.file === file)?.functions.find((g) => g.name === name);
  if (!fn) throw new Error(`${file}#${name} not found`);
  return fn;
}

describe("parse on the fixture", () => {
  it("marks the planted function and starts it at its export function line", () =>
    withFixture(({ files }) => {
      const fn = find(files, "src/lib/leaderboard.ts", "topScores");
      expect(fn.planted).toBe(true);
      expect(fn.line).toBe(2);
      expect(fn.code.split("\n")[0]).toBe("export function topScores(scores: number[]) {");
      expect(fn.code).not.toContain(PLANTED_MARKER);
      expect(fn.params).toEqual([{ name: "scores", type: "number[]" }]);
    }));

  it("leaves the planted key off every other function", () =>
    withFixture(({ files }) => {
      const others = allFunctions(files).filter(({ fn }) => fn.name !== "topScores");
      expect(others.length).toBeGreaterThan(0);
      for (const { fn } of others) expect(fn).not.toHaveProperty("planted");
      const double = find(files, "src/hidden.ts", "double");
      expect(double.line).toBe(2);
      expect(double.exportName).toBeNull();
    }));

  it("records unknown for a missing return type and a missing param type", () =>
    withFixture(({ files }) => {
      expect(find(files, "src/lib/leaderboard.ts", "topScores").returns).toBe("unknown");
      const triple = find(files, "src/legacy.js", "triple");
      expect(triple.params).toEqual([{ name: "n", type: "unknown" }]);
      expect(triple.returns).toBe("unknown");
    }));

  it("finds a const arrow and a const function expression with their params", () =>
    withFixture(({ files }) => {
      const total = find(files, "src/format.ts", "total");
      expect(total.line).toBe(4);
      expect(total.code.startsWith("export const total")).toBe(true);
      expect(total.params).toEqual([{ name: "items", type: "number[]" }]);
      expect(total.returns).toBe("number");
      expect(total.calls).toContainEqual({ kind: "plain", name: "add" });

      const label = find(files, "src/format.ts", "label");
      expect(label.line).toBe(8);
      expect(label.code.startsWith("export const label")).toBe(true);
      expect(label.params).toEqual([
        { name: "name", type: "string" },
        { name: "count", type: "number" },
      ]);
      expect(label.returns).toBe("string");
    }));

  it("starts every function's code on its recorded file line", () =>
    withFixture(({ root, files }) => {
      for (const { file, fn } of allFunctions(files)) {
        const lines = fs.readFileSync(path.join(root, file), "utf8").split("\n");
        expect(fn.code.split("\n")[0]).toBe(lines[fn.line - 1]);
      }
    }));

  it("counts 12 top-level functions and 13 functions found", () =>
    withFixture(({ files, functionsFound }) => {
      expect(allFunctions(files)).toHaveLength(12);
      expect(functionsFound).toBe(13);
    }));

  it("records every file repo relative with forward slashes", () =>
    withFixture(({ root, files }) => {
      expect(files.length).toBeGreaterThan(0);
      for (const { file } of files) {
        expect(path.isAbsolute(file)).toBe(false);
        expect(file).not.toContain("\\");
        expect(file).not.toContain(root);
        expect(fs.existsSync(path.join(root, file))).toBe(true);
      }
      expect(files.map((f) => f.file)).toContain("src/lib/leaderboard.ts");
    }));
});

describe("parseFile with comments above a function", () => {
  it("skips several comments above a function for line and code", () => {
    const text = "// one\n/** two\n * three\n */\nexport function f(a: number): number {\n  return a;\n}\n";
    const [fn] = parseFile("src/a.ts", text).functions;
    expect(fn.line).toBe(5);
    expect(fn.code).toBe("export function f(a: number): number {\n  return a;\n}");
    expect(fn).not.toHaveProperty("planted");
  });

  it("marks a function planted when the marker sits under another comment", () => {
    const text = `// a note\n${PLANTED_MARKER}\nexport const g = (s: string) => s;\n`;
    const [fn] = parseFile("src/b.ts", text).functions;
    expect(fn.planted).toBe(true);
    expect(fn.line).toBe(3);
    expect(fn.code).toBe("export const g = (s: string) => s;");
  });

  it("leaves planted unset when a blank line separates the marker", () => {
    const text = `${PLANTED_MARKER}\n\nexport function h() {\n  return 1;\n}\n`;
    const [fn] = parseFile("src/c.ts", text).functions;
    expect(fn.line).toBe(3);
    expect(fn).not.toHaveProperty("planted");
  });
});
