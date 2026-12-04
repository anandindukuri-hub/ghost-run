import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import favicon from "../../public/favicon.svg?raw";
import { Glyph } from "./glyph.tsx";
import { GLYPH_BODY, GLYPH_EYES, GLYPH_VIEW_BOX } from "./glyphShape.ts";

describe("Glyph", () => {
  it("is hidden from screen readers when it has no label", () => {
    const html = renderToStaticMarkup(<Glyph />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('focusable="false"');
    expect(html).not.toContain("role=");
    expect(html).not.toContain("<title>");
  });

  it("is an image with its label when labeled", () => {
    const html = renderToStaticMarkup(<Glyph label="matches your answer" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="matches your answer"');
    expect(html).toContain("<title>matches your answer</title>");
    expect(html).not.toContain("aria-hidden");
  });

  it("draws a 2 px accent stroke with a faint fill", () => {
    const html = renderToStaticMarkup(<Glyph />);
    expect(html).toContain('stroke="#8ab4f8"');
    expect(html).toContain('stroke-width="2"');
    expect(html).toContain('vector-effect="non-scaling-stroke"');
    expect(html).toContain('fill-opacity="0.15"');
  });

  it("takes its size in px", () => {
    const html = renderToStaticMarkup(<Glyph size={28} />);
    expect(html).toContain('width="28"');
    expect(html).toContain('height="28"');
  });

  it("has the same shape as the favicon", () => {
    expect(favicon).toContain(`viewBox="${GLYPH_VIEW_BOX}"`);
    expect(favicon).toContain(`d="${GLYPH_BODY}"`);
    for (const e of GLYPH_EYES) {
      expect(favicon).toContain(`cx="${e.cx}" cy="${e.cy}" rx="${e.rx}" ry="${e.ry}"`);
    }
    expect(favicon).toContain('stroke="#8ab4f8" stroke-width="2"');
  });
});
