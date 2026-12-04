/// <reference types="node" />
// Node types for this test's privacy check: it reads os.homedir() and runs tools/pack.ts.
import os from "node:os";
import { isValidElement } from "react";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { assertNoPrivatePaths } from "../../tools/pack.ts";
import { RULE_CARDS } from "../engine/rules.ts";
import { About } from "./About.tsx";
import { REPO_URL } from "./copy.ts";

const STEPS = [
  "Pick a function. Ghost Run asks what it returns for one input.",
  "Give your answer. Ghost Run runs the real code in a sandbox in your browser and grades it.",
  "Make the same mistake twice and your ghost appears: your wrong idea as code beside the real code.",
  "Say which one you meant. If it was the code's answer, beat your ghost. If it was yours, Ghost Run writes the failing test for the bug.",
];
const REAL = "Every grade comes from running the code in a sandbox. No AI model grades anything.";
const PLANTED = 'Functions marked "Planted for the demo" hold a bug put there on purpose.';
const INSPIRED =
  "Inspired by BUGGY (Brown and Burton, 1978). Borrow without decrement is from Brown and VanLehn (1980).";

type ElementProps = { children?: ReactNode; className?: string; onClick?: () => void };

// Text as renderToStaticMarkup writes it.
function escaped(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

// Renders About inside a probe so its hooks run in a real render, and keeps the element tree it returned.
function render(onClose: () => void = () => {}): { html: string; tree: ReactNode } {
  let tree: ReactNode = null;
  function Probe() {
    tree = About({ onClose });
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

function inOrder(html: string, parts: string[]): void {
  let at = -1;
  for (const part of parts) {
    const next = html.indexOf(escaped(part), at + 1);
    expect(next, part).toBeGreaterThan(at);
    at = next;
  }
}

describe("About", () => {
  const { html } = render();

  it("is a modal dialog labelled by its About heading", () => {
    expect(html.startsWith('<div class="about-backdrop"><div class="about-panel" role="dialog" aria-modal="true"')).toBe(
      true,
    );
    const label = /aria-labelledby="([^"]+)"/.exec(html)?.[1];
    expect(label).toBeTruthy();
    expect(html).toContain(`<h2 id="${label}" class="about-title">About</h2>`);
  });

  it("has the Close button", () => {
    expect(html).toContain('<button type="button" class="about-close">Close</button>');
    expect(html.match(/<button /g)).toHaveLength(1);
  });

  it("shows the four steps in order as numbered rows in one group", () => {
    const group = html.slice(html.indexOf('<ol class="about-group">'), html.indexOf("</ol>"));
    expect(group.match(/<li /g)).toHaveLength(4);
    STEPS.forEach((step, i) => {
      expect(group).toContain(
        `<span class="about-step-number" aria-hidden="true">${i + 1}</span><span>${escaped(step)}</span>`,
      );
    });
    inOrder(group, STEPS);
  });

  it("says what is real and what is planted", () => {
    expect(html).toContain(`<p>${escaped(REAL)}</p>`);
    expect(html).toContain(`<p>${escaped(PLANTED)}</p>`);
    inOrder(html, [STEPS[3], REAL, PLANTED]);
  });

  it("lists every rule card's wrong idea and truth in key order", () => {
    const cards = Object.values(RULE_CARDS);
    expect(cards.length).toBeGreaterThan(0);
    const group = html.slice(html.indexOf('<ul class="about-group">'), html.indexOf("</ul>"));
    expect(group.match(/<li /g)).toHaveLength(cards.length);
    for (const card of cards) {
      expect(group).toContain(
        `<span class="about-rule-wrong">${escaped("Your ghost: " + card.wrong)}</span>` +
          `<span class="about-rule-truth">${escaped(card.truth)}</span>`,
      );
    }
    inOrder(group, cards.flatMap((card) => ["Your ghost: " + card.wrong, card.truth]));
    inOrder(html, [PLANTED, "Your ghost: " + cards[0].wrong]);
  });

  it("shows the inspiration line, then the See the code link to REPO_URL", () => {
    expect(html).toContain(`<p class="about-source">${escaped(INSPIRED)}</p>`);
    expect(html).toContain(`<a class="about-link" href="${REPO_URL}">See the code</a>`);
    inOrder(html, [INSPIRED, "See the code"]);
  });

  it("holds no absolute path, user name, home folder or email, with REPO_URL the one GitHub address", () => {
    expect(html.match(/https?:\/\/[^\s"<]+/g)).toEqual([REPO_URL]);
    expect(html).not.toContain(os.homedir());
    expect(() => assertNoPrivatePaths(html, "/tmp/ghost-run-about")).not.toThrow();
    expect(html).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.-]+/);
    const rest = html.split(REPO_URL).join("");
    expect(rest).not.toContain("github");
    expect(rest).not.toMatch(/\/(Users|home)\//);
    const user = os.userInfo().username;
    if (user) expect(rest.toLowerCase()).not.toContain(user.toLowerCase());
  });

  it("calls onClose when Close is clicked", () => {
    let closed = 0;
    const { tree } = render(() => {
      closed += 1;
    });
    const close = elements(tree).filter((e) => e.props.className === "about-close");
    expect(close).toHaveLength(1);
    close[0].props.onClick?.();
    expect(closed).toBe(1);
  });
});
