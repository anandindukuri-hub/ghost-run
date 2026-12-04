import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { encode } from "../engine/encode.ts";
import type { Ghost, Room, RoomPack } from "../engine/types.ts";
import crosscheckText from "../../public/examples/crosscheck.json?raw";
import { Replay } from "./Replay.tsx";

const before = "  return scores.sort().reverse();";

const ghost: Ghost = {
  rule: "sort-numeric",
  line: 3,
  before,
  after: "  return scores.sort((a, b) => a - b).reverse();",
  bundle: "",
  outputs: [encode([10, 9, 2])],
};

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
  ghosts: [ghost],
};

const packOf = (rooms: Room[]): RoomPack => ({
  repo: "crosscheck-demo",
  generatedAt: "2025-01-01T00:00:00.000Z",
  rooms,
});

const MISSING = "Could not load &quot;crosscheck&quot;. Check the name in the address.";

describe("Replay", () => {
  const html = renderToStaticMarkup(<Replay pack={packOf([room])} />);

  it("labels both sides and shows the split badge", () => {
    expect(html).toContain("The code");
    expect(html).toContain("Your ghost");
    expect(html).toContain("Split at line 3");
  });

  it("lights the changed line as a band", () => {
    expect(html).toContain('<span class="mirror-real mirror-band">' + before + "</span>");
    expect(html).toContain('<span class="mirror-number mirror-band">3</span>');
  });

  it("shows each side's result under its panel", () => {
    const real = html.match(/<p class="replay-result replay-result-real">.*?<\/p>/)?.[0] ?? "";
    const mine = html.match(/<p class="replay-result replay-result-ghost">.*?<\/p>/)?.[0] ?? "";
    expect(real).toContain('The code returned <code class="result-value">[9, 2, 10]</code>.');
    expect(mine).toContain('Your ghost returned <code class="result-value">[10, 9, 2]</code>.');
    expect(html).not.toContain(MISSING);
  });

  it("holds no answer box and no button", () => {
    expect(html).not.toMatch(/<input\b/);
    expect(html).not.toMatch(/<textarea\b/);
    expect(html).not.toMatch(/<button\b/);
  });
});

describe("Replay with a pack it cannot use", () => {
  const cases: [string, RoomPack][] = [
    ["no topScores function", packOf([{ ...room, id: "src/lib/other.ts#other" }])],
    ["no sort-numeric ghost", packOf([{ ...room, ghosts: [{ ...ghost, rule: "sort-copy" }] }])],
    ["no rooms at all", packOf([])],
  ];

  it.each(cases)("shows the Could not load message with %s", (_name, pack) => {
    const html = renderToStaticMarkup(<Replay pack={pack} />);
    expect(html).toContain('<p class="replay-error" role="alert">' + MISSING + "</p>");
    expect(html).not.toContain("Split at line");
  });
});

// The committed CrossCheck pack (Requirements 8.1, 8.4). The render lives here and not in
// tests/crosscheck-pack.test.ts because tests/ is type checked without JSX.
describe("Replay with the committed crosscheck.json", () => {
  const pack = JSON.parse(crosscheckText) as RoomPack;
  const html = renderToStaticMarkup(<Replay pack={pack} />);

  it("shows both results and the split badge", () => {
    expect(html).toContain('The code returned <code class="result-value">[9, 2, 10]</code>.');
    expect(html).toContain('Your ghost returned <code class="result-value">[10, 9, 2]</code>.');
    expect(html).toContain("Split at line 3");
    expect(html).not.toContain(MISSING);
  });
});
