import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { buildBrief, lineText } from "../src/engine/brief.ts";
import type { BriefFacts } from "../src/engine/brief.ts";
import type { Room, RoomPack } from "../src/engine/types.ts";
import { startServer } from "../tools/local.ts";
import type { LocalServer } from "../tools/local.ts";

type Reply = { status: number; body: string };

// One request to the server with the given headers. Host defaults to the server's own.
function request(port: number, urlPath: string, headers: Record<string, string>, body: string): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, method: "POST", path: urlPath, headers: { Host: `127.0.0.1:${port}`, ...headers } },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

const POST_HEADERS = { "Content-Type": "application/json", "X-Ghost-Run": "1" };
const BRIEF = ".ghost-run/brief.json";

// Every folder and file under dir, repo relative and sorted.
function tree(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(path.join(dir, prefix), { withFileTypes: true })) {
    const rel = path.join(prefix, entry.name);
    out.push(rel);
    if (entry.isDirectory()) out.push(...tree(dir, rel));
  }
  return out.sort();
}

const TOP = "src/lib/leaderboard.ts#topScores";
const SMART = "src/text.ts#smart";
const CODE = "export function topScores(scores: number[]) {\n  return scores.sort().reverse();\n}\n";

function room(id: string, name: string, code: string, inputs: string[]): Room {
  const file = id.split("#")[0];
  return { id, file, name, line: 1, code, tier: "run", usedBy: 0, params: [], returns: "unknown", inputs, ghosts: [] };
}

const rooms: Room[] = [
  room(TOP, "topScores", CODE.trimEnd(), ["[[10, 9, 2]]", "[[100, 25, 3]]"]),
  room(SMART, "smart", "export function smart(s: string) {\n  return s;\n}", ['["wait..."]']),
];

const facts: BriefFacts = {
  predictions: [
    { roomId: TOP, index: 0, right: false },
    { roomId: TOP, index: 1, right: true },
    { roomId: SMART, index: 0, right: false },
  ],
  planted: { roomId: TOP, found: true },
  filed: [{ roomId: TOP, test: true }],
};
const factsBody = JSON.stringify(facts);

describe("POST /api/defense on the Local_Server", () => {
  const made: string[] = [];
  const servers: LocalServer[] = [];
  let dist: string;

  type Repo = { dir: string; pack: RoomPack; server: LocalServer; paths: string[] };

  beforeAll(async () => {
    dist = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ghost-run-dist-"));
    fs.writeFileSync(path.join(dist, "index.html"), "<!doctype html><title>Ghost Run</title>\n");
  });

  afterEach(async () => {
    for (const server of servers.splice(0)) await server.close();
    for (const dir of made.splice(0)) await fs.promises.rm(dir, { recursive: true, force: true });
  });

  afterAll(async () => {
    await fs.promises.rm(dist, { recursive: true, force: true });
  });

  async function tempDir(prefix: string): Promise<string> {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), prefix));
    made.push(dir);
    return dir;
  }

  // A fresh temp repo whose pack holds one DefenseBug, with a server on port 0.
  async function openRepo(extra: string[] = []): Promise<Repo> {
    const dir = await tempDir("ghost-run-repo-");
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ devDependencies: { vitest: "^4.1.0" } }));
    fs.mkdirSync(path.join(dir, "src", "lib"), { recursive: true });
    fs.writeFileSync(path.join(dir, "src", "lib", "leaderboard.ts"), CODE);
    fs.writeFileSync(path.join(dir, "src", "text.ts"), "export function smart(s: string) {\n  return s;\n}\n");
    const pack: RoomPack = {
      repo: path.basename(dir),
      generatedAt: "2025-01-01T00:00:00.000Z",
      rooms,
      defenseBugs: [{ roomId: TOP, rule: "compare-flip", line: 2, code: CODE.trimEnd(), bundle: "" }],
    };
    const server = await startServer({ repoPath: dir, pack, port: 0, distDir: dist });
    servers.push(server);
    const folders = [dir, dist, os.tmpdir(), ...extra];
    const paths = [...new Set(folders.flatMap((f) => [f, fs.realpathSync(f)]))];
    return { dir, pack, server, paths };
  }

  async function post(repo: Repo, headers: Record<string, string>, body: string): Promise<Reply> {
    const reply = await request(repo.server.port, "/api/defense", headers, body);
    for (const p of repo.paths) expect(reply.body).not.toContain(p);
    return reply;
  }

  it("listens on a port it got from port 0", async () => {
    const repo = await openRepo();
    expect(repo.server.port).toBeGreaterThan(0);
    expect(repo.server.port).not.toBe(4317);
  });

  it("a Host that is not an Own_Host gets 403 and writes nothing", async () => {
    const repo = await openRepo();
    const before = tree(repo.dir);
    const port = repo.server.port;
    for (const host of [`evil.example:${port}`, `127.0.0.1:${port + 1}`, "evil.example"]) {
      const reply = await post(repo, { ...POST_HEADERS, Host: host }, factsBody);
      expect(reply.status).toBe(403);
    }
    expect(tree(repo.dir)).toEqual(before);
    expect(fs.existsSync(path.join(repo.dir, ".ghost-run"))).toBe(false);
  });

  it("a POST without X-Ghost-Run: 1 gets 403 and writes nothing", async () => {
    const repo = await openRepo();
    const before = tree(repo.dir);
    const sets: Record<string, string>[] = [
      { "Content-Type": "application/json" },
      { "Content-Type": "application/json", "X-Ghost-Run": "2" },
    ];
    for (const headers of sets) {
      const reply = await post(repo, headers, factsBody);
      expect(reply.status).toBe(403);
    }
    expect(tree(repo.dir)).toEqual(before);
    expect(fs.existsSync(path.join(repo.dir, ".ghost-run"))).toBe(false);
  });

  it("a POST whose Content-Type is not application/json gets 403 and writes nothing", async () => {
    const repo = await openRepo();
    const before = tree(repo.dir);
    for (const type of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x"]) {
      const reply = await post(repo, { "Content-Type": type, "X-Ghost-Run": "1" }, factsBody);
      expect(reply.status).toBe(403);
    }
    const none = await post(repo, { "X-Ghost-Run": "1" }, factsBody);
    expect(none.status).toBe(403);
    expect(tree(repo.dir)).toEqual(before);
    expect(fs.existsSync(path.join(repo.dir, ".ghost-run"))).toBe(false);
  });

  it("a valid POST gets 200 and writes only the Brief_File with the Brief_Builder's lines", async () => {
    const repo = await openRepo();
    const before = tree(repo.dir);
    const reply = await post(repo, POST_HEADERS, factsBody);
    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.body)).toEqual({ ok: true });
    expect(tree(repo.dir)).toEqual([...before, ".ghost-run", BRIEF].sort());
    const text = fs.readFileSync(path.join(repo.dir, BRIEF), "utf8");
    const lines = buildBrief(facts, repo.pack).map(lineText);
    expect(lines).toEqual([
      "1 of 3 predictions right.",
      "1 planted bug found.",
      "1 bug filed from your answer (topScores, test added).",
      "Review tonight: topScores and smart.",
    ]);
    expect(JSON.parse(text)).toEqual({ repo: path.basename(repo.dir), facts, lines });
    for (const p of repo.paths) expect(text).not.toContain(p);
  });

  it("facts that name a room not in the pack get 400 and write nothing", async () => {
    const repo = await openRepo();
    const before = tree(repo.dir);
    const unknown = "src/nope.ts#nope";
    const bodies: BriefFacts[] = [
      { ...facts, predictions: [{ roomId: unknown, index: 0, right: true }] },
      { ...facts, planted: { roomId: unknown, found: true } },
      { ...facts, filed: [{ roomId: unknown, test: false }] },
    ];
    for (const body of bodies) {
      const reply = await post(repo, POST_HEADERS, JSON.stringify(body));
      expect(reply.status).toBe(400);
      expect(JSON.parse(reply.body)).toHaveProperty("error");
    }
    expect(tree(repo.dir)).toEqual(before);
    expect(fs.existsSync(path.join(repo.dir, ".ghost-run"))).toBe(false);
  });

  for (const target of ["a file", "nothing"] as const) {
    it(`a Brief_File that is a symbolic link to ${target} gets 400 and writes on neither side`, async () => {
      const outside = await tempDir("ghost-run-outside-");
      const repo = await openRepo([outside]);
      const aim = path.join(outside, "brief.json");
      if (target === "a file") fs.writeFileSync(aim, "keep");
      fs.mkdirSync(path.join(repo.dir, ".ghost-run"));
      fs.symlinkSync(aim, path.join(repo.dir, BRIEF));
      const before = tree(repo.dir);
      const outsideBefore = tree(outside);

      const reply = await post(repo, POST_HEADERS, factsBody);
      expect(reply.status).toBe(400);
      expect(JSON.parse(reply.body)).toHaveProperty("error");
      expect(reply.body).not.toContain("outside");

      expect(tree(repo.dir)).toEqual(before);
      expect(fs.lstatSync(path.join(repo.dir, BRIEF)).isSymbolicLink()).toBe(true);
      expect(tree(outside)).toEqual(outsideBefore);
      if (target === "a file") expect(fs.readFileSync(aim, "utf8")).toBe("keep");
      else expect(fs.existsSync(aim)).toBe(false);
    });
  }
});
