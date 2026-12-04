import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import config from "../vite.config.ts";

const ROOT = path.resolve(import.meta.dirname, "..");

type Vercel = { headers: { source: string; headers: { key: string; value: string }[] }[] };

function vercelHeaders(): Record<string, string> {
  const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8")) as Vercel;
  const map: Record<string, string> = {};
  for (const { key, value } of vercel.headers[0].headers) map[key] = value;
  return map;
}

// The policy has no style-src and no 'unsafe-inline', so inline scripts, <style> elements,
// style attributes in markup, eval and blob: Workers would all be blocked.
describe("nothing the policy blocks", () => {
  it("index.html loads its script from a file and holds no inline script, style or handler", () => {
    const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
    const scripts = html.match(/<script\b[^>]*>/g) ?? [];
    expect(scripts.length).toBeGreaterThan(0);
    for (const tag of scripts) expect(tag).toMatch(/\ssrc="\//);
    expect(html).not.toMatch(/<style\b|\sstyle=|\son[a-z]+=|https?:\/\//);
  });

  it("the page code writes no markup, style text or code at run time", () => {
    const dir = path.join(ROOT, "src", "player");
    const files = fs
      .readdirSync(dir)
      .filter((name) => /\.tsx?$/.test(name) && !name.includes(".test."))
      .map((name) => path.join(dir, name))
      .concat([path.join(ROOT, "src", "App.tsx"), path.join(ROOT, "src", "main.tsx")]);
    for (const file of files) {
      const text = fs.readFileSync(file, "utf8");
      expect(text, path.basename(file)).not.toMatch(
        /dangerouslySetInnerHTML|innerHTML|setAttribute\(\s*["']style|cssText|insertRule|<style|\beval\(|new Function\(|createObjectURL|blob:/,
      );
    }
  });
});

describe("preview headers", () => {
  it("vite.config.ts exports a config object", () => {
    expect(typeof config).toBe("object");
  });

  it("preview.headers equals the headers in vercel.json", () => {
    expect(config.preview?.headers).toStrictEqual(vercelHeaders());
  });

  it("preview.headers holds exactly three headers", () => {
    expect(Object.keys(config.preview?.headers ?? {})).toHaveLength(3);
  });
});
