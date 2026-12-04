import { isValidElement } from "react";
import type { FunctionComponent, ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { readTypedAnswer } from "../../tools/node-sandbox.ts";
import crosscheckText from "../../public/examples/crosscheck.json?raw";
import { decode, encode } from "../engine/encode.ts";
import { fit } from "../engine/fit.ts";
import type { Attempt } from "../engine/fit.ts";
import { printValue } from "../engine/literal.ts";
import { ROOM_1978_CARD } from "../engine/rules.ts";
import type { Ghost, Room, RoomPack } from "../engine/types.ts";
import { BeatStep, GhostBeaten } from "./Beat.tsx";
import { Flip } from "./Flip.tsx";
import { FunctionList } from "./FunctionList.tsx";
import {
  commonAnswer,
  commonButton,
  FunctionScreen,
  helpRow,
  showGuess,
} from "./FunctionScreen.tsx";
import type { FunctionScreenProps } from "./FunctionScreen.tsx";
import { moveByKey } from "./keys.ts";
import type { MoveEvent } from "./keys.ts";
import { GhostAnswer } from "./GhostAnswer.tsx";
import { attemptFor } from "./inputFlow.ts";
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

describe("Try a common wrong answer", () => {
  const ghost: Ghost = {
    rule: "sort-numeric",
    line: 3,
    before: "  return scores.sort().reverse();",
    after: "  return scores.sort((a, b) => a - b).reverse();",
    bundle: "",
    outputs: [encode([10, 9, 2])],
  };
  // Every Requirement 14.1 condition holds at input 0.
  const ready: Room = { ...room, outputs: [encode([9, 2, 10])], ghosts: [ghost] };
  const withGhostOutputs = (outputs: (string | null)[]): Room => ({
    ...ready,
    ghosts: [{ ...ghost, outputs }],
  });

  const committed = JSON.parse(crosscheckText) as RoomPack;
  const top = committed.rooms.find((r) => r.name === "topScores");
  if (top === undefined) throw new Error("crosscheck.json has no topScores");

  // Not sure? Pick one. follows it in the same row.
  const helpRow =
    '<div class="help-row"><button type="button" class="help-button">Try a common wrong answer</button>';

  type ElementProps = { children?: ReactNode; className?: string; onClick?: () => void };

  function elements(node: ReactNode): ReactElement<ElementProps>[] {
    if (Array.isArray(node)) return node.flatMap(elements);
    if (!isValidElement<ElementProps>(node)) return [];
    return [node, ...elements(node.props.children)];
  }

  function props(shown: Room, extra: Partial<FunctionScreenProps>): FunctionScreenProps {
    return { room: shown, rooms: [shown], runner, onOpen: () => {}, mode: "website", ...extra };
  }

  // Renders the screen and then its Question by hand inside one probe, so their hooks run
  // in a real render. Pressing the button there is a render phase update, which the server
  // renderer applies before it writes the markup.
  function pressCommon(screen: FunctionScreenProps): { html: string; found: boolean } {
    let found = false;
    let pressed = false;
    function Probe() {
      const question = elements(FunctionScreen(screen)).find(
        (e) => typeof e.type === "function" && e.type.name === "Question",
      );
      if (question === undefined) throw new Error("no Question");
      const tree = (question.type as FunctionComponent<ElementProps>)(question.props) as ReactNode;
      const help = elements(tree).find((e) => e.props.className === "help-button");
      if (!pressed && help !== undefined) {
        pressed = true;
        found = true;
        help.props.onClick?.();
      }
      return tree;
    }
    return { html: renderToStaticMarkup(<Probe />), found };
  }

  it("gives the box text when every condition holds", () => {
    expect(commonAnswer(ready, 0)).toBe("[10, 9, 2]");
  });

  it.each([
    ["no ghost", { ...ready, ghosts: [] }],
    ["no code result", { ...ready, outputs: undefined }],
    ["no code result at the input", { ...ready, outputs: [] }],
    ["a null ghost result", withGhostOutputs([null])],
    ["a ghost result equal to the code's", withGhostOutputs([encode([9, 2, 10])])],
    ["a value that holds a function", withGhostOutputs([encode([() => 1])])],
  ] as [string, Room][])("gives null for %s", (_, shown) => {
    expect(commonAnswer(shown, 0)).toBeNull();
  });

  it("shows only on an example function that waits for an answer and names no ghost", () => {
    expect(commonButton(ready, 0, true, false, null)).toBe("[10, 9, 2]");
    expect(commonButton(ready, 0, false, false, null)).toBeNull();
    expect(commonButton(ready, 0, true, true, null)).toBeNull();
    expect(commonButton(ready, 0, true, false, 0)).toBeNull();
  });

  it("draws the button in the help row on an example function before any answer", () => {
    const html = renderToStaticMarkup(<FunctionScreen {...props(top, { beginner: true })} />);
    expect(html).toContain(helpRow);
    expect(html.match(/Try a common wrong answer/g)).toHaveLength(1);
  });

  it("draws no common answer button with beginner false", () => {
    for (const html of [
      renderToStaticMarkup(<FunctionScreen {...props(top, { beginner: false })} />),
      renderToStaticMarkup(<FunctionScreen {...props(top, {})} />),
    ]) {
      expect(html).not.toContain("Try a common wrong answer");
    }
  });

  it("fills the box and checks nothing when pressed", () => {
    let checks = 0;
    const counting: Runner = {
      ...runner,
      check: () => {
        checks++;
        return Promise.resolve({ kind: "timeout" });
      },
    };
    const before = renderToStaticMarkup(<FunctionScreen {...props(top, { beginner: true })} />);
    expect(before).toMatch(/class="answer-box"[^>]*value=""/);
    const { html, found } = pressCommon(props(top, { beginner: true, runner: counting }));
    expect(found).toBe(true);
    expect(html).toMatch(/class="answer-box"[^>]*value="\[10, 9, 2\]"/);
    expect(html).toContain(">Check</button>");
    expect(html).not.toContain("You said");
    expect(checks).toBe(0);
  });

  // A form field with neither id nor name shows up as an issue in the browser's tools.
  it("names the answer box", () => {
    const html = renderToStaticMarkup(<FunctionScreen {...props(top, { beginner: true })} />);
    expect(html).toMatch(/<input [^>]*class="answer-box"[^>]* name="answer"/);
  });

  it("fills the first ghost's answers on the committed topScores and fit names sort-numeric", async () => {
    const texts = [0, 1].map((i) => commonAnswer(top, i));
    expect(texts).toEqual(["[10, 9, 2]", "[100, 25, 3]"]);
    for (const [i, text] of texts.entries()) {
      const { html } = pressCommon(props(top, { beginner: true, startAt: i }));
      expect(html).toContain(`value="${text}"`);
    }
    const attempts: Attempt[] = [];
    for (const [i, text] of texts.entries()) {
      const read = await readTypedAnswer(text ?? "");
      if (!read.ok) throw new Error(read.message);
      attempts.push(attemptFor(top, i, decode(read.value), null));
    }
    const named = fit(top, attempts);
    expect(typeof named === "object" && named.rule).toBe("sort-numeric");
  }, 20000);
});

describe("the guess line", () => {
  const guess = '<p class="question-guess">Take a guess. Even a wrong guess helps you learn.</p>';
  const oneAttempt: Attempt = {
    index: 0,
    answer: encode([10, 9, 2]),
    real: encode([9, 2, 10]),
    ghosts: [],
  };

  // The props App passes in each mode: website example packs set beginner, local mode does not.
  const modes: [string, Partial<FunctionScreenProps>][] = [
    ["website mode", { mode: "website", beginner: true }],
    ["local mode", { mode: "local", beginner: false, repoLabel: "crosscheck-demo" }],
  ];

  it.each(modes)("shows under the question with no attempts in %s", (_, extra) => {
    for (const shown of [room, room1978]) {
      const html = renderToStaticMarkup(
        <FunctionScreen
          room={shown}
          rooms={[shown]}
          runner={runner}
          onOpen={() => {}}
          mode="website"
          {...extra}
        />,
      );
      expect(html.match(/question-guess/g)).toHaveLength(1);
      const question = html.indexOf('<code class="question-call">');
      expect(question).toBeGreaterThan(-1);
      expect(html.indexOf(guess)).toBeGreaterThan(question);
    }
  });

  it("is gone after one attempt", () => {
    expect(showGuess([])).toBe(true);
    expect(showGuess([oneAttempt])).toBe(false);
    expect(showGuess([oneAttempt, { ...oneAttempt, index: 1 }])).toBe(false);
  });
});

describe("Not sure? Pick one. and the Choices", () => {
  const committed = JSON.parse(crosscheckText) as RoomPack;
  const found = committed.rooms.find((r) => r.name === "topScores");
  if (found === undefined) throw new Error("crosscheck.json has no topScores");
  const top: Room = found;

  const pickButton = '<button type="button" class="help-button">Not sure? Pick one.</button>';
  const common = '<button type="button" class="help-button">Try a common wrong answer</button>';
  const closed = { beginner: false, answered: false, named: null, choicesOpen: false, pickedHere: false };

  type ElementProps = {
    children?: ReactNode;
    className?: string;
    disabled?: boolean;
    onClick?: () => void;
  };

  function elements(node: ReactNode): ReactElement<ElementProps>[] {
    if (Array.isArray(node)) return node.flatMap(elements);
    if (!isValidElement<ElementProps>(node)) return [];
    return [node, ...elements(node.props.children)];
  }

  function text(node: ReactNode): string {
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(text).join("");
    return isValidElement<ElementProps>(node) ? text(node.props.children) : "";
  }

  function props(extra: Partial<FunctionScreenProps>): FunctionScreenProps {
    return { room: top, rooms: [top], runner, onOpen: () => {}, mode: "website", ...extra };
  }

  // A stub runner that records each check's answer text.
  function counting(ready: boolean): { runner: Runner; checks: string[] } {
    const checks: string[] = [];
    return {
      checks,
      runner: {
        ...runner,
        isReady: () => ready,
        check: (_bundle, _input, answer) => {
          checks.push(answer);
          return Promise.resolve({ kind: "timeout" });
        },
      },
    };
  }

  // Renders the screen and its Question by hand inside one probe, so their hooks run in a
  // real render. Each press is a render phase update; the next press runs in the re-render.
  function press(screen: FunctionScreenProps, labels: string[]): { html: string; pressed: number } {
    let pressed = 0;
    function Probe() {
      const question = elements(FunctionScreen(screen)).find(
        (e) => typeof e.type === "function" && e.type.name === "Question",
      );
      if (question === undefined) throw new Error("no Question");
      const tree = (question.type as FunctionComponent<ElementProps>)(question.props) as ReactNode;
      const label = labels[pressed];
      const target = elements(tree).find(
        (e) => e.type === "button" && e.props.className?.startsWith("help-button") && text(e) === label,
      );
      if (label !== undefined && target !== undefined) {
        pressed++;
        target.props.onClick?.();
      }
      return tree;
    }
    return { html: renderToStaticMarkup(<Probe />), pressed };
  }

  it("shows the button with at least 2 Choices and not with 1", () => {
    expect(helpRow(top, 0, closed).pick).toBe(true);
    // topScores([]) has one Choice: the ghost returns the code's answer.
    expect(helpRow(top, 4, closed)).toEqual({ common: null, pick: false, choices: [] });
    expect(renderToStaticMarkup(<FunctionScreen {...props({})} />)).toContain(pickButton);
    const one = renderToStaticMarkup(<FunctionScreen {...props({ startAt: 4 })} />);
    expect(one).toContain("topScores([])");
    expect(one).not.toContain("Not sure? Pick one.");
    expect(one).not.toContain("help-row");
  });

  it("shows the button beside Try a common wrong answer when both show", () => {
    const html = renderToStaticMarkup(<FunctionScreen {...props({ beginner: true })} />);
    expect(html).toContain('<div class="help-row">' + common + pickButton + "</div>");
  });

  it.each([
    ["website mode", { mode: "website", beginner: false }],
    ["local mode", { mode: "local", beginner: false, repoLabel: "crosscheck-demo" }],
  ] as [string, Partial<FunctionScreenProps>][])("shows the button in %s", (_, extra) => {
    const html = renderToStaticMarkup(<FunctionScreen {...props(extra)} />);
    expect(html).toContain('<div class="help-row">' + pickButton + "</div>");
  });

  it("replaces both buttons with the Choices on topScores", () => {
    const { html, pressed } = press(props({ beginner: true }), ["Not sure? Pick one."]);
    expect(pressed).toBe(1);
    expect(html).not.toContain("Not sure? Pick one.");
    expect(html).not.toContain("Try a common wrong answer");
    const choice = (value: string) =>
      `<button type="button" class="help-button help-choice"><code>${value}</code></button>`;
    expect(html).toContain(
      '<div class="help-row">' + choice("[10, 9, 2]") + choice("[9, 2, 10]") + "</div>",
    );
  });

  it("checks a picked Choice once with its box text and hides the Choices", async () => {
    const stub = counting(true);
    const { html, pressed } = press(props({ runner: stub.runner }), [
      "Not sure? Pick one.",
      "[9, 2, 10]",
    ]);
    expect(pressed).toBe(2);
    expect(stub.checks).toEqual([printValue([9, 2, 10])]);
    expect(html).toMatch(/class="answer-box"[^>]*value="\[9, 2, 10\]"/);
    expect(html).not.toContain("help-choice");
    // The result goes to the same line a typed answer's result uses.
    expect(html).toContain('role="status"');
    await Promise.resolve();
    expect(stub.checks).toHaveLength(1);
  });

  it("disables every Choice while the runner is not ready", () => {
    const stub = counting(false);
    const { html } = press(props({ runner: stub.runner }), ["Not sure? Pick one.", "[10, 9, 2]"]);
    expect(html).toContain("Starting the sandbox…");
    const buttons = html.match(/<button[^>]*class="help-button help-choice"[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(2);
    for (const b of buttons) expect(b).toContain('disabled=""');
    expect(stub.checks).toEqual([]);
  });

  it("keeps the Choices open for a later input with no second press", () => {
    const open = { ...closed, choicesOpen: true };
    // Sorted, then rotated left by the input position 1.
    expect(helpRow(top, 1, open).choices.map((c) => c.text)).toEqual(["[3, 25, 100]", "[100, 25, 3]"]);
    expect(helpRow(top, 1, open).pick).toBe(false);
    expect(helpRow(top, 1, { ...open, beginner: true }).common).toBeNull();
    expect(helpRow(top, 0, { ...open, pickedHere: true }).choices).toEqual([]);
  });

  it("shows no Choices and no button once a ghost is named", () => {
    for (const choicesOpen of [false, true]) {
      for (const beginner of [false, true]) {
        const row = helpRow(top, 0, { ...closed, beginner, choicesOpen, named: 0 });
        expect(row).toEqual({ common: null, pick: false, choices: [] });
      }
    }
  });

  it("starts a new function with the Choices closed", () => {
    const keyOf = (screen: FunctionScreenProps) => {
      let key: string | null = null;
      function Probe() {
        const question = elements(FunctionScreen(screen)).find(
          (e) => typeof e.type === "function" && e.type.name === "Question",
        );
        key = question?.key ?? null;
        return null;
      }
      renderToStaticMarkup(<Probe />);
      return key;
    };
    const clock = committed.rooms.find((r) => r.name === "clock");
    if (clock === undefined) throw new Error("crosscheck.json has no clock");
    expect(keyOf(props({}))).toBe(top.id + ":0");
    expect(keyOf(props({ room: clock }))).toBe(clock.id + ":0");
    const html = renderToStaticMarkup(<FunctionScreen {...props({ room: clock })} />);
    expect(html).toContain("Not sure? Pick one.");
    expect(html).not.toContain("help-choice");
  });
});

describe("the purpose line", () => {
  const committed = JSON.parse(crosscheckText) as RoomPack;
  const found = committed.rooms.find((r) => r.name === "topScores");
  if (found === undefined) throw new Error("crosscheck.json has no topScores");
  const top: Room = found;
  const purpose =
    '<p class="function-screen-purpose">Meant to put the highest score first on the leaderboard.</p>';

  it.each([
    ["website mode", { mode: "website", beginner: true }],
    ["local mode", { mode: "local", beginner: false, repoLabel: "crosscheck-demo" }],
  ] as [string, Partial<FunctionScreenProps>][])(
    "shows on topScores's name row after the file in %s",
    (_, extra) => {
      const html = renderToStaticMarkup(
        <FunctionScreen room={top} rooms={[top]} runner={runner} onOpen={() => {}} mode="website" {...extra} />,
      );
      const header = html.slice(0, html.indexOf("</header>"));
      expect(header).toContain(
        '<div class="function-screen-file-row"><p class="function-screen-file">' +
          top.file +
          "</p>" +
          purpose +
          "</div>",
      );
      expect(html.match(/function-screen-purpose/g)).toHaveLength(1);
    },
  );

  it("renders no purpose line for a function with no PURPOSE entry", () => {
    const html = render(room);
    expect(html).not.toContain("function-screen-purpose");
    expect(html).toContain(
      '<div class="function-screen-file-row"><p class="function-screen-file">src/leaderboard.ts</p></div>',
    );
  });
});

describe("J and K on the function screen", () => {
  const order = [room, room1978];

  function press(key: string, id: string, extra: Partial<MoveEvent> = {}) {
    const opened: string[] = [];
    let prevented = false;
    const event: MoveEvent = {
      key,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      target: { tagName: "BODY" },
      defaultPrevented: false,
      preventDefault: () => {
        prevented = true;
      },
      ...extra,
    };
    moveByKey(event, order, id, (to) => opened.push(to.id));
    return { opened, prevented };
  }

  it("opens the next function on J and the previous on K", () => {
    expect(press("j", room.id)).toEqual({ opened: [room1978.id], prevented: true });
    expect(press("k", room1978.id)).toEqual({ opened: [room.id], prevented: true });
  });

  it("stays put at either end", () => {
    expect(press("j", room1978.id)).toEqual({ opened: [], prevented: false });
    expect(press("k", room.id)).toEqual({ opened: [], prevented: false });
  });

  it("ignores J in the answer box, with a modifier or when the key was already used", () => {
    expect(press("j", room.id, { target: { tagName: "INPUT" } }).opened).toEqual([]);
    expect(press("j", room.id, { metaKey: true }).opened).toEqual([]);
    expect(press("j", room.id, { defaultPrevented: true }).opened).toEqual([]);
  });
});
