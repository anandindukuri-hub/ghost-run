import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DefenseBug, Room, RoomPack } from "../engine/types.ts";
import { FunctionList, HomeScreen } from "./FunctionList.tsx";
import { usableDefenseBug } from "./pack.ts";
import type { PackResult } from "./pack.ts";

const larger: Room = {
  id: "src/math.ts#larger",
  file: "src/math.ts",
  name: "larger",
  line: 4,
  code: "export function larger(a: number, b: number) {\n  if (a > b) return a;\n  return b;\n}",
  tier: "run",
  usedBy: 2,
  params: [
    { name: "a", type: "number" },
    { name: "b", type: "number" },
  ],
  returns: "unknown",
  bundle: "globalThis.__room = (a, b) => (a > b ? a : b);",
  inputs: ["[1, 2]"],
  ghosts: [],
};

const send: Room = {
  id: "src/net.ts#send",
  file: "src/net.ts",
  name: "send",
  line: 1,
  code: "export function send(url: string) {\n  return fetch(url);\n}",
  tier: "read",
  why: "calls the network",
  usedBy: 0,
  params: [{ name: "url", type: "string" }],
  returns: "unknown",
  inputs: [],
  ghosts: [],
};

const flip: DefenseBug = {
  roomId: larger.id,
  rule: "compare-flip",
  line: 5,
  code: larger.code.replace("a > b", "a >= b"),
  bundle: "globalThis.__room = (a, b) => (a >= b ? a : b);",
};

function pack(defenseBugs?: DefenseBug[]): RoomPack {
  return {
    repo: "crosscheck-demo",
    generatedAt: "2025-01-01T00:00:00.000Z",
    rooms: [larger, send],
    ...(defenseBugs === undefined ? {} : { defenseBugs }),
  };
}

function home(shown: RoomPack, load: PackResult | null = { ok: true, name: shown.repo, pack: shown }): string {
  return renderToStaticMarkup(
    <HomeScreen
      load={load}
      onOpen={() => {}}
      usable={usableDefenseBug(shown)}
      onPlanted={() => {}}
      onBrief={() => {}}
    />,
  );
}

const BUTTON =
  '<div class="home-actions"><button type="button" class="planted-button">Expose the planted bug</button>';

describe("Expose the planted bug on the home screen", () => {
  it("shows once, under the title and above the list, with a Usable_Defense_Bug", () => {
    const html = home(pack([flip]));
    expect(html).toContain(BUTTON);
    expect(html.match(/Expose the planted bug/g)?.length).toBe(1);
    expect(html.indexOf("</header>")).toBeLessThan(html.indexOf("home-actions"));
    expect(html.indexOf("home-actions")).toBeLessThan(html.indexOf("function-list"));
  });

  it("shows for the first usable entry after unusable ones", () => {
    const outside = { ...flip, line: 40 };
    expect(home(pack([outside, flip]))).toContain(BUTTON);
  });

  it("shows no button for a pack with no DefenseBug", () => {
    expect(home(pack())).not.toContain("Expose the planted bug");
    expect(home(pack([]))).not.toContain("planted-button");
  });

  it("shows no button when the only DefenseBug is not usable", () => {
    const unusable: DefenseBug[][] = [
      [{ ...flip, roomId: send.id }],
      [{ ...flip, roomId: "src/gone.ts#gone" }],
      [{ ...flip, bundle: "" }],
      [{ ...flip, line: 3 }],
      [{ ...flip, line: 8 }],
    ];
    for (const bugs of unusable) {
      const html = home(pack(bugs));
      expect(html).not.toContain("Expose the planted bug");
      expect(html).not.toContain("planted-button");
    }
  });

  it("shows no button while the pack loads or after it fails", () => {
    const shown = pack([flip]);
    expect(home(shown, null)).not.toContain("Expose the planted bug");
    const failed: PackResult = { ok: false, message: "Could not load x.json." };
    expect(home(shown, failed)).not.toContain("Expose the planted bug");
  });
});

describe("the Functions list the function screen opens", () => {
  it("shows neither new button, even for a pack with a Usable_Defense_Bug", () => {
    const shown = pack([flip]);
    expect(usableDefenseBug(shown)).not.toBeNull();
    const html = renderToStaticMarkup(
      <FunctionList rooms={shown.rooms} onOpen={() => {}} currentId={larger.id} />,
    );
    expect(html).toContain("Shown now");
    expect(html).not.toContain("Expose the planted bug");
    expect(html).not.toContain("planted-button");
    expect(html).not.toMatch(/<button[^>]*>[^<]*Brief/);
    expect(html).not.toContain("home-actions");
  });
});

describe("Brief on the home screen", () => {
  const BRIEF = '<button type="button" class="brief-button">Brief</button>';

  it("shows after Expose the planted bug in the actions row", () => {
    const html = home(pack([flip]));
    expect(html).toContain(BUTTON + BRIEF + "</div>");
    expect(html.match(/class="brief-button"/g)?.length).toBe(1);
    expect(html.indexOf("brief-button")).toBeLessThan(html.indexOf("function-list"));
  });

  it("shows alone once a pack loads with no Usable_Defense_Bug", () => {
    for (const shown of [pack(), pack([]), pack([{ ...flip, bundle: "" }])]) {
      expect(home(shown)).toContain('<div class="home-actions">' + BRIEF + "</div>");
    }
  });

  it("shows no Brief while the pack loads or after it fails", () => {
    const shown = pack([flip]);
    const failed: PackResult = { ok: false, message: "Could not load x.json." };
    for (const html of [home(shown, null), home(shown, failed)]) {
      expect(html).not.toContain("brief-button");
      expect(html).not.toContain("home-actions");
    }
  });

  it("is not in the Functions list the function screen opens", () => {
    const html = renderToStaticMarkup(
      <FunctionList rooms={pack([flip]).rooms} onOpen={() => {}} currentId={larger.id} />,
    );
    expect(html).not.toContain("brief-button");
    expect(html).not.toMatch(/>Brief</);
  });
});
