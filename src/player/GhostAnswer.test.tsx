import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readTypedAnswer } from "../../tools/node-sandbox.ts";
import { encode } from "../engine/encode.ts";
import type { Attempt } from "../engine/fit.ts";
import type { Ghost, Room } from "../engine/types.ts";
import { buildFlip, splitInputs } from "../engine/flip.ts";
import type { FlipReply } from "../engine/flip.ts";
import { GhostAnswer, MatchedTable } from "./GhostAnswer.tsx";
import { websiteTexts } from "./websiteFlip.ts";
import { WebsiteFiles } from "./WebsiteFiles.tsx";
import { WritePreview, WriteResult } from "./WritePreview.tsx";
import type { Mode } from "./local.ts";
import { readMatchedRows } from "./matchedRows.ts";
import type { Runner } from "./runner.ts";
import { showValue } from "./showValue.ts";

// The topScores worked check from design.md: the code's results and the sort-numeric ghost's.
const inputs = ["[[10, 9, 2]]", "[[100, 25, 3]]", "[[5, 40, 300]]", "[[]]"];
const real = [[9, 2, 10], [3, 25, 100], [5, 40, 300], []];
const ghostOut = [[10, 9, 2], [100, 25, 3], [300, 40, 5], []];

const ghost: Ghost = {
  rule: "sort-numeric",
  line: 3,
  before: "  return scores.sort().reverse();",
  after: "  return scores.sort((a, b) => a - b).reverse();",
  bundle: "globalThis.__room = (s) => s;",
  outputs: ghostOut.map((v) => encode(v)),
};

const room: Room = {
  id: "src/lib/leaderboard.ts#topScores",
  file: "src/lib/leaderboard.ts",
  name: "topScores",
  line: 1,
  code: "function topScores(scores) {\n  const copy = scores;\n  return scores.sort().reverse();\n}",
  tier: "run",
  usedBy: 1,
  params: [{ name: "scores", type: "number[]" }],
  returns: "number[]",
  bundle: "globalThis.__room = (s) => s;",
  inputs,
  outputs: real.map((v) => encode(v)),
  ghosts: [ghost],
};

function attempt(index: number, answer: unknown): Attempt {
  return {
    index,
    answer: encode(answer),
    real: encode(real[index]),
    ghosts: [encode(ghostOut[index])],
  };
}

// Answers like the ghost at 0 and 1, and a right answer at 3 where the ghost agrees.
const attempts = [attempt(0, [10, 9, 2]), attempt(1, [100, 25, 3]), attempt(3, [])];

const runner: Runner = {
  isReady: () => true,
  subscribe: () => () => {},
  check: () => Promise.reject(new Error("not used")),
  runTwice: () => Promise.reject(new Error("not used")),
  read: readTypedAnswer,
  terminate: () => {},
};

function render(mode: Mode): string {
  return renderToStaticMarkup(
    <GhostAnswer room={room} ghost={ghost} attempts={attempts} runner={runner} mode={mode} onBack={() => {}} />,
  );
}

describe("GhostAnswer", () => {
  it("shows the heading, the line under it and the ghost's changed line", () => {
    const html = render("website");
    expect(html).toContain(">You meant your ghost&#x27;s answer.</h2>");
    expect(html).toContain(
      "<p>Then the code holds your wrong idea too. Ghost Run will write a test from your answers.</p>",
    );
    expect(html).toContain("Your ghost changed line 3");
    expect(html).toContain('<span class="code-number">3</span>');
    expect(html).toContain("  return scores.sort((a, b) =&gt; a - b).reverse();");
    expect(html).not.toContain("scores.sort().reverse()");
    expect(html).toContain(">Pick again</button>");
  });

  it("shows the button for each mode", () => {
    expect(render("local")).toContain(">Write the failing test</button>");
    expect(render("local")).not.toContain("Show the failing test");
    expect(render("website")).toContain(">Show the failing test</button>");
    expect(render("website")).not.toContain("Write the failing test");
  });

  it("opens no Write_Preview and no result before the button is pressed", () => {
    const html = render("local");
    expect(html).not.toContain("Write the files");
    expect(html).not.toContain("Could not write the files.");
    expect(html).not.toContain('disabled=""');
  });

  it("shows no table before the arguments are read", () => {
    expect(render("local")).not.toContain("<table");
  });
});

describe("the Write_Preview", () => {
  const test = { path: "tests/ghost-run/topScores.test.ts", text: "import x;\nline two\n", exists: false };
  const handoff = { path: ".ghost-run/bugs/topScores.md", text: "# Bugfix Requirements Document\n", exists: true };

  function preview(reply: FlipReply, writing = false, slow = false): string {
    return renderToStaticMarkup(
      <WritePreview reply={reply} writing={writing} slow={slow} onWrite={() => {}} onCancel={() => {}} />,
    );
  }

  it("shows each file's path, the already there line and its text, then the two buttons", () => {
    const html = preview({ files: [test, handoff], written: [] });
    expect(html).toContain(">tests/ghost-run/topScores.test.ts</h3>");
    expect(html).toContain(">.ghost-run/bugs/topScores.md</h3>");
    expect(html).toContain("import x;\nline two\n");
    expect(html.split("A file is already there. Writing replaces it.")).toHaveLength(2);
    expect(html.indexOf(".ghost-run/bugs/topScores.md</h3>")).toBeLessThan(html.indexOf("A file is already there."));
    expect(html).toContain(">Write the files</button>");
    expect(html).toContain(">Cancel</button>");
    expect(html.indexOf("Write the files")).toBeLessThan(html.indexOf("Cancel"));
  });

  it("puts the focus target on the first line", () => {
    const html = preview({ files: [test], written: [] });
    expect(html.indexOf("data-first")).toBeLessThan(html.indexOf("tests/ghost-run/topScores.test.ts"));
  });

  it("shows the not exported message first, with the handoff only", () => {
    const message = "This test needs topScores exported from src/lib/leaderboard.ts.";
    const html = preview({ files: [handoff], written: [], message });
    expect(html).toContain("<p>" + message + "</p>");
    expect(html.indexOf(message)).toBeLessThan(html.indexOf(".ghost-run/bugs/topScores.md"));
    expect(html.indexOf("data-first")).toBeLessThan(html.indexOf(message));
    expect(html).not.toContain("tests/ghost-run/topScores.test.ts");
    expect(html).toContain(">Write the files</button>");
  });

  it("shows the install line and no Write the files without vitest", () => {
    const html = preview({ files: [], written: [], install: "npm install --save-dev vitest" });
    expect(html).toContain("<p>This repo has no vitest yet. Install it, then try again:</p>");
    expect(html).toContain(">npm install --save-dev vitest</pre>");
    expect(html).not.toContain("Write the files");
    expect(html).toContain(">Cancel</button>");
  });

  it("shows the function value message and no Write the files", () => {
    const html = preview({ files: [], written: [], message: "A test cannot check a function value." });
    expect(html).toContain("<p>A test cannot check a function value.</p>");
    expect(html).not.toContain("Write the files");
  });

  it("disables both buttons while writing and says Running… once slow", () => {
    expect(preview({ files: [test], written: [] }, true, false)).toContain('disabled="">Write the files</button>');
    const slow = preview({ files: [test], written: [] }, true, true);
    expect(slow).toContain(">Running…</button>");
    expect(slow).toContain('disabled="">Cancel</button>');
  });
});

describe("WriteResult", () => {
  const both = ["tests/ghost-run/topScores.test.ts", ".ghost-run/bugs/topScores.md"];
  const next = "In Kiro chat, pick Bug Fix, attach .ghost-run/bugs/topScores.md with # and ask for the bugfix spec.";

  it("lists each written path in the code font and the next step in a copy box", () => {
    const html = renderToStaticMarkup(<WriteResult name="topScores" written={both} failed={false} />);
    expect(html).toContain("<li><code>tests/ghost-run/topScores.test.ts</code></li>");
    expect(html).toContain("<li><code>.ghost-run/bugs/topScores.md</code></li>");
    expect(html).toContain(">" + next + "</pre>");
    expect(html).not.toContain("Could not write the files.");
  });

  it("shows no next step when nothing was written", () => {
    const html = renderToStaticMarkup(<WriteResult name="topScores" written={[]} failed={false} />);
    expect(html).not.toContain("In Kiro chat");
    expect(html).not.toContain("<ul");
  });

  it("shows the failure line with the paths the server did write and no next step", () => {
    const html = renderToStaticMarkup(
      <WriteResult name="topScores" written={["tests/ghost-run/topScores.test.ts"]} failed={true} />,
    );
    expect(html).toContain("<p>Could not write the files.</p>");
    expect(html).toContain("<code>tests/ghost-run/topScores.test.ts</code>");
    expect(html).not.toContain("In Kiro chat");
  });

  it("shows the not exported message after a write", () => {
    const message = "This test needs topScores exported from src/lib/leaderboard.ts.";
    const html = renderToStaticMarkup(
      <WriteResult name="topScores" written={[".ghost-run/bugs/topScores.md"]} failed={false} message={message} />,
    );
    expect(html).toContain("<p>" + message + "</p>");
    expect(html).toContain(">" + next + "</pre>");
  });
});

describe("readMatchedRows", () => {
  it("lists each Matched_Input in input order with its read arguments", async () => {
    const rows = await readMatchedRows(room, ghost, attempts, readTypedAnswer);
    expect(rows).toEqual([
      { index: 0, args: [[10, 9, 2]], answer: [10, 9, 2], real: [9, 2, 10] },
      { index: 1, args: [[100, 25, 3]], answer: [100, 25, 3], real: [3, 25, 100] },
    ]);
  });

  it("uses the last answer for an input", async () => {
    const twice = [attempt(0, [1]), attempt(0, [10, 9, 2])];
    const rows = await readMatchedRows(room, ghost, twice, readTypedAnswer);
    expect(rows?.map((r) => r.index)).toEqual([0]);
  });

  it("gives null when a read is stopped or fails", async () => {
    expect(await readMatchedRows(room, ghost, attempts, () => Promise.resolve(null))).toBeNull();
    const failed = () => Promise.resolve({ ok: false as const, message: "no" });
    expect(await readMatchedRows(room, ghost, attempts, failed)).toBeNull();
  });

  it("gives null when a read value is not an argument list", async () => {
    const one = () => Promise.resolve({ ok: true as const, value: encode(5) });
    expect(await readMatchedRows(room, ghost, attempts, one)).toBeNull();
  });
});

describe("the website flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("builds the topScores texts with buildFlip and sends no request", async () => {
    const fetchSpy = vi.fn(() => Promise.reject(new Error("no request may go out")));
    vi.stubGlobal("fetch", fetchSpy);
    const texts = await websiteTexts(room, ghost, attempts, readTypedAnswer);
    const answers = new Map<number, unknown>([[0, [10, 9, 2]], [1, [100, 25, 3]], [3, []]]);
    const split = splitInputs(room, ghost, answers);
    expect(split).toEqual({ matched: [0, 1], unchanged: [3] });
    const args = new Map<number, unknown[]>([[0, [[10, 9, 2]]], [1, [[100, 25, 3]]], [3, [[]]]]);
    expect(texts).toEqual(buildFlip({ room, ghost, answers, args, split }));
    expect(texts?.ok).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("gives the function value message when a value holds a function", async () => {
    const fnRoom: Room = { ...room, outputs: [encode([() => 0]), ...real.slice(1).map((v) => encode(v))] };
    const texts = await websiteTexts(fnRoom, ghost, attempts, readTypedAnswer);
    expect(texts).toEqual({ ok: false, message: "A test cannot check a function value." });
  });

  it("gives null when a read fails or nothing matched", async () => {
    expect(await websiteTexts(room, ghost, attempts, () => Promise.resolve(null))).toBeNull();
    expect(await websiteTexts(room, ghost, [attempt(3, [])], readTypedAnswer)).toBeNull();
  });

  it("shows the line and the two texts labeled with their paths", () => {
    const texts = { ok: true as const, test: "import a;\n", handoff: "# Bugfix Requirements Document\n" };
    const html = renderToStaticMarkup(<WebsiteFiles name="topScores" texts={texts} />);
    const line = "The website can&#x27;t save these files. Run Ghost Run on your own repo to save them.";
    expect(html).toContain("<p>" + line + "</p>");
    expect(html).toContain(">tests/ghost-run/topScores.test.ts</p>");
    expect(html).toContain(">.ghost-run/bugs/topScores.md</p>");
    expect(html).toContain(">import a;\n</pre>");
    expect(html).toContain("># Bugfix Requirements Document\n</pre>");
    expect(html.indexOf(line)).toBeLessThan(html.indexOf("tests/ghost-run/topScores.test.ts"));
    expect(html.indexOf("tests/ghost-run/topScores.test.ts")).toBeLessThan(html.indexOf(".ghost-run/bugs"));
  });

  it("shows the function value message in place of the two boxes", () => {
    const texts = { ok: false as const, message: "A test cannot check a function value." };
    const html = renderToStaticMarkup(<WebsiteFiles name="topScores" texts={texts} />);
    expect(html).toContain("<p>A test cannot check a function value.</p>");
    expect(html).not.toContain("<pre");
    expect(html).not.toContain("tests/ghost-run/topScores.test.ts");
  });

  it("renders the website screen with no request to the server", () => {
    const postFlipFn = vi.fn(() => Promise.reject(new Error("no flip request on the website")));
    const html = renderToStaticMarkup(
      <GhostAnswer
        room={room}
        ghost={ghost}
        attempts={attempts}
        runner={runner}
        mode="website"
        onBack={() => {}}
        postFlipFn={postFlipFn}
      />,
    );
    expect(html).toContain(">Show the failing test</button>");
    expect(postFlipFn).not.toHaveBeenCalled();
  });
});

describe("MatchedTable", () => {
  it("shows the three columns with every value through showValue", () => {
    const rows = [{ index: 0, args: [[10, 9, 2], "a\u00a0b"], answer: [10, 9, 2], real: [9, 2, 10] }];
    const html = renderToStaticMarkup(<MatchedTable rows={rows} />);
    expect(html).toContain('<th scope="col">Input</th>');
    expect(html).toContain('<th scope="col">You</th>');
    expect(html).toContain('<th scope="col">The code</th>');
    const input = showValue([10, 9, 2]) + ", " + showValue("a\u00a0b");
    expect(input).not.toContain("\u00a0");
    expect(html).toContain(">" + input.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;") + "</code>");
    expect(html).toContain(">[9, 2, 10]</code>");
  });
});
