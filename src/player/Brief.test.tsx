import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildBrief } from "../engine/brief.ts";
import type { BriefFacts } from "../engine/brief.ts";
import type { Room, RoomPack } from "../engine/types.ts";
import { BriefScreen } from "./Brief.tsx";

function room(name: string): Room {
  return {
    id: `src/${name}.ts#${name}`,
    file: `src/${name}.ts`,
    name,
    line: 1,
    code: `export function ${name}() {}`,
    tier: "run",
    usedBy: 1,
    params: [],
    returns: "unknown",
    bundle: "globalThis.__room = () => 1;",
    inputs: ["[]", "[]"],
    ghosts: [],
  };
}

const pack: RoomPack = {
  repo: "demo",
  generatedAt: "2025-01-01T00:00:00.000Z",
  rooms: [room("smart"), room("topScores"), room("odd\u00A0name")],
};

function render(facts: BriefFacts) {
  return renderToStaticMarkup(
    <BriefScreen lines={buildBrief(facts, pack)} pack={pack} onLink={() => {}} onBack={() => {}} />,
  );
}

const empty: BriefFacts = { predictions: [], planted: null, filed: [] };

describe("BriefScreen smoke render", () => {
  it("shows the Functions button and the Brief heading at the top of the card", () => {
    const html = render(empty);
    expect(html).toMatch(/^<main class="brief-screen"><button type="button" class="back-button">Functions<\/button>/);
    const id = /<section class="brief-card" aria-labelledby="([^"]+)">/.exec(html)?.[1];
    expect(id).toBeDefined();
    expect(html).toContain(`<section class="brief-card" aria-labelledby="${id}"><h1 class="brief-title" id="${id}"><svg class="ghost-mark"`);
    expect(html).toContain('aria-hidden="true" focusable="false">');
    expect(html).toContain("</svg>Brief</h1>");
  });

  it("shows No predictions yet. with no link", () => {
    const html = render(empty);
    expect(html).toContain('<ul class="brief-lines"><li class="brief-line"><span>No predictions yet.</span></li></ul>');
    expect(html).not.toContain("brief-link");
  });

  it("links a whole line once and each name on its own", () => {
    const html = render({
      predictions: [
        { roomId: pack.rooms[0].id, index: 1, right: false },
        { roomId: pack.rooms[1].id, index: 0, right: true },
      ],
      planted: { roomId: pack.rooms[0].id, found: true },
      filed: [{ roomId: pack.rooms[1].id, test: true }],
    });
    expect(html).toContain('<li class="brief-line"><a class="brief-link" href="#">1 of 2 predictions right.</a></li>');
    expect(html).toContain('<li class="brief-line"><a class="brief-link" href="#">1 planted bug found.</a></li>');
    expect(html).toContain(
      '<span>1 bug filed from your answer (</span><a class="brief-link" href="#">topScores</a><span>, test added</span><span>).</span>',
    );
    expect(html).toContain('<span>Review tonight: </span><a class="brief-link" href="#">smart</a><span>.</span>');
  });

  it("shows invisible characters in names as markers", () => {
    const html = render({
      predictions: [{ roomId: pack.rooms[2].id, index: 0, right: false }],
      planted: null,
      filed: [],
    });
    expect(html).toContain('<a class="brief-link" href="#">odd&lt;NBSP&gt;name</a>');
    expect(html).not.toContain("\u00A0");
  });
});

// The <li> bodies in markup order.
function lineBodies(html: string): string[] {
  return [...html.matchAll(/<li class="brief-line">(.*?)<\/li>/g)].map((m) => m[1]);
}

function links(body: string): number {
  return body.match(/<a /g)?.length ?? 0;
}

const [smart, topScores, odd] = pack.rooms.map((r) => r.id);

describe("BriefScreen links", () => {
  it("draws the worked check with whole line links and one link per name", () => {
    const right = (roomId: string, index: number) => ({ roomId, index, right: true });
    const html = render({
      predictions: [
        right(smart, 0),
        { roomId: smart, index: 1, right: false },
        right(topScores, 0),
        { roomId: topScores, index: 1, right: false },
        right(smart, 1),
        right(topScores, 1),
        right(odd, 0),
        right(odd, 1),
      ],
      planted: { roomId: smart, found: true },
      filed: [{ roomId: topScores, test: true }],
    });
    expect(lineBodies(html)).toEqual([
      '<a class="brief-link" href="#">6 of 8 predictions right.</a>',
      '<a class="brief-link" href="#">1 planted bug found.</a>',
      '<span>1 bug filed from your answer (</span><a class="brief-link" href="#">topScores</a><span>, test added</span><span>).</span>',
      '<span>Review tonight: </span><a class="brief-link" href="#">smart</a><span> and </span><a class="brief-link" href="#">topScores</a><span>.</span>',
    ]);
    expect(links(html)).toBe(5);
  });

  it("links each of three review names and each of two filed names on its own", () => {
    const wrong = (roomId: string) => ({ roomId, index: 0, right: false });
    const html = render({
      predictions: [wrong(smart), wrong(topScores), wrong(odd)],
      planted: { roomId: smart, found: false },
      filed: [
        { roomId: smart, test: false },
        { roomId: topScores, test: true },
      ],
    });
    const [predictions, planted, filed, review] = lineBodies(html);
    expect(predictions).toBe('<a class="brief-link" href="#">0 of 3 predictions right.</a>');
    expect(planted).toBe('<a class="brief-link" href="#">0 planted bugs found.</a>');
    expect(filed).toBe(
      '<span>2 bugs filed from your answers (</span><a class="brief-link" href="#">smart</a><span>; </span><a class="brief-link" href="#">topScores</a><span>, test added</span><span>).</span>',
    );
    expect(review).toBe(
      '<span>Review tonight: </span><a class="brief-link" href="#">smart</a><span>, </span><a class="brief-link" href="#">topScores</a><span> and </span><a class="brief-link" href="#">odd&lt;NBSP&gt;name</a><span>.</span>',
    );
    expect([predictions, planted, filed, review].map(links)).toEqual([1, 1, 2, 3]);
  });

  it("keeps No predictions yet. unlinked beside a linked planted line", () => {
    const html = render({ predictions: [], planted: { roomId: smart, found: false }, filed: [] });
    expect(lineBodies(html)).toEqual([
      "<span>No predictions yet.</span>",
      '<a class="brief-link" href="#">0 planted bugs found.</a>',
    ]);
    expect(html).not.toMatch(/<a [^>]*>No predictions yet\.<\/a>/);
  });

  it("shows the Brief heading and the Functions button with any lines", () => {
    const html = render({ predictions: [{ roomId: smart, index: 0, right: true }], planted: null, filed: [] });
    expect(html.match(/<h1 class="brief-title" id="[^"]+"><svg class="ghost-mark"[^]*?<\/svg>Brief<\/h1>/g)?.length).toBe(1);
    expect(html.match(/<button type="button" class="back-button">Functions<\/button>/g)?.length).toBe(1);
    expect(html.indexOf("brief-title")).toBeLessThan(html.indexOf("brief-lines"));
  });
});
