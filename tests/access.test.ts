import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");
const NEW_PARTS = ["home-", "replay", "about-", "help-", "question-guess", "function-screen-purpose"];
const TEXT = /\.(?:ts|tsx|js|jsx|mjs|css|html|svg)$/;
const TEST_FILE = /\.test\.tsx?$/;

type Rule = { selectors: string[]; decls: [string, string][]; reduced: boolean; line: number };
type Open = { at: string } | { prelude: string; open: number };

function readText(name: string): string {
  return fs.readFileSync(path.join(ROOT, name), "utf8");
}

// A small CSS reader: plain rules with the at-rules around them. Keyframe steps are left out.
function parseRules(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  const rules: Rule[] = [];
  const stack: Open[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const inRule = stack.length > 0 && "prelude" in stack[stack.length - 1];
    if (ch === ";" && !inRule) start = i + 1;
    if (ch === "{") {
      const prelude = text.slice(start, i).trim();
      stack.push(prelude.startsWith("@") ? { at: prelude } : { prelude, open: i });
      start = i + 1;
    }
    if (ch === "}") {
      const top = stack.pop();
      start = i + 1;
      if (!top || !("prelude" in top)) continue;
      const ats = stack.flatMap((s) => ("at" in s ? [s.at] : []));
      if (ats.some((a) => a.startsWith("@keyframes"))) continue;
      const decls = text
        .slice(top.open + 1, i)
        .split(";")
        .flatMap((d): [string, string][] => {
          const colon = d.indexOf(":");
          return colon < 0 ? [] : [[d.slice(0, colon).trim(), d.slice(colon + 1).trim()]];
        });
      rules.push({
        selectors: top.prelude.split(",").map((s) => s.trim().replace(/\s+/g, " ")),
        decls,
        reduced: ats.some((a) => /prefers-reduced-motion:\s*reduce/.test(a)),
        line: text.slice(0, top.open).split("\n").length,
      });
    }
  }
  return rules;
}

function family(prop: string): "animation" | "transition" | null {
  if (prop === "animation" || prop === "animation-name") return "animation";
  if (prop === "transition" || prop === "transition-property") return "transition";
  return null;
}

function classes(selector: string): string[] {
  return [...selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
}

function subjectClasses(selector: string): string[] {
  return classes(selector.split(/\s*[\s>+~]\s*/).pop() ?? "");
}

function isNewPart(selector: string): boolean {
  return classes(selector).some((c) => NEW_PARTS.some((p) => c.startsWith(p)));
}

// True when a reduced motion rule sets this family to none for the selector's element:
// by naming its class or by resting everything inside one of its ancestors (".replay *").
function isRested(rules: Rule[], selector: string, fam: "animation" | "transition"): boolean {
  const subject = subjectClasses(selector).map((c) => `.${c}`);
  return rules.some(
    (r) =>
      r.reduced &&
      r.decls.some(([p, v]) => p === fam && v.startsWith("none")) &&
      r.selectors.some(
        (s) => subject.includes(s) || (s.endsWith(" *") && selector.startsWith(s.slice(0, -1))),
      ),
  );
}

// Every new part selector that moves, as "selector: family" with its line.
function moving(rules: Rule[]): { selector: string; fam: "animation" | "transition"; line: number }[] {
  return rules.flatMap((r) => {
    if (r.reduced) return [];
    const fams = r.decls.flatMap(([p, v]) => {
      const fam = family(p);
      return fam && !v.startsWith("none") ? [fam] : [];
    });
    return r.selectors.filter(isNewPart).flatMap((selector) => fams.map((fam) => ({ selector, fam, line: r.line })));
  });
}

function unrested(css: string): string[] {
  const rules = parseRules(css);
  return moving(rules)
    .filter((m) => !isRested(rules, m.selector, m.fam))
    .map((m) => `src/App.css:${m.line}: ${m.selector} sets ${m.fam}`);
}

function files(dir: string): string[] {
  const names = fs.readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" });
  return names
    .map((name) => `${dir}/${name.split(path.sep).join("/")}`)
    .filter((name) => TEXT.test(name))
    .sort();
}

const OUTSIDE_LOADS: RegExp[] = [
  /\b(?:src|href|srcSet|srcset)\s*[=:]\s*\{?\s*["'`]\s*https?:\/\//,
  /\burl\(\s*["']?\s*https?:\/\//,
  /@import\s+(?:url\(\s*)?["']?\s*https?:\/\//,
];

function outsideLoads(file: string, text: string): string[] {
  return text.split("\n").flatMap((line, i) =>
    OUTSIDE_LOADS.some((re) => re.test(line)) ? [`${file}:${i + 1}: ${line.trim()}`] : [],
  );
}

// Any outside address in shipped code, except the SVG namespace and REPO_URL in copy.ts.
function outsideAddresses(file: string, text: string): string[] {
  return text.split("\n").flatMap((line, i) => {
    const rest = line.replace(/xmlns(?::\w+)?="http:\/\/www\.w3\.org\/[^"]*"/g, "");
    if (!/https?:\/\//.test(rest)) return [];
    if (file === "src/player/copy.ts" && /^export const REPO_URL = "https:\/\/[^"]+";$/.test(line.trim())) return [];
    return [`${file}:${i + 1}: ${line.trim()}`];
  });
}

describe("reduced motion on the new parts", () => {
  const css = readText("src/App.css");
  const rules = parseRules(css);

  it("finds the home page's float and fade up among the moving parts", () => {
    const found = moving(rules).map((m) => `${m.selector}: ${m.fam}`);
    expect(found).toContain(".home-mark: animation");
    expect(found).toContain(".home-reveal-in: animation");
  });

  it("rests every animation and transition a new part sets", () => {
    expect(unrested(css)).toEqual([]);
  });

  it("rests the replay's race and shows every section at once", () => {
    expect(isRested(rules, ".replay .mirror-ghost-column", "animation")).toBe(true);
    const reveal = rules.filter((r) => r.reduced && r.selectors.includes(".home-reveal"));
    expect(reveal.some((r) => r.decls.some(([p, v]) => p === "opacity" && v === "1"))).toBe(true);
  });

  it("keeps the catch all in src/index.css", () => {
    const all = parseRules(readText("src/index.css")).filter((r) => r.reduced && r.selectors.includes("*"));
    const decls = all.flatMap((r) => r.decls);
    expect(decls).toContainEqual(["animation", "none !important"]);
    expect(decls).toContainEqual(["transition", "none !important"]);
  });

  it("reports a moving new part with no rest", () => {
    const css = ".home-x { transition: opacity 200ms; }\n.help-y { animation: a 1s; }\n" +
      "@media (prefers-reduced-motion: reduce) { .help-y { animation: none; } }";
    expect(unrested(css)).toEqual(["src/App.css:1: .home-x sets transition"]);
  });
});

describe("the focus ring and motion that plays once", () => {
  const index = parseRules(readText("src/index.css"));
  const app = parseRules(readText("src/App.css"));
  const all = [...index, ...app];

  it("draws the ring in a white that the 1978 room does not turn green", () => {
    const root = index.find((r) => r.selectors.includes(":root"));
    expect(root?.decls).toContainEqual(["--color-focus", "#ffffff"]);
    const ring = index.find((r) => r.selectors.includes(":focus-visible"));
    expect(ring?.decls).toContainEqual(["outline", "2px solid var(--color-focus)"]);
    expect(ring?.decls).toContainEqual(["outline-offset", "3px"]);
    expect(ring?.decls).toContainEqual(["box-shadow", "var(--ring-focus)"]);
    const setters = all.filter((r) => !r.selectors.includes(":root") && r.decls.some(([p]) => p === "--color-focus"));
    expect(setters.map((r) => r.selectors.join(", "))).toEqual([]);
  });

  it("never takes the ring away", () => {
    const found = all.flatMap((r) =>
      r.decls
        .filter(([p, v]) => (p === "outline" || p === "outline-style" || p === "outline-width") && /^(?:none|0)\b/.test(v))
        .map(([p, v]) => `${r.selectors.join(", ")}: ${p}: ${v}`),
    );
    expect(found).toEqual([]);
  });

  it("draws the ring 2 px inside every box that scrolls", () => {
    const scrolls = app
      .filter((r) => r.decls.some(([p, v]) => /^overflow(?:-[xy])?$/.test(p) && /\b(?:auto|scroll)\b/.test(v)))
      .flatMap((r) => r.selectors.filter((s) => /^\.[\w-]+$/.test(s)).map((s) => s.slice(1)));
    expect(scrolls).toEqual(expect.arrayContaining(["code-box", "mirror-grid", "function-list", "copy-box-text", "ghost-answer-line", "about-backdrop"]));
    const inset = app
      .filter((r) => r.decls.some(([p, v]) => p === "outline-offset" && v === "-2px"))
      .flatMap((r) => r.selectors);
    const missing = [...new Set(scrolls)].filter(
      (c) => !inset.includes(`.${c}:focus-visible`) && !inset.includes(`.${c} :focus-visible`),
    );
    expect(missing).toEqual([]);
  });

  it("keeps a focused part clear of the sticky top bar", () => {
    const html = app.find((r) => r.selectors.includes("html"));
    const pad = html?.decls.find(([p]) => p === "scroll-padding-top")?.[1] ?? "0";
    expect(Number.parseInt(pad, 10)).toBeGreaterThan(48);
  });

  it("loops nothing and floats the home mark once", () => {
    const loops = all.flatMap((r) =>
      r.decls.filter(([p, v]) => family(p) === "animation" && /\binfinite\b/.test(v)).map(([p, v]) => `${p}: ${v}`),
    );
    expect(loops).toEqual([]);
    expect(all.some((r) => r.decls.some(([p]) => p === "animation-iteration-count"))).toBe(false);
    const mark = app.find((r) => !r.reduced && r.selectors.includes(".home-mark"));
    expect(mark?.decls).toContainEqual(["animation", "home-float 4s ease-in-out 1"]);
  });
});

describe("nothing loads from outside the site", () => {
  it("finds the source files under src/", () => {
    expect(files("src")).toContain("src/player/copy.ts");
  });

  it("has no outside address in a src, href, url( or @import under src/", () => {
    const found = files("src").flatMap((name) => outsideLoads(name, readText(name)));
    expect(found).toEqual([]);
  });

  it("holds no outside address in shipped code but REPO_URL", () => {
    const shipped = files("src").filter((name) => !TEST_FILE.test(name));
    expect(shipped.flatMap((name) => outsideAddresses(name, readText(name)))).toEqual([]);
  });

  it("reports outside loads and addresses with their lines", () => {
    const text = '<img src="https://a.test/x.png" />\n@import url("https://b.test/f.css");\n' +
      'a { background: url(https://c.test/y.png); }\n<svg xmlns="http://www.w3.org/2000/svg" />';
    expect(outsideLoads("src/x.tsx", text).map((s) => s.split(":")[1])).toEqual(["1", "2", "3"]);
    expect(outsideAddresses("src/x.tsx", text).map((s) => s.split(":")[1])).toEqual(["1", "2", "3"]);
  });
});

describe("grading needs no request after load", () => {
  it("imports the singlefile QuickJS variant in the sandbox Worker", () => {
    const worker = readText("src/player/sandbox.worker.ts");
    expect(worker).toMatch(/^import \w+ from "@jitl\/quickjs-singlefile-browser-release-sync";$/m);
    expect(worker).not.toMatch(/quickjs-wasmfile|locateFile|\bfetch\(/);
  });
});

describe("launch look tokens on the new parts", () => {
  it("uses no raw color in a new part rule of src/App.css", () => {
    const raw = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/i;
    const found = parseRules(readText("src/App.css"))
      .filter((r) => r.selectors.some(isNewPart))
      .flatMap((r) => r.decls.filter(([, v]) => raw.test(v)).map(([p, v]) => `src/App.css:${r.line}: ${p}: ${v}`));
    expect(found).toEqual([]);
  });

  it("keeps the Color_Test in the suite", () => {
    expect(fs.existsSync(path.join(ROOT, "tests/colors.test.ts"))).toBe(true);
  });
});
