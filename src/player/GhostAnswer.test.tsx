import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Ghost } from "../engine/types.ts";
import { GhostAnswer } from "./GhostAnswer.tsx";

const ghost: Ghost = {
  rule: "sort-numeric",
  line: 3,
  before: "  return scores.sort().reverse();",
  after: "  return scores.sort((a, b) => a - b).reverse();",
  bundle: "globalThis.__room = (s) => s;",
};

describe("GhostAnswer", () => {
  it("shows the handoff line with the ghost's changed line", () => {
    const html = renderToStaticMarkup(<GhostAnswer ghost={ghost} onBack={() => {}} />);
    expect(html).toContain("Then the code holds your wrong idea too.");
    expect(html).toContain("Your ghost changed line 3");
    expect(html).toContain('<span class="code-number">3</span>');
    expect(html).toContain("  return scores.sort((a, b) =&gt; a - b).reverse();");
    expect(html).not.toContain("scores.sort().reverse()");
    expect(html).toContain(">Pick again</button>");
  });

  it("shows no failing test yet", () => {
    const html = renderToStaticMarkup(<GhostAnswer ghost={ghost} onBack={() => {}} />);
    expect(html.toLowerCase()).not.toContain("test");
  });
});
