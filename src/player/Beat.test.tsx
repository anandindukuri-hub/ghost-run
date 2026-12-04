import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { encode } from "../engine/encode.ts";
import { BeatStep, GhostBeaten } from "./Beat.tsx";

describe("BeatStep", () => {
  it("says which input of the beat this is", () => {
    const html = renderToStaticMarkup(<BeatStep step={1} total={2} />);
    expect(html).toContain("Beat your ghost");
    expect(html).toContain("Input 2 of 2. Two right answers beat your ghost.");
  });
});

describe("GhostBeaten", () => {
  it("shows the right answers beside the ghost's wrong ones", () => {
    const rows = [
      { input: "[[5, 40, 300]]", answer: encode([5, 40, 300]), ghost: encode([300, 40, 5]) },
      { input: "[[1, 10, 2]]", answer: encode([2, 10, 1]), ghost: null },
    ];
    const html = renderToStaticMarkup(<GhostBeaten rows={rows} />);
    expect(html).toContain("Ghost beaten");
    expect(html).toContain('class="glyph"');
    expect(html).toContain("You");
    expect(html).toContain("Right");
    expect(html).toContain("Your ghost");
    expect(html).toContain("Not quite");
    expect(html).toContain("[5, 40, 300]</code>");
    expect(html).toContain("[300, 40, 5]</code>");
    expect(html).toContain("[2, 10, 1]</code>");
    expect(html).toContain("<td>Error</td>");
  });
});
