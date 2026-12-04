// The layout rules that keep every screen inside the Fit_Windows and nothing cut off at
// 390 px wide (Requirement 34). The heights themselves are checked by hand in a browser.
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "..");

type Rule = { selectors: string[]; decls: Map<string, string>; media: string[] };

function readText(name: string): string {
  return fs.readFileSync(path.join(ROOT, name), "utf8");
}

// Plain rules with the @media preludes around them. Keyframe steps are left out.
function parseRules(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  const stack: ({ at: string } | { prelude: string; open: number })[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const top = stack[stack.length - 1];
    if (ch === ";" && !(top && "prelude" in top)) start = i + 1;
    if (ch === "{") {
      const prelude = text.slice(start, i).trim();
      stack.push(prelude.startsWith("@") ? { at: prelude } : { prelude, open: i });
      start = i + 1;
    }
    if (ch === "}") {
      const done = stack.pop();
      start = i + 1;
      if (!done || !("prelude" in done)) continue;
      const ats = stack.flatMap((s) => ("at" in s ? [s.at] : []));
      if (ats.some((a) => a.startsWith("@keyframes"))) continue;
      const decls = new Map<string, string>();
      for (const d of text.slice(done.open + 1, i).split(";")) {
        const colon = d.indexOf(":");
        if (colon > 0) decls.set(d.slice(0, colon).trim(), d.slice(colon + 1).trim().replace(/\s+/g, " "));
      }
      const selectors = done.prelude.split(",").map((s) => s.trim().replace(/\s+/g, " "));
      rules.push({ selectors, decls, media: ats });
    }
  }
  return rules;
}

const app = parseRules(readText("src/App.css"));
const all = [...app, ...parseRules(readText("src/index.css"))];

// The value the last rule naming this selector sets, inside the given @media or outside any.
function valueOf(selector: string, prop: string, media?: string): string | undefined {
  const found = app.filter(
    (r) =>
      r.selectors.includes(selector) &&
      r.decls.has(prop) &&
      (media === undefined ? r.media.length === 0 : r.media.includes(media)),
  );
  return found.at(-1)?.decls.get(prop);
}

const WIDE = "@media (min-width: 901px)";
const ANSWER_ROW = ".play-row:has(> .play-side > .ghost-answer)";
const ANSWER_SIDE = ".play-row > .play-side:has(> .ghost-answer)";

describe("the ghost's answer fits 1152 by 720 beside the mirror", () => {
  it("moves the results and the rule card under the question above 900 px", () => {
    expect(valueOf(ANSWER_ROW, "grid-template-areas", WIDE)).toBe('"ask answer" "news answer" "beat answer"');
    expect(valueOf(ANSWER_ROW, "grid-template-rows", WIDE)).toBe("auto auto 1fr");
    expect(valueOf(ANSWER_ROW + " > .question", "grid-area", WIDE)).toBe("ask");
    expect(valueOf(ANSWER_SIDE, "display", WIDE)).toBe("contents");
    expect(valueOf(ANSWER_SIDE + " > .play-news", "grid-area", WIDE)).toBe("news");
    expect(valueOf(ANSWER_SIDE + " > .play-beat", "grid-area", WIDE)).toBe("beat");
    expect(valueOf(ANSWER_SIDE + " > .ghost-answer", "grid-area", WIDE)).toBe("answer");
  });

  it("draws the moved results and the ghost's answer as panels", () => {
    for (const part of [ANSWER_SIDE + " > .play-news:not(:empty)", ANSWER_SIDE + " > .ghost-answer"]) {
      expect(valueOf(part, "background", WIDE)).toBe("var(--color-panel)");
      expect(valueOf(part, "border", WIDE)).toBe("1px solid var(--color-line)");
      expect(valueOf(part, "padding", WIDE)).toBe("16px");
    }
  });

  it("puts the two results on one line when they fit", () => {
    expect(valueOf(".mirror-results", "flex-flow")).toBe("row wrap");
    expect(valueOf(".mirror-results > :first-child", "flex-basis")).toBe("100%");
  });
});

describe("a flip pill grows to fit its two lines", () => {
  it("keeps at least 44 px with padding and no fixed height or zero basis on the lone pill", () => {
    const pill = app.filter((r) => r.selectors.includes(".flip-button"));
    expect(pill.some((r) => r.decls.get("min-height") === "44px")).toBe(true);
    expect(pill.some((r) => r.decls.has("height") || r.decls.has("flex"))).toBe(false);
    expect(valueOf(".flip-button", "padding")).toBe("8px 24px");
    expect(valueOf(".flip-buttons > .flip-button", "flex")).toBe("1 1 0");
  });

  it("draws the filled pill's second line in the strong line color, not the soft one", () => {
    expect(valueOf(".flip > .flip-button:not(:disabled) .flip-line", "color")).toBe("var(--color-line-strong)");
    expect(valueOf(".flip-line", "color")).toBe("var(--color-soft)");
  });
});

describe("nothing is cut off at 390 px wide", () => {
  it("lets the Ghost beaten headings wrap and keeps each state's mark with its word", () => {
    expect(valueOf(".ghost-beaten-table th", "white-space")).toBeUndefined();
    expect(valueOf(".beaten-right", "white-space")).toBe("nowrap");
    expect(valueOf(".beaten-wrong", "white-space")).toBe("nowrap");
  });

  it("lets an example card grow past 160 px when its words wrap", () => {
    expect(valueOf(".home-card", "min-height")).toBe("160px");
    expect(valueOf(".home-card", "height")).toBeUndefined();
  });

  it("breaks a long function name or path inside its row", () => {
    for (const part of [".function-list-name", ".function-list-file", ".function-screen-name", ".function-screen-file"]) {
      expect(valueOf(part, "overflow-wrap")).toBe("anywhere");
    }
  });
});

describe("fits by layout, never by hiding overflow or shrinking type", () => {
  it("hides overflow only on the screen reader text", () => {
    const hiding = all.filter((r) =>
      [...r.decls].some(([p, v]) => /^overflow(-[xy])?$/.test(p) && /\b(hidden|clip)\b/.test(v)),
    );
    expect(hiding.flatMap((r) => r.selectors)).toEqual([".visually-hidden"]);
  });

  it("sets every plain font size in App.css to a size quality.md allows", () => {
    const sizes = new Set(
      app.flatMap((r) => {
        const v = r.decls.get("font-size");
        return v !== undefined && /^\d+px$/.test(v) ? [v] : [];
      }),
    );
    for (const size of sizes) expect(["14px", "16px", "20px", "28px", "48px", "56px", "80px"]).toContain(size);
  });
});
