import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Glyph } from "./glyph.tsx";

const TRAIL = 'd="M3 27h7"';

describe("Glyph", () => {
  it("keeps the glyph class on its outer element and draws the ghost mark", () => {
    const html = renderToStaticMarkup(<Glyph />);
    expect(html.startsWith('<span class="glyph">')).toBe(true);
    expect(html).toContain('<svg class="ghost-mark"');
  });

  it("is hidden from screen readers when it has no label", () => {
    const html = renderToStaticMarkup(<Glyph />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('focusable="false"');
    expect(html).not.toContain("visually-hidden");
    expect(html).not.toContain("role=");
    expect(html).not.toContain("<title>");
  });

  it("puts its label words in a visually hidden span", () => {
    const html = renderToStaticMarkup(<Glyph label="matches your answer" />);
    expect(html).toContain('<span class="visually-hidden">matches your answer</span>');
    expect(html).toContain('aria-hidden="true"');
  });

  it("draws no trail unless trail is set", () => {
    expect(renderToStaticMarkup(<Glyph />)).not.toContain(TRAIL);
    expect(renderToStaticMarkup(<Glyph trail={false} />)).not.toContain(TRAIL);
    expect(renderToStaticMarkup(<Glyph trail />)).toContain(TRAIL);
  });

  it("is 20 px by default and takes its size in px", () => {
    const small = renderToStaticMarkup(<Glyph />);
    expect(small).toContain('width="20" height="20"');
    const large = renderToStaticMarkup(<Glyph size={28} />);
    expect(large).toContain('width="28" height="28"');
  });
});
