import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { encode } from "../src/engine/encode.ts";
import type { FlipReply } from "../src/engine/flip.ts";
import type { Room, RoomPack } from "../src/engine/types.ts";
import { MAX_BODY } from "../tools/local-checks.ts";
import { startServer } from "../tools/local.ts";
import type { LocalServer } from "../tools/local.ts";

type Reply = { status: number; headers: http.IncomingHttpHeaders; body: string };
type Send = { headers?: Record<string, string>; body?: string | Buffer; chunks?: Buffer[] };

// One request to the server. A reset after the response arrived still gives that response,
// because the server closes the connection after a 413 while the client may still be sending.
function request(port: number, method: string, urlPath: string, send: Send = {}): Promise<Reply> {
  return new Promise((resolve, reject) => {
    let reply: Reply | null = null;
    const chunks: Buffer[] = [];
    let settled = false;
    const done = () => {
      if (settled || reply === null) return;
      settled = true;
      resolve({ ...reply, body: Buffer.concat(chunks).toString("utf8") });
    };
    const failed = (error: Error) => {
      if (reply !== null) return done();
      if (settled) return;
      settled = true;
      reject(error);
    };
    const req = http.request(
      { host: "127.0.0.1", port, method, path: urlPath, headers: { Host: `127.0.0.1:${port}`, ...send.headers } },
      (res) => {
        reply = { status: res.statusCode ?? 0, headers: res.headers, body: "" };
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", done);
        res.on("error", done);
        res.on("close", done);
      },
    );
    req.on("error", failed);
    if (send.chunks !== undefined) {
      for (const chunk of send.chunks) req.write(chunk);
      req.end();
    } else {
      req.end(send.body);
    }
  });
}

const POST_HEADERS = { "Content-Type": "application/json", "X-Ghost-Run": "1" };

function expectSafeHeaders(reply: Reply): void {
  expect(reply.headers["cache-control"]).toBe("no-store");
  expect(reply.headers["x-content-type-options"]).toBe("nosniff");
  expect(Object.keys(reply.headers).some((h) => h.startsWith("access-control-allow-"))).toBe(false);
}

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

const CODE = "export function topScores(scores: number[]) {\n  return scores.sort().reverse();\n}\n";

const room: Room = {
  id: "src/lib/leaderboard.ts#topScores",
  file: "src/lib/leaderboard.ts",
  name: "topScores",
  line: 1,
  code: CODE.trimEnd(),
  tier: "run",
  usedBy: 0,
  params: [{ name: "scores", type: "number[]" }],
  returns: "unknown",
  inputs: rows.map(([arg]) => JSON.stringify([arg])),
  outputs: rows.map(([, real]) => encode(real)),
  ghosts: [
    {
      rule: "sort-numeric",
      line: 2,
      before: "  return scores.sort().reverse();",
      after: "  return scores.sort((a, b) => a - b).reverse();",
      bundle: "",
      outputs: rows.map(([, , ghost]) => encode(ghost)),
    },
  ],
};

const flipPreview = JSON.stringify({
  roomId: room.id,
  rule: "sort-numeric",
  answers: [
    { index: 0, answer: encode([10, 9, 2]) },
    { index: 1, answer: encode([100, 25, 3]) },
  ],
  write: false,
});

const stateBody = JSON.stringify({
  roomId: room.id,
  attempts: [{ index: 0, answer: encode([10, 9, 2]), real: encode([9, 2, 10]), ghosts: [encode([10, 9, 2])] }],
  ghosts: [],
  beaten: [],
});

describe("the Local_Server's request checks", () => {
  const INDEX = "<!doctype html><title>Ghost Run</title>\n";
  const SCRIPT = "console.log(1);\n";
  let repo: string;
  let dist: string;
  let server: LocalServer;
  let pack: RoomPack;
  let before: string[];

  beforeAll(async () => {
    repo = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ghost-run-repo-"));
    dist = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ghost-run-dist-"));
    fs.writeFileSync(path.join(repo, "package.json"), JSON.stringify({ devDependencies: { vitest: "^4.1.0" } }));
    fs.mkdirSync(path.join(repo, "src", "lib"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "lib", "leaderboard.ts"), CODE);
    fs.writeFileSync(path.join(dist, "index.html"), INDEX);
    fs.mkdirSync(path.join(dist, "assets"));
    fs.writeFileSync(path.join(dist, "assets", "app.js"), SCRIPT);
    pack = { repo: path.basename(repo), generatedAt: "2025-01-01T00:00:00.000Z", rooms: [room] };
    before = tree(repo);
    server = await startServer({ repoPath: repo, pack, port: 0, distDir: dist });
  });

  afterAll(async () => {
    await server?.close();
    await fs.promises.rm(repo, { recursive: true, force: true });
    await fs.promises.rm(dist, { recursive: true, force: true });
  });

  function expectNothingWritten(): void {
    expect(tree(repo)).toEqual(before);
    expect(fs.existsSync(path.join(repo, "tests", "ghost-run"))).toBe(false);
    expect(fs.existsSync(path.join(repo, ".ghost-run"))).toBe(false);
  }

  function expectNoPath(reply: Reply): void {
    expect(reply.body).not.toContain(repo);
    expect(reply.body).not.toContain(dist);
    expect(reply.body).not.toContain(os.tmpdir());
  }

  it("listens on a port it got from port 0", () => {
    expect(server.port).toBeGreaterThan(0);
    expect(server.port).not.toBe(4317);
  });

  it("GET / returns dist/index.html", async () => {
    const reply = await request(server.port, "GET", "/");
    expect(reply.status).toBe(200);
    expect(reply.headers["content-type"]).toBe("text/html; charset=utf-8");
    expect(reply.body).toBe(INDEX);
    expectSafeHeaders(reply);
  });

  it("GET / also answers on localhost:<port>", async () => {
    const reply = await request(server.port, "GET", "/", { headers: { Host: `localhost:${server.port}` } });
    expect(reply.status).toBe(200);
    expect(reply.body).toBe(INDEX);
    expectSafeHeaders(reply);
  });

  it("GET /api/pack returns the pack unchanged as JSON", async () => {
    const reply = await request(server.port, "GET", "/api/pack");
    expect(reply.status).toBe(200);
    expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
    expect(reply.body).toBe(JSON.stringify(pack));
    expect(JSON.parse(reply.body)).toEqual(pack);
    expectSafeHeaders(reply);
  });

  it("a file inside dist is served with its type", async () => {
    const reply = await request(server.port, "GET", "/assets/app.js");
    expect(reply.status).toBe(200);
    expect(reply.headers["content-type"]).toBe("text/javascript; charset=utf-8");
    expect(reply.body).toBe(SCRIPT);
    expectSafeHeaders(reply);
  });

  it("a Host that is not the server's own gets 403 for GET /, GET /api/pack and a POST", async () => {
    const host = { Host: `evil.example:${server.port}` };
    const replies = [
      await request(server.port, "GET", "/", { headers: host }),
      await request(server.port, "GET", "/api/pack", { headers: host }),
      await request(server.port, "POST", "/api/state", { headers: { ...POST_HEADERS, ...host }, body: stateBody }),
    ];
    for (const reply of replies) {
      expect(reply.status).toBe(403);
      expect(reply.body).not.toBe(INDEX);
      expect(reply.body).not.toContain("topScores");
      expectNoPath(reply);
      expectSafeHeaders(reply);
    }
    expectNothingWritten();
  });

  it("an own host with another port gets 403", async () => {
    const reply = await request(server.port, "GET", "/api/pack", { headers: { Host: `127.0.0.1:${server.port + 1}` } });
    expect(reply.status).toBe(403);
    expectSafeHeaders(reply);
  });

  it("a POST without X-Ghost-Run: 1 gets 403 and writes nothing", async () => {
    for (const urlPath of ["/api/state", "/api/flip"]) {
      const body = urlPath === "/api/state" ? stateBody : flipPreview;
      const reply = await request(server.port, "POST", urlPath, {
        headers: { "Content-Type": "application/json" },
        body,
      });
      expect(reply.status).toBe(403);
      expectNoPath(reply);
      expectSafeHeaders(reply);
    }
    const wrong = await request(server.port, "POST", "/api/state", {
      headers: { "Content-Type": "application/json", "X-Ghost-Run": "2" },
      body: stateBody,
    });
    expect(wrong.status).toBe(403);
    expectNothingWritten();
  });

  it("a POST whose Content-Type is not application/json gets 403 and writes nothing", async () => {
    for (const type of ["text/plain", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x"]) {
      const reply = await request(server.port, "POST", "/api/state", {
        headers: { "Content-Type": type, "X-Ghost-Run": "1" },
        body: stateBody,
      });
      expect(reply.status).toBe(403);
      expectSafeHeaders(reply);
    }
    const none = await request(server.port, "POST", "/api/state", { headers: { "X-Ghost-Run": "1" }, body: stateBody });
    expect(none.status).toBe(403);
    expectNothingWritten();
  });

  it("a POST with application/json; charset=utf-8 passes the checks", async () => {
    const reply = await request(server.port, "POST", "/api/flip", {
      headers: { "Content-Type": "application/json; charset=utf-8", "X-Ghost-Run": "1" },
      body: flipPreview,
    });
    expect(reply.status).toBe(200);
    expect(reply.headers["content-type"]).toBe("application/json; charset=utf-8");
    expectNoPath(reply);
    expectSafeHeaders(reply);
    expectNothingWritten();
  });

  it("a body over 1 MB with Content-Length gets 413 and writes nothing", async () => {
    const headers = { ...POST_HEADERS, "Content-Length": String(MAX_BODY + 1) };
    const reply = await request(server.port, "POST", "/api/state", { headers });
    expect(reply.status).toBe(413);
    expectSafeHeaders(reply);
    expectNothingWritten();
  });

  it("a chunked body that grows past 1 MB gets 413 and writes nothing", async () => {
    const piece = Buffer.alloc(64 * 1024, 0x20);
    const chunks = [...Array.from({ length: MAX_BODY / piece.length }, () => piece), Buffer.alloc(1, 0x20)];
    const reply = await request(server.port, "POST", "/api/state", { headers: POST_HEADERS, chunks });
    expect(reply.status).toBe(413);
    expectSafeHeaders(reply);
    expectNothingWritten();
  });

  it("a body that is not JSON gets 400 and writes nothing", async () => {
    for (const urlPath of ["/api/state", "/api/flip"]) {
      const reply = await request(server.port, "POST", urlPath, { headers: POST_HEADERS, body: "{not json" });
      expect(reply.status).toBe(400);
      expectNoPath(reply);
      expectSafeHeaders(reply);
    }
    expectNothingWritten();
  });

  it("a missing file and a folder get 404 and never the index", async () => {
    for (const urlPath of ["/missing.html", "/assets", "/assets/", "/some/route", "/api/other", "/%2e%2e/package.json"]) {
      const reply = await request(server.port, "GET", urlPath);
      expect(reply.status).toBe(404);
      expect(reply.body).not.toBe(INDEX);
      expect(reply.body).not.toContain("<title>");
      expectNoPath(reply);
      expectSafeHeaders(reply);
    }
  });

  it("a POST to another path gets 404 and writes nothing", async () => {
    const reply = await request(server.port, "POST", "/api/pack", { headers: POST_HEADERS, body: stateBody });
    expect(reply.status).toBe(404);
    expectSafeHeaders(reply);
    expectNothingWritten();
  });

  it("OPTIONS gets 404 with no Access-Control-Allow- header", async () => {
    for (const urlPath of ["/", "/api/state", "/api/flip"]) {
      const reply = await request(server.port, "OPTIONS", urlPath, {
        headers: {
          Origin: "https://evil.example",
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "content-type, x-ghost-run",
        },
      });
      expect(reply.status).toBe(404);
      expectSafeHeaders(reply);
    }
    expectNothingWritten();
  });
});

describe("the Local_Server's flip and state routes", () => {
  const TEST_FILE = "tests/ghost-run/topScores.test.ts";
  const HANDOFF = ".ghost-run/bugs/topScores.md";
  const made: string[] = [];
  const servers: LocalServer[] = [];
  let dist: string;

  type RepoSetup = {
    vitest?: boolean; // vitest in devDependencies, default true
    exported?: boolean; // topScores exported, default true
    rooms?: Room[]; // the pack's rooms, default the topScores Room
    link?: ".ghost-run" | "tests/ghost-run"; // a symbolic link to a folder outside the repo
  };
  type Repo = { dir: string; outside: string | null; server: LocalServer; paths: string[] };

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

  // A fresh temp repo with a server on port 0. afterEach closes it and deletes the folders.
  async function openRepo(setup: RepoSetup = {}): Promise<Repo> {
    const dir = await tempDir("ghost-run-repo-");
    const deps = setup.vitest === false ? {} : { vitest: "^4.1.0" };
    fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ devDependencies: deps }));
    fs.mkdirSync(path.join(dir, "src", "lib"), { recursive: true });
    const code = setup.exported === false ? CODE.replace("export function", "function") : CODE;
    fs.writeFileSync(path.join(dir, "src", "lib", "leaderboard.ts"), code);
    let outside: string | null = null;
    if (setup.link !== undefined) {
      outside = await tempDir("ghost-run-outside-");
      fs.mkdirSync(path.join(dir, path.dirname(setup.link)), { recursive: true });
      fs.symlinkSync(outside, path.join(dir, setup.link), "dir");
    }
    const pack: RoomPack = { repo: path.basename(dir), generatedAt: "2025-01-01T00:00:00.000Z", rooms: setup.rooms ?? [room] };
    const server = await startServer({ repoPath: dir, pack, port: 0, distDir: dist });
    servers.push(server);
    const folders = [dir, dist, os.tmpdir(), ...(outside === null ? [] : [outside])];
    const paths = [...new Set(folders.flatMap((f) => [f, fs.realpathSync(f)]))];
    return { dir, outside, server, paths };
  }

  // The worked check: the student gave the ghost's result on the first two inputs.
  function flipBody(write: boolean, roomId = room.id): string {
    return JSON.stringify({
      roomId,
      rule: "sort-numeric",
      answers: [
        { index: 0, answer: encode([10, 9, 2]) },
        { index: 1, answer: encode([100, 25, 3]) },
      ],
      write,
    });
  }

  async function post(repo: Repo, urlPath: string, body: string): Promise<Reply> {
    const reply = await request(repo.server.port, "POST", urlPath, { headers: POST_HEADERS, body });
    for (const p of repo.paths) expect(reply.body).not.toContain(p);
    expectSafeHeaders(reply);
    return reply;
  }

  function read(repo: Repo, rel: string): string {
    return fs.readFileSync(path.join(repo.dir, rel), "utf8");
  }

  it("a preview returns both files with repo relative paths and exists false and writes nothing", async () => {
    const repo = await openRepo();
    const before = tree(repo.dir);
    const reply = await post(repo, "/api/flip", flipBody(false));
    expect(reply.status).toBe(200);
    const body = JSON.parse(reply.body) as FlipReply;
    expect(body.files.map((f) => [f.path, f.exists])).toEqual([
      [TEST_FILE, false],
      [HANDOFF, false],
    ]);
    expect(body.written).toEqual([]);
    expect(body.message).toBeUndefined();
    const [test, handoff] = body.files.map((f) => f.text);
    expect(test).toContain('import { topScores } from "../../src/lib/leaderboard";');
    expect(test).toContain("expect(topScores([10, 9, 2])).toEqual([10, 9, 2]);");
    expect(test).toContain("expect(topScores([100, 25, 3])).toEqual([100, 25, 3]);");
    expect(handoff).toContain("1.1 WHEN topScores gets [10, 9, 2] THEN the system returns [9, 2, 10].");
    expect(handoff).toContain("2.1 WHEN topScores gets [10, 9, 2] THEN the system SHALL return [10, 9, 2].");
    expect(handoff).toContain("THEN the system SHALL CONTINUE TO return");
    expect(tree(repo.dir)).toEqual(before);
  });

  it("write: true writes the Test_File and the Handoff_File and a second preview reports both as there", async () => {
    const repo = await openRepo();
    const preview = JSON.parse((await post(repo, "/api/flip", flipBody(false))).body) as FlipReply;

    const reply = await post(repo, "/api/flip", flipBody(true));
    expect(reply.status).toBe(200);
    const body = JSON.parse(reply.body) as FlipReply;
    expect(body.written).toEqual([TEST_FILE, HANDOFF]);
    expect(body.files).toEqual([]);
    expect(read(repo, TEST_FILE)).toBe(preview.files[0].text);
    expect(read(repo, HANDOFF)).toBe(preview.files[1].text);

    const again = JSON.parse((await post(repo, "/api/flip", flipBody(false))).body) as FlipReply;
    expect(again.files.map((f) => [f.path, f.exists])).toEqual([
      [TEST_FILE, true],
      [HANDOFF, true],
    ]);
  });

  it("a Room whose name is not an identifier gets 400 and writes nothing", async () => {
    const bad: Room = { ...room, id: "src/lib/leaderboard.ts#top-scores", name: "top-scores" };
    const repo = await openRepo({ rooms: [bad] });
    const before = tree(repo.dir);
    for (const write of [false, true]) {
      const reply = await post(repo, "/api/flip", flipBody(write, bad.id));
      expect(reply.status).toBe(400);
      expect(JSON.parse(reply.body)).toHaveProperty("error");
    }
    expect(tree(repo.dir)).toEqual(before);
  });

  for (const link of [".ghost-run", "tests/ghost-run"] as const) {
    it(`a ${link} that links outside the repo gets 400 and nothing is made on either side`, async () => {
      const repo = await openRepo({ link });
      const outside = repo.outside as string;
      const before = tree(repo.dir);
      for (const write of [false, true]) {
        const reply = await post(repo, "/api/flip", flipBody(write));
        expect(reply.status).toBe(400);
        expect(JSON.parse(reply.body)).toHaveProperty("error");
      }
      expect(tree(repo.dir)).toEqual(before);
      expect(tree(outside)).toEqual([]);
    });
  }

  it("a repo with no vitest gets the install line and nothing is written with write: true", async () => {
    const repo = await openRepo({ vitest: false });
    const before = tree(repo.dir);
    const reply = await post(repo, "/api/flip", flipBody(true));
    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.body)).toEqual({ files: [], written: [], install: "npm install --save-dev vitest" });
    expect(tree(repo.dir)).toEqual(before);
  });

  it("a topScores that is not exported gets the message and only the Handoff_File is written", async () => {
    const repo = await openRepo({ exported: false });
    const reply = await post(repo, "/api/flip", flipBody(true));
    expect(reply.status).toBe(200);
    const body = JSON.parse(reply.body) as FlipReply;
    expect(body.message).toBe("This test needs topScores exported from src/lib/leaderboard.ts.");
    expect(body.written).toEqual([HANDOFF]);
    expect(read(repo, HANDOFF)).toContain("THEN the system SHALL return [10, 9, 2].");
    expect(fs.existsSync(path.join(repo.dir, TEST_FILE))).toBe(false);
    expect(fs.existsSync(path.join(repo.dir, "tests"))).toBe(false);
  });

  it("POST /api/state writes .ghost-run/state.json", async () => {
    const repo = await openRepo();
    const reply = await post(repo, "/api/state", stateBody);
    expect(reply.status).toBe(200);
    expect(JSON.parse(reply.body)).toEqual({ ok: true });
    const { roomId, ...entry } = JSON.parse(stateBody) as { roomId: string };
    expect(JSON.parse(read(repo, ".ghost-run/state.json"))).toEqual({
      repo: path.basename(repo.dir),
      rooms: { [roomId]: entry },
    });
  });

  it("POST /api/state keeps the entry of another function already in the file", async () => {
    const repo = await openRepo();
    const other = {
      attempts: [{ index: 0, answer: encode(3), real: encode(4), ghosts: [null] }],
      ghosts: ["plus-adds"],
      beaten: ["plus-adds"],
    };
    fs.mkdirSync(path.join(repo.dir, ".ghost-run"));
    const prior = { repo: path.basename(repo.dir), rooms: { "src/math.ts#add": other } };
    fs.writeFileSync(path.join(repo.dir, ".ghost-run", "state.json"), JSON.stringify(prior, null, 2) + "\n");

    const reply = await post(repo, "/api/state", stateBody);
    expect(reply.status).toBe(200);
    const { roomId, ...entry } = JSON.parse(stateBody) as { roomId: string };
    const state = JSON.parse(read(repo, ".ghost-run/state.json")) as { repo: string; rooms: Record<string, unknown> };
    expect(state.repo).toBe(path.basename(repo.dir));
    expect(state.rooms["src/math.ts#add"]).toEqual(other);
    expect(state.rooms[roomId]).toEqual(entry);
    expect(Object.keys(state.rooms).sort()).toEqual(["src/math.ts#add", roomId].sort());
  });
});
