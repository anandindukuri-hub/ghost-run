import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CopyBox } from "./CopyBox.tsx";
import { copyOrSelect } from "./copyText.ts";

const text = 'import { topScores } from "../../src/lib/leaderboard";\n\ndescribe("topScores", () => {});\n';

describe("CopyBox", () => {
  it("keeps the line breaks in a focusable box", () => {
    const html = renderToStaticMarkup(<CopyBox text={text} />);
    expect(html).toContain('<pre class="copy-box-text" tabindex="0">');
    expect(html).toContain("leaderboard&quot;;\n\ndescribe(");
    expect(html).not.toContain("role=");
  });

  it("names the box after its label", () => {
    const html = renderToStaticMarkup(
      <CopyBox label="tests/ghost-run/topScores.test.ts" text={text} />,
    );
    const id = /<p id="([^"]+)" class="copy-box-label">tests\/ghost-run\/topScores.test.ts<\/p>/.exec(html);
    expect(id).not.toBeNull();
    expect(html).toContain(`role="region" aria-labelledby="${id?.[1]}"`);
  });

  it("uses a native button that takes the shared focus ring", () => {
    const html = renderToStaticMarkup(<CopyBox text={text} />);
    expect(html).toContain('<button type="button" class="next-button copy-box-button">Copy</button>');
  });

  it("copies the whole text", async () => {
    const copied: string[] = [];
    let selected = false;
    const ok = await copyOrSelect(
      { writeText: async (t) => void copied.push(t) },
      text,
      () => (selected = true),
    );
    expect(ok).toBe(true);
    expect(copied).toEqual([text]);
    expect(selected).toBe(false);
  });

  it("selects the text when the clipboard refuses or is missing", async () => {
    let selected = 0;
    const select = () => void (selected += 1);
    const refuse = { writeText: () => Promise.reject(new Error("denied")) };
    expect(await copyOrSelect(refuse, text, select)).toBe(false);
    expect(await copyOrSelect(undefined, text, select)).toBe(false);
    expect(selected).toBe(2);
  });
});
