import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CodeBox } from "./CodeBox.tsx";

const code = "function f(a) {\n  return a + 1;\n}";

describe("CodeBox", () => {
  it("numbers rows from line and lights no row without a band", () => {
    const html = renderToStaticMarkup(<CodeBox label="Code of f" line={9} code={code} />);
    expect(html).toContain('<pre class="code-box" tabindex="0" role="region" aria-label="Code of f">');
    expect(html).toContain('<span class="code-number"> 9</span>');
    expect(html).toContain('<span class="code-number">11</span>');
    expect(html).not.toContain("code-band");
  });

  it("lights the row at band in file numbering", () => {
    const html = renderToStaticMarkup(<CodeBox label="Code of f" line={9} code={code} band={10} />);
    expect(html.match(/code-band/g)).toHaveLength(1);
    expect(html).toContain(
      '<span class="code-row code-band"><span class="code-number">10</span><span class="code-text">  return a + 1;</span>',
    );
  });
});
