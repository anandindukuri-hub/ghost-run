import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { APP_NAME } from "./copy.ts";
import { TopBar } from "./TopBar.tsx";

function bar(repoLabel?: string): string {
  return renderToStaticMarkup(<TopBar onHome={() => {}} repoLabel={repoLabel} />);
}

// The markup of the one link, from <a to </a>.
function link(html: string): string {
  const start = html.indexOf("<a ");
  return html.slice(start, html.indexOf("</a>", start) + 4);
}

describe("TopBar", () => {
  it("is a header holding one home link with the mark and the name", () => {
    const html = bar();
    expect(html.startsWith('<header class="top-bar">')).toBe(true);
    expect(html.endsWith("</header>")).toBe(true);
    const a = link(html);
    expect(a.startsWith('<a class="top-bar-home" href="/"')).toBe(true);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).not.toContain("<button");
    expect(a).toContain(`<span>${APP_NAME}</span>`);
    expect(APP_NAME).toBe("Ghost Run");
  });

  it("draws the mark at 22 px without its trail", () => {
    const a = link(bar());
    expect(a).toContain('class="ghost-mark"');
    expect(a).toContain('width="22"');
    expect(a).toContain('height="22"');
    expect(a).not.toContain("M3 27h7");
    expect(a.match(/<g /g)).toHaveLength(1);
    expect(a.indexOf("<svg")).toBeLessThan(a.indexOf("<span>"));
  });

  it("uses the href it is given", () => {
    const html = renderToStaticMarkup(<TopBar onHome={() => {}} href="/" />);
    expect(link(html).startsWith('<a class="top-bar-home" href="/"')).toBe(true);
  });

  it("shows Your repo after the link only when a repo is given", () => {
    const html = bar("crosscheck-demo");
    const label = '<p class="repo-label">Your repo: crosscheck-demo</p>';
    expect(html).toContain(label);
    expect(html.indexOf(label)).toBeGreaterThan(html.indexOf("</a>"));
    expect(html.indexOf(label)).toBeLessThan(html.indexOf("</header>"));
    expect(bar()).not.toContain("Your repo");
    expect(bar()).not.toContain("repo-label");
  });
});
