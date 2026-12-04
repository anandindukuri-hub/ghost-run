import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Room } from "../engine/types.ts";
import type { UsableBug } from "./pack.ts";
import { PlantedBug } from "./PlantedBug.tsx";
import type { Runner } from "./runner.ts";

const runner = (ready: boolean): Runner => ({
  isReady: () => ready,
  subscribe: () => () => {},
  check: () => Promise.resolve({ kind: "timeout" }),
  runTwice: () => Promise.resolve({ kind: "timeout" }),
  read: () => Promise.resolve(null),
  terminate: () => {},
});

const room: Room = {
  id: "src/math.ts#larger",
  file: "src/math.ts",
  name: "larger",
  line: 4,
  code: "export function larger(a: number, b: number) {\n  if (a > b) return a;\n  return b;\n}",
  tier: "run",
  usedBy: 1,
  params: [
    { name: "a", type: "number" },
    { name: "b", type: "number" },
  ],
  returns: "unknown",
  bundle: "globalThis.__room = (a, b) => (a > b ? a : b);",
  inputs: ["[1, 2]"],
  ghosts: [],
};

const usable: UsableBug = {
  room,
  bug: {
    roomId: room.id,
    rule: "compare-flip",
    line: 5,
    code: room.code.replace("a > b", "a >= b"),
    bundle: "globalThis.__room = (a, b) => (a >= b ? a : b);",
  },
};

function render(ready: boolean, initialText = "", bug: UsableBug = usable) {
  return renderToStaticMarkup(
    <PlantedBug
      usable={bug}
      runner={runner(ready)}
      initialText={initialText}
      onExposed={() => {}}
      onBack={() => {}}
    />,
  );
}

// The same bug on a Room whose name and file hold invisible characters.
function oddNames(): UsableBug {
  const odd = { ...room, name: "lar\u00A0ger", file: "src/ma\u200Bth.ts" };
  return { room: odd, bug: { ...usable.bug, roomId: odd.id } };
}

describe("PlantedBug heading and ask line", () => {
  it("names the real function and file", () => {
    const html = render(true);
    expect(html).toContain(
      '<h1 class="planted-title">This copy of larger from src/math.ts has one hidden change.</h1>',
    );
    expect(html).toMatch(
      /<p class="planted-ask" id="[^"]+">Find an input where the copy and the code give different results\.<\/p>/,
    );
  });

  it("shows invisible characters in the name and file as markers", () => {
    const html = render(true, "", oddNames());
    expect(html).toContain("This copy of lar&lt;NBSP&gt;ger from src/ma&lt;ZWSP&gt;th.ts has one hidden change.");
    expect(html).toContain('<code class="question-call">lar&lt;NBSP&gt;ger(</code>');
    expect(html).not.toContain("\u00A0");
    expect(html).not.toContain("\u200B");
  });

  it("labels the box with the ask line", () => {
    const html = render(true);
    const id = /<p class="planted-ask" id="([^"]+)">/.exec(html)?.[1];
    expect(id).toBeDefined();
    expect(html).toContain(`aria-labelledby="${id}"`);
  });
});

describe("PlantedBug before exposure", () => {
  it("shows no Planted for the demo label", () => {
    expect(render(true)).not.toContain("Planted for the demo");
    expect(render(false)).not.toContain("Planted for the demo");
  });

  it("shows the copy with no band, no rule id and no original line", () => {
    const html = render(true);
    expect(html).toContain('<span class="code-text">  if (a &gt;= b) return a;</span>');
    expect(html).not.toContain("code-band");
    expect(html).not.toContain("compare-flip");
    expect(html).not.toContain("if (a &gt; b)");
  });

  it("numbers the copy from Room.line", () => {
    const html = render(true);
    expect(html).toContain('<span class="code-number">4</span>');
    expect(html).toContain('<span class="code-number">7</span>');
    expect(html).not.toContain('<span class="code-number">8</span>');
  });

  it("shows an empty result line", () => {
    expect(render(true)).toContain('<p class="result" role="status" aria-live="polite"></p>');
  });
});

describe("PlantedBug call row and Check", () => {
  it("puts name( before the box and ) after it, then Check", () => {
    const html = render(true);
    expect(html).toMatch(
      /<code class="question-call">larger\(<\/code><input [^>]*class="answer-box"[^>]*\/><code class="question-call">\)<\/code><button type="submit" class="check-button"/,
    );
  });

  // A form field with neither id nor name shows up as an issue in the browser's tools.
  it("names the box", () => {
    expect(render(true)).toMatch(/<input [^>]*class="answer-box"[^>]* name="input"/);
  });

  it("reads Starting the sandbox… and is disabled before ready", () => {
    expect(render(false)).toContain(
      '<button type="submit" class="check-button" disabled="">Starting the sandbox…</button>',
    );
  });

  it("reads Check and is enabled once ready", () => {
    const html = render(true);
    expect(html).toContain('<button type="submit" class="check-button">Check</button>');
    expect(html).not.toContain("Starting the sandbox…");
  });
});

describe("PlantedBug Functions button and first text", () => {
  it("shows the Functions button", () => {
    expect(render(true)).toContain('<button type="button" class="back-button">Functions</button>');
  });

  it("fills the box with initialText", () => {
    expect(render(true, "3, 3")).toContain('value="3, 3"');
  });

  it("leaves the box empty with no initialText", () => {
    const html = render(true);
    expect(html).toContain('value=""');
    expect(html).not.toContain("readOnly");
    expect(html).not.toContain("readonly");
  });
});

describe("PlantedBug smoke render", () => {
  it("shows the copy with no band and Check waiting for the sandbox", () => {
    const html = render(false, "3, 3");
    expect(html).toContain(
      '<h1 class="planted-title">This copy of larger from src/math.ts has one hidden change.</h1>',
    );
    expect(html).toContain("Find an input where the copy and the code give different results.");
    expect(html).toContain("a &gt;= b");
    expect(html).not.toContain("code-band");
    expect(html).not.toContain("compare-flip");
    expect(html).toContain('<code class="question-call">larger(</code>');
    expect(html).toContain('value="3, 3"');
    expect(html).toMatch(/<button type="submit" class="check-button" disabled="">Starting the sandbox…<\/button>/);
    expect(html).toContain('<button type="button" class="back-button">Functions</button>');
  });
});
