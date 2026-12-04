import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { DefenseBug, Room, RoomPack } from "../engine/types.ts";
import crosscheckText from "../../public/examples/crosscheck.json?raw";
import text1978 from "../../public/examples/buggy-1978.json?raw";
import { FunctionList, HomeScreen, functionOrder } from "./FunctionList.tsx";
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

describe("the large title", () => {
  const shown = pack();
  const title = (onHome?: () => void) => {
    const html = renderToStaticMarkup(
      <HomeScreen
        load={{ ok: true, name: shown.repo, pack: shown }}
        onOpen={() => {}}
        usable={null}
        onPlanted={() => {}}
        onBrief={() => {}}
        onHome={onHome}
      />,
    );
    return html.slice(html.indexOf('<h1 class="home-title">'), html.indexOf("</h1>") + 5);
  };

  it("is one link to the home page holding the mark and the name when onHome is given", () => {
    const h1 = title(() => {});
    expect(h1).toContain('<a class="home-title-link" href="/">');
    expect(h1.match(/<a /g)).toHaveLength(1);
    expect(h1.indexOf('class="ghost-mark"')).toBeGreaterThan(h1.indexOf("<a "));
    expect(h1).toContain("Ghost Run</a></h1>");
  });

  it("holds no link without onHome", () => {
    const h1 = title();
    expect(h1).not.toContain("<a ");
    expect(h1).toContain("Ghost Run</h1>");
  });
});

function runRoom(name: string, usedBy: number, startHere?: boolean): Room {
  return {
    ...larger,
    id: `src/math.ts#${name}`,
    name,
    usedBy,
    ...(startHere === undefined ? {} : { startHere }),
  };
}

// Each group's heading and the names it lists, top to bottom.
function groups(rooms: Room[]): { heading: string; names: string[] }[] {
  const html = renderToStaticMarkup(<FunctionList rooms={rooms} onOpen={() => {}} />);
  return html
    .split('<div class="function-list-group">')
    .slice(1)
    .map((part) => ({
      heading: /<h2 class="function-list-heading">([^<]*)<\/h2>/.exec(part)?.[1] ?? "",
      names: [...part.matchAll(/<span class="function-list-name">([^<]*)<\/span>/g)].map((m) => m[1]),
    }));
}

describe("functionOrder", () => {
  it("puts Start here rooms first in pack order, then the rest by usedBy with ties in pack order", () => {
    const rooms = [
      runRoom("a", 1),
      runRoom("b", 0, true),
      runRoom("c", 5),
      send,
      runRoom("d", 1),
      runRoom("e", 9, true),
      runRoom("f", 5, false),
    ];
    expect(functionOrder(rooms).map((room) => room.name)).toEqual(["b", "e", "c", "f", "a", "d"]);
  });

  it("leaves read rooms out", () => {
    expect(functionOrder([send, { ...send, startHere: true }])).toEqual([]);
  });
});

describe("the Start here list", () => {
  it("is the first group and no function shows in two groups", () => {
    const shown = groups([runRoom("a", 3), runRoom("b", 0, true), send, runRoom("c", 1, true)]);
    expect(shown.map((g) => g.heading)).toEqual([
      "Start here",
      "Functions you can run",
      "Functions you cannot run here",
    ]);
    expect(shown[0].names).toEqual(["b", "c"]);
    const all = shown.flatMap((g) => g.names);
    expect(new Set(all).size).toBe(all.length);
  });

  it("draws its rows as the other run rows", () => {
    const html = renderToStaticMarkup(
      <FunctionList rooms={[runRoom("b", 0, true)]} onOpen={() => {}} />,
    );
    expect(html).toContain(
      '<li class="function-list-item"><button type="button" class="function-list-button"><span class="function-list-name">b</span>',
    );
  });

  it("does not show for a pack with no Start here function", () => {
    const shown = groups([runRoom("a", 3), runRoom("b", 0, false), send]);
    expect(shown.map((g) => g.heading)).not.toContain("Start here");
    expect(shown[0].heading).toBe("Functions you can run");
  });

  it("lists partySize then clock for the committed CrossCheck pack", () => {
    const committed = JSON.parse(crosscheckText) as RoomPack;
    const shown = groups(committed.rooms);
    expect(shown[0]).toEqual({ heading: "Start here", names: ["partySize", "clock"] });
    expect(shown.slice(1).flatMap((g) => g.names)).not.toContain("partySize");
    expect(shown.slice(1).flatMap((g) => g.names)).not.toContain("clock");
  });

  it("lists subtract for the committed 1978 pack", () => {
    const committed = JSON.parse(text1978) as RoomPack;
    const shown = groups(committed.rooms);
    expect(shown[0]).toEqual({ heading: "Start here", names: ["subtract"] });
    expect(shown.slice(1).flatMap((g) => g.names)).not.toContain("subtract");
  });
});
