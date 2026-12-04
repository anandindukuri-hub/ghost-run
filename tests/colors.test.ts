import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, "../src");
const HEX = /#[0-9a-fA-F]{3,8}\b/;
const CALL = /\b(?:rgba?|hsla?)\(/i;

function cssFiles(): string[] {
  const names = fs.readdirSync(SRC, { recursive: true, encoding: "utf8" });
  return names.filter((name) => name.endsWith(".css")).map((name) => name.split(path.sep).join("/")).sort();
}

// Blanks the Token_Block but keeps its newlines so line numbers stay true.
function cutTokenBlock(text: string): string {
  const starts = [...text.matchAll(/:root\s*\{/g)];
  if (starts.length === 0) throw new Error("src/index.css has no :root block");
  if (starts.length > 1) throw new Error(`src/index.css has ${starts.length} :root blocks`);
  const open = (starts[0].index ?? 0) + starts[0][0].length - 1;
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "{") depth++;
    if (text[i] === "}") depth--;
    if (depth === 0) {
      const blank = text.slice(open, i + 1).replace(/[^\n]/g, " ");
      return text.slice(0, open) + blank + text.slice(i + 1);
    }
  }
  throw new Error("src/index.css has a :root block with no matching }");
}

function rawColors(file: string, text: string): string[] {
  return text.split("\n").flatMap((line, i) => {
    const hit = line.match(HEX) ?? line.match(CALL);
    return hit ? [`${file}:${i + 1}: ${hit[0]} in "${line.trim()}"`] : [];
  });
}

describe("Color_Test", () => {
  it("finds the CSS files under src/", () => {
    expect(cssFiles()).toContain("index.css");
  });

  it("keeps every color inside the one Token_Block", () => {
    const found = cssFiles().flatMap((name) => {
      let text = fs.readFileSync(path.join(SRC, name), "utf8");
      if (name === "index.css") text = cutTokenBlock(text);
      return rawColors(`src/${name}`, text);
    });
    expect(found).toEqual([]);
  });

  it("fails without a :root block or with two", () => {
    expect(() => cutTokenBlock("body { color: var(--color-text); }")).toThrow(/no :root/);
    expect(() => cutTokenBlock(":root { --a: #000; }\n:root { --b: #fff; }")).toThrow(/2 :root/);
  });

  it("reports a raw color left outside the block with its line", () => {
    const text = cutTokenBlock(":root {\n  --a: #000000;\n}\n.x {\n  color: rgba(0, 0, 0, 0.5);\n  border-color: #fff;\n}");
    expect(rawColors("src/x.css", text)).toEqual([
      'src/x.css:5: rgba( in "color: rgba(0, 0, 0, 0.5);"',
      'src/x.css:6: #fff in "border-color: #fff;"',
    ]);
  });
});
