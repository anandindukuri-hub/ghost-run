import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { encode } from "../engine/encode.ts";
import { ROOM_1978_CARD } from "../engine/rules.ts";
import type { Ghost, Room } from "../engine/types.ts";
import { BeatStep, GhostBeaten } from "./Beat.tsx";
import { Flip } from "./Flip.tsx";
import { FunctionList } from "./FunctionList.tsx";
import { FunctionScreen } from "./FunctionScreen.tsx";
import { GhostAnswer } from "./GhostAnswer.tsx";
import { Mirror, MirrorResults, RuleCardView } from "./Mirror.tsx";
import { ResultLine } from "./ResultLine.tsx";
import type { ScreenOutcome } from "./ResultLine.tsx";
import type { Runner } from "./runner.ts";

const runner: Runner = {
  isReady: () => true,
  subscribe: () => () => {},
  check: () => Promise.resolve({ kind: "timeout" }),
  runTwice: () => Promise.resolve({ kind: "timeout" }),
  read: () => Promise.resolve(null),
  terminate: () => {},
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
  bundle: "globalThis.__room = (s) => s;",
  inputs: ["[[10, 9, 2]]", "[[100, 25, 3]]"],
  ghosts: [],
};

// The 1978 room as buggy-1978.json holds it, without its bundles.
const borrow = "    if (t < y[i]) { t += 10; x[i-1] -= 1; }";
const subtractCode = [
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
const room1978: Room = {
  id: "subtract.js#subtract",
  file: "subtract.js",
  name: "subtract",
  line: 1,
  code: subtractCode,
  tier: "run",
  usedBy: 0,
  params: [
    { name: "a", type: "number" },
    { name: "b", type: "number" },
  ],
  returns: "number",
  bundle: "globalThis.__room = (a, b) => a - b;",
  inputs: ["[143, 28]", "[52, 17]", "[400, 1]", "[81, 9]"],
  outputs: ["115", "35", "399", "72"],
  ghosts: [
    {
      rule: "buggy-1978",
      line: 8,
      before: borrow,
      after: "    if (t < y[i]) { [t, y[i]] = [y[i], t]; }",
      bundle: "",
      outputs: ["125", "45", "401", "88"],
    },
    {
      rule: "buggy-no-decrement",
      line: 8,
      before: borrow,
      after: "    if (t < y[i]) { t += 10; }",
      bundle: "",
      outputs: ["125", "45", "409", "82"],
    },
  ],
  codeAnswerOnly: true,
  startHere: true,
};

function render(shown: Room, repoLabel?: string): string {
  return renderToStaticMarkup(
    <FunctionScreen
      room={shown}
      rooms={[shown]}
      runner={runner}
      onOpen={() => {}}
      mode={repoLabel === undefined ? "website" : "local"}
      repoLabel={repoLabel}
    />,
  );
}

describe("FunctionScreen", () => {
  it("opens on the first input with Check and no Next", () => {
    const html = render(room);
    expect(html).toContain("topScores([10, 9, 2])");
    expect(html).not.toContain("[100, 25, 3]");
    expect(html).toContain(">Check</button>");
    expect(html).not.toContain("Next");
  });

  it("shows the no inputs line and no answer box", () => {
    const html = render({ ...room, inputs: [] });
    expect(html).toContain("No inputs for this function yet.");
    expect(html).not.toContain("answer-box");
  });

  it("shows Planted for the demo next to the name of a planted function", () => {
    const html = render({ ...room, planted: true });
    const name = '<h1 class="function-screen-name">topScores</h1>';
    expect(html).toContain(name);
    const after = html.slice(html.indexOf(name) + name.length);
    expect(after.startsWith('<span class="planted-label">')).toBe(true);
    expect(after).toMatch(/^<span class="planted-label"><svg[^>]*aria-hidden="true"/);
    expect(html.match(/Planted for the demo/g)?.length).toBe(1);
  });

  it("shows no planted label for a function that is not planted", () => {
    expect(render(room)).not.toContain("Planted for the demo");
    expect(render({ ...room, planted: false })).not.toContain("Planted for the demo");
  });

  it("shows the repo name in the header only when it is given", () => {
    const html = render(room, "crosscheck-demo");
    const header = html.slice(0, html.indexOf("</header>"));
    expect(header).toContain('<p class="repo-label">Your repo: crosscheck-demo</p>');
    expect(render(room)).not.toContain("Your repo");
  });

  it("never shows a path as the repo name", () => {
    const html = render(room, "/tmp/ghost-run-sample/crosscheck-demo");
    expect(html).toContain("Your repo: crosscheck-demo<");
    expect(html).not.toContain("/tmp/");
  });
});

describe("FunctionScreen with the session props", () => {
  function withSession(shown: Room, repoLabel?: string): string {
    return renderToStaticMarkup(
      <FunctionScreen
        room={shown}
        rooms={[shown]}
        runner={runner}
        onOpen={() => {}}
        mode={repoLabel === undefined ? "website" : "local"}
        repoLabel={repoLabel}
        onPrediction={() => {}}
        onFiled={() => {}}
      />,
    );
  }

  it.each([
    ["the first input", room, undefined],
    ["local mode", room, "crosscheck-demo"],
    ["a planted function", { ...room, planted: true }, undefined],
    ["no inputs", { ...room, inputs: [] }, undefined],
    ["the 1978 room", room1978, undefined],
  ] as [string, Room, string | undefined][])(
    "draws the same markup on %s with or without them",
    (_, shown, repoLabel) => {
      expect(withSession(shown, repoLabel)).toBe(render(shown, repoLabel));
    },
  );

  it("shows neither new button", () => {
    for (const html of [render(room), withSession(room, "crosscheck-demo")]) {
      expect(html).not.toContain("Expose the planted bug");
      expect(html).not.toContain("planted-button");
      expect(html).not.toMatch(/<button[^>]*>[^<]*Brief/);
    }
  });
});

describe("the 1978 room", () => {
  const card = ROOM_1978_CARD.replace(/'/g, "&#x27;");

  it("shows the function in the 1978 terminal skin", () => {
    expect(render(room1978)).toContain('<main class="function-screen skin-1978">');
    expect(render(room)).toContain('<main class="function-screen">');
    expect(render({ ...room, codeAnswerOnly: true })).not.toContain("skin-1978");
  });

  it("shows the room card in the rule card's place before a ghost is named", () => {
    const html = render(room1978);
    expect(html).toContain(
      '<div class="play-side"><section class="rule-card room-card" aria-label="About the 1978 room"><p>' +
        card +
        "</p></section>",
    );
    expect(html.match(/rule-card/g)?.length).toBe(1);
    expect(html).not.toContain("Split at line");
  });

  it("shows no room card on any other function", () => {
    expect(render(room)).not.toContain("room-card");
  });
});

// The words a person sees or hears: text between tags and the aria, title and alt values.
// Class names and data attributes are left out.
function screenWords(html: string): string {
  const said = [...html.matchAll(/\s(?:aria-[a-z]+|title|alt|placeholder)="([^"]*)"/g)].map(
    (m) => m[1],
  );
  const text = html.replace(/<[^>]*>/g, " ");
  return [text, ...said].join(" ");
}

function saysRoom(html: string): boolean {
  return /\brooms?\b/i.test(screenWords(html).replace(/the 1978 room/gi, ""));
}

describe("the word function on screen", () => {
  const ghost: Ghost = {
    rule: "sort-numeric",
    line: 3,
    before: "  return scores.sort().reverse();",
    after: "  return scores.sort((a, b) => a - b).reverse();",
    bundle: "",
  };
  const withGhost: Room = { ...room, ghosts: [ghost] };
  const read: Room = { ...room, id: "src/net.ts#send", tier: "read", why: "calls the network" };
  const outcomes: ScreenOutcome[] = [
    { kind: "graded", equal: true, result: [10, 9, 2], answer: [10, 9, 2] },
    { kind: "graded", equal: false, where: "at [0]", result: [9, 2, 10], answer: [10, 9, 2] },
    { kind: "timeout" },
    { kind: "twoAnswers" },
    { kind: "failed", message: "boom" },
    { kind: "unreadable", message: "not one value" },
    { kind: "answerTimeout" },
    { kind: "stale" },
  ];
  const screens: [string, string][] = [
    ["the first input", render(room)],
    ["a planted function", render({ ...room, planted: true })],
    ["no inputs", render({ ...room, inputs: [] })],
    ["no bundle", render({ ...room, bundle: undefined })],
    ["the 1978 room", render(room1978)],
    ["the 1978 room's mirror", renderToStaticMarkup(<Mirror room={room1978} ghost={room1978.ghosts[0]} />)],
    ["the function list", renderToStaticMarkup(<FunctionList rooms={[room, read]} onOpen={() => {}} />)],
    ["the mirror", renderToStaticMarkup(<Mirror room={withGhost} ghost={ghost} />)],
    [
      "the mirror results",
      renderToStaticMarkup(
        <MirrorResults name="topScores" input="[[10, 9, 2]]" real={encode([9, 2, 10])} ghost={null} />,
      ),
    ],
    ["the rule card", renderToStaticMarkup(<RuleCardView ghost={ghost} matched={2} wrong={2} />)],
    ["the flip", renderToStaticMarkup(<Flip codeAnswerOnly={false} onPick={() => {}} />)],
    ["the code only flip", renderToStaticMarkup(<Flip codeAnswerOnly={true} onPick={() => {}} />)],
    ["the beat step", renderToStaticMarkup(<BeatStep step={0} total={2} />)],
    [
      "Ghost beaten",
      renderToStaticMarkup(
        <GhostBeaten
          rows={[{ input: "[[5, 40, 300]]", answer: encode([5, 40, 300]), ghost: null }]}
        />,
      ),
    ],
    ...(["local", "website"] as const).map((mode): [string, string] => [
      "My ghost's answer in " + mode + " mode",
      renderToStaticMarkup(
        <GhostAnswer
          room={withGhost}
          ghost={ghost}
          attempts={[]}
          runner={runner}
          mode={mode}
          onBack={() => {}}
        />,
      ),
    ]),
    ...outcomes.map((outcome): [string, string] => [
      "the result " + outcome.kind,
      renderToStaticMarkup(<ResultLine outcome={outcome} />),
    ]),
  ];

  it.each(screens)("never says room on %s", (_, html) => {
    expect(saysRoom(html)).toBe(false);
  });

  it("finds room in text and aria labels but not in class names", () => {
    expect(saysRoom('<p class="room">A function</p>')).toBe(false);
    expect(saysRoom("<p>Open the 1978 room</p>")).toBe(false);
    expect(saysRoom("<p>Open this room</p>")).toBe(true);
    expect(saysRoom('<button aria-label="Rooms">x</button>')).toBe(true);
  });
});

describe("FunctionScreen startAt from a brief link", () => {
  const three: Room = { ...room, inputs: [...room.inputs, "[[5, 40, 300]]"] };

  function at(shown: Room, startAt?: number): string {
    return renderToStaticMarkup(
      <FunctionScreen
        room={shown}
        rooms={[shown]}
        runner={runner}
        onOpen={() => {}}
        mode="website"
        startAt={startAt}
      />,
    );
  }

  function asked(html: string): string | undefined {
    return /<code class="question-call">([^<]*)<\/code>/.exec(html)?.[1];
  }

  it("opens on the input it names in place of the first", () => {
    const html = at(three, 2);
    expect(asked(html)).toBe("topScores([5, 40, 300])");
    expect(html).not.toContain("[10, 9, 2]");
    expect(html).toContain(">Check</button>");
    expect(html).not.toContain("Next");
    expect(asked(at(room1978, 1))).toBe("subtract(52, 17)");
  });

  it("falls back to the first input for a position outside Room.inputs", () => {
    for (const bad of [3, 99, -1, 1.5, Number.NaN]) {
      expect(asked(at(three, bad))).toBe("topScores([10, 9, 2])");
      expect(at(three, bad)).toBe(at(three, 0));
    }
  });

  it.each([
    ["the first input", room],
    ["a planted function", { ...room, planted: true }],
    ["no inputs", { ...room, inputs: [] }],
    ["no bundle", { ...room, bundle: undefined }],
    ["the 1978 room", room1978],
  ] as [string, Room][])("draws the same markup on %s with no startAt", (_, shown) => {
    expect(at(shown)).toBe(render(shown));
    expect(at(shown)).toBe(at(shown, 0));
  });

  it("shows the no inputs line whatever startAt says", () => {
    expect(at({ ...room, inputs: [] }, 2)).toContain("No inputs for this function yet.");
  });
});
