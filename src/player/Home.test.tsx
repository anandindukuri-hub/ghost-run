/// <reference types="node" />
// Node types for this test's privacy check: it reads os.homedir() and runs tools/pack.ts.
import os from "node:os";
import { isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { assertNoPrivatePaths } from "../../tools/pack.ts";
import { encode } from "../engine/encode.ts";
import type { Room } from "../engine/types.ts";
import { ONE_LINE, TAGLINE } from "./copy.ts";
import { Home } from "./Home.tsx";
import type { HomeProps } from "./Home.tsx";
import type { PackResult } from "./pack.ts";

const before = "  return scores.sort().reverse();";

const room: Room = {
  id: "src/lib/leaderboard.ts#topScores",
  file: "src/lib/leaderboard.ts",
  name: "topScores",
  line: 2,
  code: "export function topScores(scores: number[]) {\n" + before + "\n}",
  tier: "run",
  usedBy: 0,
  params: [{ name: "scores", type: "number[]" }],
  returns: "unknown",
  inputs: ["[[10, 9, 2]]"],
  outputs: [encode([9, 2, 10])],
  ghosts: [
    {
      rule: "sort-numeric",
      line: 3,
      before,
      after: "  return scores.sort((a, b) => a - b).reverse();",
      bundle: "",
      outputs: [encode([10, 9, 2])],
    },
  ],
};

const loaded: PackResult = {
  ok: true,
  name: "crosscheck",
  pack: { repo: "crosscheck-demo", generatedAt: "2025-01-01T00:00:00.000Z", rooms: [room] },
};
const failed: PackResult = { ok: false, message: 'Could not load "crosscheck". Check the name in the address.' };

const COULD_NOT_LOAD = "Could not load &quot;crosscheck&quot;. Check the name in the address.";
const CAPTION = "A student said topScores([10, 9, 2]) returns [10, 9, 2]. Their wrong idea runs on the right.";
const RACE = "Race this ghost yourself";
const RACE_LINE = "Make the same mistake twice and your ghost appears.";
const LINK = "New to code? Start with the 1978 room.";

type Calls = string[];
type ElementProps = { children?: ReactNode; className?: string; onClick?: (e: unknown) => void };

function propsWith(crosscheck: PackResult | null, calls: Calls): HomeProps {
  return {
    crosscheck,
    onRace: () => calls.push("race"),
    onExampleList: (name) => calls.push("list " + name),
    on1978Function: () => calls.push("1978"),
  };
}

// Renders Home inside a probe so its hooks run in a real render, and keeps the element tree it returned.
function render(crosscheck: PackResult | null, calls: Calls = []): { html: string; tree: ReactNode } {
  const props = propsWith(crosscheck, calls);
  let tree: ReactNode = null;
  function Probe() {
    tree = Home(props);
    return tree;
  }
  const html = renderToStaticMarkup(<Probe />);
  return { html, tree };
}

function elements(node: ReactNode): ReactElement<ElementProps>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<ElementProps>(node)) return [];
  return [node, ...elements(node.props.children)];
}

function byClass(tree: ReactNode, className: string): ReactElement<ElementProps> {
  const found = elements(tree).filter((e) => e.props.className === className);
  expect(found, className).toHaveLength(1);
  return found[0];
}

function click(element: ReactElement<ElementProps>, keys: { metaKey?: boolean } = {}): boolean {
  let prevented = false;
  element.props.onClick?.({
    button: 0,
    metaKey: keys.metaKey ?? false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    preventDefault: () => {
      prevented = true;
    },
  });
  return prevented;
}

function after(html: string, part: string, earlier: string): void {
  expect(html.indexOf(earlier), earlier).toBeGreaterThanOrEqual(0);
  expect(html.indexOf(part, html.indexOf(earlier)), part).toBeGreaterThan(html.indexOf(earlier));
}

describe("Home", () => {
  const { html } = render(loaded);

  it("is the home page with the top bar and About", () => {
    expect(html.startsWith('<main class="home-page"><header class="top-bar">')).toBe(true);
    const bar = html.slice(0, html.indexOf("</header>"));
    expect(bar).toContain("<span>Ghost Run</span>");
    expect(bar).toContain('<button type="button" class="home-about-button">About</button>');
  });

  it("shows the title, the one line and the caption, with no tagline while TAGLINE is empty", () => {
    expect(TAGLINE).toBe("");
    expect(html).toContain('<h1 class="home-headline">Ghost Run</h1>');
    expect(html).toContain(`<p class="home-one-line">${ONE_LINE}</p>`);
    expect(html).not.toContain("home-tagline");
    expect(html).not.toContain("home-one-line-small");
    expect(html).toContain(`<p class="home-caption">${CAPTION}</p>`);
    after(html, "home-one-line", "home-headline");
    after(html, "home-caption", "home-one-line");
  });

  it("draws the replay between the caption and the race button", () => {
    expect(html).toContain("Split at line 3");
    expect(html).not.toContain(COULD_NOT_LOAD);
    after(html, "Split at line 3", "home-caption");
    after(html, RACE, "Split at line 3");
  });

  it("has exactly one filled pill, Race this ghost yourself, with its line under it", () => {
    expect(html.match(/<button /g)).toHaveLength(2);
    expect(html).toContain(`<button type="button" class="home-race-button">${RACE}</button>`);
    expect(html.match(/home-race-button/g)).toHaveLength(1);
    for (const filled of ["planted-button", "check-button", "next-button", "flip-button"]) {
      expect(html).not.toContain(filled);
    }
    expect(html).toContain(`<p class="home-race-line">${RACE_LINE}</p>`);
    after(html, RACE_LINE, RACE);
  });

  it("puts the 1978 link above the two example cards with their names and lines", () => {
    expect(html).toContain(`<a class="home-1978-link" href="/?pack=buggy-1978">${LINK}</a>`);
    expect(html).toContain('<a class="home-card home-card-1978" href="/?pack=buggy-1978">');
    expect(html).toContain('<a class="home-card" href="/?pack=crosscheck">');
    expect(html).toContain('<span class="home-card-name">The 1978 room</span>');
    expect(html).toContain('<span class="home-card-line">BUGGY&#x27;s subtraction ghosts</span>');
    expect(html).toContain('<span class="home-card-name">CrossCheck</span>');
    expect(html).toContain(
      '<span class="home-card-line">An app I built in October, used as an example repo</span>',
    );
    after(html, "home-cards", "home-1978-link");
    after(html, "CrossCheck", "The 1978 room");
    after(html, "home-1978-link", "home-race-line");
  });

  it("ends with the footer: the mark and Ghost Run", () => {
    const footer = html.slice(html.indexOf('<footer class="home-footer">'));
    expect(footer).toContain('class="ghost-mark"');
    expect(footer).toContain('width="18"');
    expect(footer).toContain("<span>Ghost Run</span>");
    expect(html.endsWith("</footer></main>")).toBe(true);
  });

  it("shows the Could not load message in the replay's place when crosscheck fails", () => {
    const page = render(failed).html;
    expect(page).toContain(COULD_NOT_LOAD);
    expect(page).not.toContain("Split at line");
    expect(page).not.toContain("home-replay");
    after(page, COULD_NOT_LOAD, "home-caption");
    after(page, RACE, COULD_NOT_LOAD);
    expect(page).toContain(`class="home-race-button">${RACE}</button>`);
    expect(page).toContain(LINK);
    expect(page).toContain("The 1978 room");
    expect(page).toContain("CrossCheck");
  });

  it("holds no absolute path and no email", () => {
    for (const page of [html, render(failed).html]) {
      expect(page).not.toContain(os.homedir());
      expect(() => assertNoPrivatePaths(page, "/tmp/ghost-run-home")).not.toThrow();
      expect(page).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.-]+/);
    }
  });

  it("calls each control's callback", () => {
    const calls: Calls = [];
    const { tree } = render(loaded, calls);
    click(byClass(tree, "home-race-button"));
    expect(click(byClass(tree, "home-1978-link"))).toBe(true);
    expect(click(byClass(tree, "home-card home-card-1978"))).toBe(true);
    expect(click(byClass(tree, "home-card"))).toBe(true);
    expect(calls).toEqual(["race", "1978", "list buggy-1978", "list crosscheck"]);
  });

  it("starts with the About panel closed and nothing inert", () => {
    expect(html).not.toContain("about-panel");
    expect(html).not.toContain("inert");
  });

  it("lets a click with a modifier key open the link as a link does", () => {
    const calls: Calls = [];
    const { tree } = render(loaded, calls);
    expect(click(byClass(tree, "home-card"), { metaKey: true })).toBe(false);
    expect(click(byClass(tree, "home-1978-link"), { metaKey: true })).toBe(false);
    expect(calls).toEqual([]);
  });
});
