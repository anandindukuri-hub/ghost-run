import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { encode } from "../src/engine/encode.ts";
import type { FlipReply } from "../src/engine/flip.ts";
import type { Room, RoomPack } from "../src/engine/types.ts";
import { handleFlip, hasVitest, INSTALL_LINE, isExported, notExportedMessage } from "../tools/flip-request.ts";
import type { FlipContext } from "../tools/flip-request.ts";

const room: Room = {
  id: "src/lib/leaderboard.ts#topScores",
  file: "src/lib/leaderboard.ts",
  name: "topScores",
  line: 1,
  code: "export function topScores(scores) {\n  return scores.sort().reverse();\n}",
  tier: "run",
  usedBy: 0,
  params: [{ name: "scores", type: "number[]" }],
  returns: "number[]",
  inputs: [],
  ghosts: [],
};

const cleanups: string[] = [];

afterEach(() => {
  for (const dir of cleanups.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function repo(files: Record<string, string>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ghost-run-flip-"));
  cleanups.push(root);
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  return root;
}

describe("messages", () => {
  it("gives the install line and the not exported message", () => {
    expect(INSTALL_LINE).toBe("npm install --save-dev vitest");
    expect(notExportedMessage(room)).toBe("This test needs topScores exported from src/lib/leaderboard.ts.");
  });
});

describe("hasVitest", () => {
  it("finds vitest in devDependencies", () => {
    expect(hasVitest(repo({ "package.json": '{"devDependencies":{"vitest":"^4.1.0"}}' }))).toBe(true);
  });

  it("is false with no package.json", () => {
    expect(hasVitest(repo({}))).toBe(false);
  });

  it("finds vitest in dependencies", () => {
    expect(hasVitest(repo({ "package.json": '{"dependencies":{"vitest":"^4.1.0"}}' }))).toBe(true);
  });

  it("is false when vitest is absent", () => {
    const pkg = '{"dependencies":{"react":"^19.0.0"},"devDependencies":{"typescript":"6.0.3"}}';
    expect(hasVitest(repo({ "package.json": pkg }))).toBe(false);
    expect(hasVitest(repo({ "package.json": '{"vitest":"^4.1.0"}' }))).toBe(false);
  });

  it("is false when vitest sits only under a __proto__ key", () => {
    const pkg = '{"devDependencies":{"__proto__":{"vitest":"1"}},"__proto__":{"dependencies":{"vitest":"1"}}}';
    expect(hasVitest(repo({ "package.json": pkg }))).toBe(false);
  });

  it("is false for a package.json that is not JSON", () => {
    expect(hasVitest(repo({ "package.json": '{"devDependencies":{"vitest":' }))).toBe(false);
  });

  it("is false when package.json is a folder", () => {
    const root = repo({});
    fs.mkdirSync(path.join(root, "package.json"));
    expect(hasVitest(root)).toBe(false);
  });

  it.skipIf(process.platform === "win32" || process.getuid?.() === 0)("is false for a package.json it cannot read", () => {
    const root = repo({ "package.json": '{"devDependencies":{"vitest":"^4.1.0"}}' });
    const file = path.join(root, "package.json");
    fs.chmodSync(file, 0o000);
    try {
      expect(hasVitest(root)).toBe(false);
    } finally {
      fs.chmodSync(file, 0o644);
    }
  });
});

describe("isExported", () => {
  it("is true for export function", () => {
    const root = repo({ "src/lib/leaderboard.ts": "export function topScores(s: number[]) { return s; }\n" });
    expect(isExported(root, room)).toBe(true);
  });

  it("is true for export const", () => {
    const root = repo({ "src/lib/leaderboard.ts": "export const topScores = (s: number[]) => s;\n" });
    expect(isExported(root, room)).toBe(true);
  });

  it("is true for export { f }", () => {
    const root = repo({ "src/lib/leaderboard.ts": "function topScores(s: number[]) { return s; }\nexport { topScores };\n" });
    expect(isExported(root, room)).toBe(true);
  });

  it("is false for export { f as g } under the name f", () => {
    const root = repo({ "src/lib/leaderboard.ts": "function topScores(s: number[]) { return s; }\nexport { topScores as best };\n" });
    expect(isExported(root, room)).toBe(false);
  });

  it("is false for a default only export", () => {
    const root = repo({ "src/lib/leaderboard.ts": "export default function topScores(s: number[]) { return s; }\n" });
    expect(isExported(root, room)).toBe(false);
  });

  it("is false for a plain function and a missing file", () => {
    const root = repo({ "src/lib/leaderboard.ts": "function topScores(s: number[]) { return s; }\n" });
    expect(isExported(root, room)).toBe(false);
    expect(isExported(repo({}), room)).toBe(false);
  });
});

// The worked check in design.md: topScores with the sort-numeric ghost.
const rows: [unknown[], unknown, unknown][] = [
  [[10, 9, 2], [9, 2, 10], [10, 9, 2]],
  [[100, 25, 3], [3, 25, 100], [100, 25, 3]],
  [[5, 40, 300], [5, 40, 300], [300, 40, 5]],
  [[1, 10, 2], [2, 10, 1], [10, 2, 1]],
  [[], [], []],
  [[1], [1], [1]],
  [[3, 1, 2], [3, 2, 1], [3, 2, 1]],
  [[0, 5], [5, 0], [5, 0]],
];

const flipRoom: Room = {
  ...room,
  line: 1,
  inputs: rows.map(([arg]) => JSON.stringify([arg])),
  outputs: rows.map(([, real]) => encode(real)),
  ghosts: [
    {
      rule: "sort-numeric",
      line: 3,
      before: "  return scores.sort().reverse();",
      after: "  return scores.sort((a, b) => a - b).reverse();",
      bundle: "",
      outputs: rows.map(([, , ghost]) => encode(ghost)),
    },
  ],
};

const pack: RoomPack = { repo: "flip-demo", generatedAt: "2025-01-01T00:00:00.000Z", rooms: [flipRoom] };
const VITEST = '{"devDependencies":{"vitest":"^4.1.0"}}';
const EXPORTED = "export function topScores(scores: number[]) {\n  return scores.sort().reverse();\n}\n";

function ctxFor(files: Record<string, string>): FlipContext {
  return { root: fs.realpathSync(repo(files)), repoName: "flip-demo", pack };
}

function request(write: boolean, answers = [{ index: 0, answer: encode([10, 9, 2]) }, { index: 1, answer: encode([100, 25, 3]) }]) {
  return { roomId: flipRoom.id, rule: "sort-numeric", answers, write };
}

const TEST_REL = "tests/ghost-run/topScores.test.ts";
const HANDOFF_REL = ".ghost-run/bugs/topScores.md";

describe("handleFlip", () => {
  it("previews both files and writes nothing", async () => {
    const ctx = ctxFor({ "package.json": VITEST, "src/lib/leaderboard.ts": EXPORTED });
    const res = await handleFlip(ctx, request(false));
    expect(res.status).toBe(200);
    const reply = res.body as FlipReply;
    expect(reply.files.map((f) => [f.path, f.exists])).toEqual([[TEST_REL, false], [HANDOFF_REL, false]]);
    expect(reply.files[0].text).toContain("expect(topScores([10, 9, 2])).toEqual([10, 9, 2]);");
    expect(reply.files[1].text).toContain("3.4 WHEN topScores gets [0, 5] THEN the system SHALL CONTINUE TO return [5, 0].");
    expect(reply.message).toBeUndefined();
    expect(fs.existsSync(path.join(ctx.root, "tests"))).toBe(false);
    expect(fs.existsSync(path.join(ctx.root, ".ghost-run"))).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain(ctx.root);
  });

  it("writes both files and a second preview reports them there", async () => {
    const ctx = ctxFor({ "package.json": VITEST, "src/lib/leaderboard.ts": EXPORTED });
    const res = await handleFlip(ctx, request(true));
    expect(res).toEqual({ status: 200, body: { files: [], written: [TEST_REL, HANDOFF_REL] } });
    const text = fs.readFileSync(path.join(ctx.root, TEST_REL), "utf8");
    expect(text).toContain('import { topScores } from "../../src/lib/leaderboard";');
    expect(fs.readFileSync(path.join(ctx.root, HANDOFF_REL), "utf8")).toContain("THEN the system SHALL return");
    const again = await handleFlip(ctx, request(false));
    expect((again.body as FlipReply).files.map((f) => f.exists)).toEqual([true, true]);
  });

  it("refuses a request with no Matched_Input", async () => {
    const ctx = ctxFor({ "package.json": VITEST, "src/lib/leaderboard.ts": EXPORTED });
    const res = await handleFlip(ctx, request(true, [{ index: 0, answer: encode([9, 2, 10]) }]));
    expect(res.status).toBe(400);
    expect(fs.existsSync(path.join(ctx.root, ".ghost-run"))).toBe(false);
  });

  it("gives the install line and writes nothing without vitest", async () => {
    const ctx = ctxFor({ "package.json": "{}", "src/lib/leaderboard.ts": EXPORTED });
    const res = await handleFlip(ctx, request(true));
    expect(res).toEqual({ status: 200, body: { files: [], written: [], install: INSTALL_LINE } });
    expect(fs.existsSync(path.join(ctx.root, ".ghost-run"))).toBe(false);
  });

  it("leaves out the Test_File when the function is not exported", async () => {
    const ctx = ctxFor({ "package.json": VITEST, "src/lib/leaderboard.ts": EXPORTED.replace("export ", "") });
    const preview = await handleFlip(ctx, request(false));
    expect((preview.body as FlipReply).files.map((f) => f.path)).toEqual([HANDOFF_REL]);
    const res = await handleFlip(ctx, request(true));
    expect(res).toEqual({
      status: 200,
      body: { files: [], written: [HANDOFF_REL], message: "This test needs topScores exported from src/lib/leaderboard.ts." },
    });
    expect(fs.existsSync(path.join(ctx.root, TEST_REL))).toBe(false);
  });

  it("refuses a bad rule, a repeated index and a file outside the repo", async () => {
    const ctx = ctxFor({ "package.json": VITEST, "src/lib/leaderboard.ts": EXPORTED });
    expect((await handleFlip(ctx, { ...request(true), rule: "plus-adds" })).status).toBe(400);
    const twice = [{ index: 0, answer: encode([10, 9, 2]) }, { index: 0, answer: encode([10, 9, 2]) }];
    expect((await handleFlip(ctx, request(true, twice))).status).toBe(400);
    const outside: RoomPack = { ...pack, rooms: [{ ...flipRoom, file: "../leaderboard.ts" }] };
    const res = await handleFlip({ ...ctx, pack: outside }, request(true));
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain("leaderboard");
    expect(fs.existsSync(path.join(ctx.root, ".ghost-run"))).toBe(false);
  });
});
