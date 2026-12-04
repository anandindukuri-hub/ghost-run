import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildBrief, lineText } from "../src/engine/brief.ts";
import type { BriefFacts } from "../src/engine/brief.ts";
import type { Room, RoomPack } from "../src/engine/types.ts";
import { handleDefense } from "../tools/brief-file.ts";
import type { BriefContext } from "../tools/brief-file.ts";
import type { Handled } from "../tools/flip-request.ts";

const TOP = "src/lib/leaderboard.ts#topScores";
const SMART = "src/text.ts#smart";

function room(id: string, name: string, inputs: string[]): Room {
  const file = id.split("#")[0];
  return { id, file, name, line: 1, code: "", tier: "run", usedBy: 0, params: [], returns: "unknown", inputs, ghosts: [] };
}

const pack: RoomPack = {
  repo: "crosscheck-demo",
  generatedAt: "2025-01-01T00:00:00.000Z",
  rooms: [room(TOP, "topScores", ["[[10, 9, 2]]", "[[100, 25, 3]]"]), room(SMART, "smart", ['["wait..."]'])],
  defenseBugs: [{ roomId: TOP, rule: "compare-flip", line: 2, code: "", bundle: "" }],
};

const facts: BriefFacts = {
  predictions: [
    { roomId: TOP, index: 1, right: false },
    { roomId: SMART, index: 0, right: true },
  ],
  planted: { roomId: TOP, found: true },
  filed: [{ roomId: TOP, test: true }],
};

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const clean of cleanups.splice(0).reverse()) clean();
});

function setup(): BriefContext {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "ghost-run-brief-")));
  cleanups.push(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, "crosscheck-demo");
  fs.mkdirSync(root);
  return { root, repoName: "crosscheck-demo", pack };
}

const briefPath = (ctx: BriefContext) => path.join(ctx.root, ".ghost-run", "brief.json");

function expectNoPrivate(reply: Handled, ctx: BriefContext) {
  const text = JSON.stringify(reply);
  expect(text).not.toContain(path.dirname(ctx.root));
  expect(text).not.toContain(os.homedir());
  expect(text).not.toContain(os.tmpdir());
}

describe("handleDefense", () => {
  it("writes only the Brief_File with the repo, the facts and the lines", () => {
    const ctx = setup();
    const reply = handleDefense(ctx, { ...facts, extra: "x" });
    expect(reply).toEqual({ status: 200, body: { ok: true } });
    expectNoPrivate(reply, ctx);
    expect(fs.readdirSync(ctx.root)).toEqual([".ghost-run"]);
    expect(fs.readdirSync(path.join(ctx.root, ".ghost-run"))).toEqual(["brief.json"]);
    const text = fs.readFileSync(briefPath(ctx), "utf8");
    expect(JSON.parse(text)).toEqual({ repo: "crosscheck-demo", facts, lines: buildBrief(facts, pack).map(lineText) });
    expect(text).not.toContain(ctx.root);
    expect(text.endsWith("}\n")).toBe(true);
  });

  it("replaces a Brief_File already there", () => {
    const ctx = setup();
    fs.mkdirSync(path.join(ctx.root, ".ghost-run"));
    fs.writeFileSync(briefPath(ctx), "old text that is much longer than nothing at all");
    const none: BriefFacts = { predictions: [], planted: null, filed: [] };
    expect(handleDefense(ctx, none).status).toBe(200);
    expect(JSON.parse(fs.readFileSync(briefPath(ctx), "utf8")).facts).toEqual(none);
  });

  it("refuses facts that are not valid and writes nothing", () => {
    const ctx = setup();
    const bad = [
      null,
      { ...facts, predictions: [{ roomId: "src/nope.ts#f", index: 0, right: true }] },
      { ...facts, predictions: [{ roomId: TOP, index: 2, right: true }] },
      { ...facts, planted: { roomId: SMART, found: true } },
      { ...facts, filed: [{ roomId: TOP, test: "yes" }] },
    ];
    for (const b of bad) {
      const reply = handleDefense(ctx, b);
      expect(reply).toEqual({ status: 400, body: { error: "The brief facts are not valid." } });
    }
    expect(fs.readdirSync(ctx.root)).toEqual([]);
  });

  it("refuses a Brief_File that is a link and writes on neither side", () => {
    const ctx = setup();
    const outside = path.join(path.dirname(ctx.root), "outside.json");
    fs.writeFileSync(outside, "keep");
    fs.mkdirSync(path.join(ctx.root, ".ghost-run"));
    fs.symlinkSync(outside, briefPath(ctx));
    const reply = handleDefense(ctx, facts);
    expect(reply.status).toBe(400);
    expectNoPrivate(reply, ctx);
    expect(JSON.stringify(reply.body)).not.toContain("outside");
    expect(fs.readFileSync(outside, "utf8")).toBe("keep");
    expect(fs.lstatSync(briefPath(ctx)).isSymbolicLink()).toBe(true);
  });

  it("refuses a .ghost-run that is a link and writes on neither side", () => {
    const ctx = setup();
    const outside = path.join(path.dirname(ctx.root), "outside");
    fs.mkdirSync(outside);
    fs.symlinkSync(outside, path.join(ctx.root, ".ghost-run"));
    const reply = handleDefense(ctx, facts);
    expect(reply.status).toBe(400);
    expectNoPrivate(reply, ctx);
    expect(fs.readdirSync(outside)).toEqual([]);
  });

  it("refuses text that would hold a private path and writes nothing", () => {
    const ctx = setup();
    const reply = handleDefense({ ...ctx, repoName: ctx.root }, facts);
    expect(reply.status).toBe(400);
    expectNoPrivate(reply, ctx);
    expect(fs.readdirSync(ctx.root)).toEqual([]);
  });

  it.skipIf(process.getuid?.() === 0)("answers 500 when the write fails", () => {
    const ctx = setup();
    const dir = path.join(ctx.root, ".ghost-run");
    fs.mkdirSync(dir);
    fs.chmodSync(dir, 0o500);
    cleanups.push(() => fs.chmodSync(dir, 0o700));
    const reply = handleDefense(ctx, facts);
    expect(reply).toEqual({ status: 500, body: { error: "Could not write the brief." } });
    expect(fs.readdirSync(dir)).toEqual([]);
  });
});
