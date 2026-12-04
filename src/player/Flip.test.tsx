import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Flip } from "./Flip.tsx";

describe("Flip", () => {
  it("asks the question above both buttons and their one lines", () => {
    const html = renderToStaticMarkup(<Flip codeAnswerOnly={false} onPick={() => {}} />);
    expect(html).toContain("Which one did you mean?");
    expect(html).toContain("The code&#x27;s answer");
    expect(html).toContain("The code is right. Beat my ghost on two more inputs.");
    expect(html).toContain("My ghost&#x27;s answer");
    expect(html).toContain("The code has the bug. Get the failing test.");
    expect(html.indexOf("Which one")).toBeLessThan(html.indexOf("The code&#x27;s answer"));
  });

  it("shows only the code's answer and no question on a code answer only function", () => {
    const html = renderToStaticMarkup(<Flip codeAnswerOnly={true} onPick={() => {}} />);
    expect(html).toContain("The code&#x27;s answer");
    expect(html).toContain("The code is right. Beat my ghost on two more inputs.");
    expect(html).not.toContain("Which one did you mean?");
    expect(html).not.toContain("My ghost");
  });
});
