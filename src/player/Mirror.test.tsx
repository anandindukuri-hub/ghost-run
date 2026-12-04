import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { encode } from "../engine/encode.ts";
import type { Ghost, Room } from "../engine/types.ts";
import { Mirror, MirrorResults, RuleCardView } from "./Mirror.tsx";

const ghost: Ghost = {
  rule: "sort-numeric",
  line: 3,
  before: "  return scores.sort().reverse();",
  after: "  return scores.sort((a, b) => a - b).reverse();",
  bundle: "",
};

const room: Room = {
  id: "src/leaderboard.ts#topScores",
  file: "src/leaderboard.ts",
  name: "topScores",
  line: 2,
  code: "export function topScores(scores: number[]) {\n  return scores.sort().reverse();\n}",
  tier: "run",
  usedBy: 0,
  params: [{ name: "scores", type: "number[]" }],
  returns: "unknown",
  inputs: ["[[10, 9, 2]]"],
  ghosts: [ghost],
};

describe("Mirror", () => {
  const html = renderToStaticMarkup(<Mirror room={room} ghost={ghost} />);

  it("labels both sides and shows the split badge", () => {
    expect(html).toContain("The code");
    expect(html).toContain("Your ghost");
    expect(html).toContain("Split at line 3");
  });

  it("puts the band on the changed line in the grid and in both stacked panels", () => {
    const bands = html.match(/mirror-band/g) ?? [];
    expect(bands.length).toBe(5);
    const after = ghost.after.replace(">", "&gt;");
    expect(html).toContain('<span class="mirror-ghost mirror-band">' + after + "</span>");
    expect(html).toContain('<span class="mirror-real mirror-band">' + ghost.before + "</span>");
  });

  it("numbers the lines from Room.line", () => {
    expect(html).toContain('<span class="mirror-number">2</span>');
    expect(html).toContain('<span class="mirror-number mirror-band">3</span>');
    expect(html).toContain('<span class="mirror-number mirror-last">4</span>');
  });
});

describe("MirrorResults", () => {
  it("shows the input and both results", () => {
    const html = renderToStaticMarkup(
      <MirrorResults
        name="topScores"
        input="[[10, 9, 2]]"
        real={encode([9, 2, 10])}
        ghost={encode([10, 9, 2])}
      />,
    );
    expect(html).toContain("topScores([10, 9, 2])");
    expect(html).toContain('The code returned <code class="result-value">[9, 2, 10]</code>.');
    expect(html).toContain('Your ghost returned <code class="result-value">[10, 9, 2]</code>.');
  });

  it("says when the ghost threw", () => {
    const html = renderToStaticMarkup(
      <MirrorResults name="topScores" input="[[1]]" real={encode([1])} ghost={null} />,
    );
    expect(html).toContain("Your ghost threw an error.");
  });
});

describe("RuleCardView", () => {
  it("shows the card and how well the idea fits", () => {
    const html = renderToStaticMarkup(<RuleCardView ghost={ghost} matched={2} wrong={3} />);
    expect(html).toContain(
      "Your ghost: sort() compares numbers. JavaScript compares them as text.",
    );
    expect(html).toContain("This idea fits 2 of your 3 wrong answers.");
  });
});

describe("Mirror in the 1978 room", () => {
  const borrow = "    if (t < y[i]) { t += 10; x[i-1] -= 1; }";
  const code = [
    "function subtract(a, b) {",
    '  const x = ("" + a).split("").map(Number);',
    '  const s = ("" + b).padStart(x.length,"0");',
    '  const y = s.split("").map(Number);',
    '  let out = "";',
    "  for (let i = x.length - 1; i >= 0; i--) {",
    "    let t = x[i];",
    borrow,
    "    out = t - y[i] + out;",
    "  }",
    "  return Number(out);",
    "}",
  ].join("\n");
  const ghost1978: Ghost = {
    rule: "buggy-1978",
    line: 8,
    before: borrow,
    after: "    if (t < y[i]) { [t, y[i]] = [y[i], t]; }",
    bundle: "",
  };
  const noDecrement: Ghost = {
    ...ghost1978,
    rule: "buggy-no-decrement",
    after: "    if (t < y[i]) { t += 10; }",
  };
  const subtract: Room = {
    ...room,
    id: "subtract.js#subtract",
    file: "subtract.js",
    name: "subtract",
    line: 1,
    code,
    ghosts: [ghost1978, noDecrement],
  };
  const escape = (text: string) => text.replace(/</g, "&lt;");

  it.each([ghost1978, noDecrement])("shows one band on line 8 for $rule", (shown) => {
    const html = renderToStaticMarkup(<Mirror room={subtract} ghost={shown} />);
    expect(html).toContain("Split at line 8");
    // One row lit: the grid's number, real and ghost cells plus the two stacked lines.
    expect((html.match(/mirror-band/g) ?? []).length).toBe(5);
    expect(html).toContain('<span class="mirror-number mirror-band"> 8</span>');
    expect(html).toContain('<span class="mirror-real mirror-band">' + escape(borrow) + "</span>");
    expect(html).toContain(
      '<span class="mirror-ghost mirror-band">' + escape(shown.after) + "</span>",
    );
  });
});
