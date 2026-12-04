// The Local_Server: serves the built web app, the room pack and the two write routes.
// Entry point: npm run local -- <repo folder>.
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { RoomPack } from "../src/engine/types.ts";
import { UNEXPECTED, analyze } from "./analyze.ts";
import { handleDefense } from "./brief-file.ts";
import { buildWebApp, contentType, distFile, distIsOld } from "./dist.ts";
import { handleFlip } from "./flip-request.ts";
import type { FlipContext, Handled } from "./flip-request.ts";
import { isOwnHost, postAllowed, readJsonBody } from "./local-checks.ts";
import { PackError, repoNameOf } from "./pack.ts";
import { handleState } from "./state-file.ts";

export const LOCAL_PORT = 4317;

export type ServerOptions = {
  repoPath: string; // the Analyzed_Repo as given; its Real path is taken once here
  pack: RoomPack; // the pack analyze() built, served without change
  port: number; // 4317 from main, 0 from tests
  distDir: string; // the Ghost Run folder's dist/, or a temp folder in tests
};
export type LocalServer = { port: number; close(): Promise<void> };

const BASE_HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const JSON_TYPE = "application/json; charset=utf-8";

type Res = http.ServerResponse;

function send(res: Res, status: number, type: string, body: string | Buffer, extra: Record<string, string> = {}): void {
  res.writeHead(status, { ...BASE_HEADERS, ...extra, "Content-Type": type, "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}

function sendJson(res: Res, status: number, body: unknown, extra: Record<string, string> = {}): void {
  send(res, status, JSON_TYPE, JSON.stringify(body), extra);
}

const ERRORS: Record<number, string> = {
  400: "The request is not valid.",
  403: "Forbidden.",
  404: "Not found.",
  413: "The request is too large.",
  500: "Something went wrong.",
};

function sendError(res: Res, status: number, extra: Record<string, string> = {}): void {
  sendJson(res, status, { error: ERRORS[status] }, extra);
}

function sendFile(res: Res, file: string | null): void {
  if (file === null) return sendError(res, 404);
  let bytes: Buffer;
  try {
    bytes = fs.readFileSync(file);
  } catch {
    return sendError(res, 404);
  }
  send(res, 200, contentType(file), bytes);
}

// The three write routes. Each gets the same { root, repoName, pack } context.
const POST_ROUTES = new Map<string, (ctx: FlipContext, body: unknown) => Handled | Promise<Handled>>([
  ["/api/state", handleState],
  ["/api/flip", handleFlip],
  ["/api/defense", handleDefense],
]);

// The path part of an origin-form request target, or null for any other form.
function pathOf(url: string | undefined): string | null {
  if (url === undefined || !url.startsWith("/") || url.startsWith("//")) return null;
  return url.split(/[?#]/)[0];
}

export function startServer(options: ServerOptions): Promise<LocalServer> {
  const ctx: FlipContext = {
    root: fs.realpathSync(options.repoPath),
    repoName: repoNameOf(options.repoPath),
    pack: options.pack,
  };
  const packText = JSON.stringify(options.pack);
  let port = options.port;

  // POST handlers run one at a time, so two state posts never interleave.
  let queue: Promise<unknown> = Promise.resolve();
  const inTurn = (job: () => Handled | Promise<Handled>): Promise<Handled> => {
    const next = queue.then(job);
    queue = next.catch(() => undefined);
    return next;
  };

  async function handlePost(req: http.IncomingMessage, res: Res, pathname: string): Promise<void> {
    if (!postAllowed(req.headers["content-type"], headerText(req.headers["x-ghost-run"]))) {
      req.resume();
      return sendError(res, 403);
    }
    const handler = POST_ROUTES.get(pathname);
    if (handler === undefined) {
      req.resume();
      return sendError(res, 404);
    }
    const read = await readJsonBody(req);
    if (!read.ok) return sendError(res, read.status, read.status === 413 ? { Connection: "close" } : {});
    const handled = await inTurn(() => handler(ctx, read.body));
    sendJson(res, handled.status, handled.body);
  }

  function handleGet(res: Res, pathname: string): void {
    if (pathname === "/") return sendFile(res, distFile(options.distDir, "/index.html"));
    if (pathname === "/api/pack") return send(res, 200, JSON_TYPE, packText);
    if (pathname.startsWith("/api/")) return sendError(res, 404);
    sendFile(res, distFile(options.distDir, pathname));
  }

  async function route(req: http.IncomingMessage, res: Res): Promise<void> {
    if (!isOwnHost(req.headers.host, port)) {
      req.resume();
      return sendError(res, 403);
    }
    const pathname = pathOf(req.url);
    if (pathname !== null && req.method === "POST") return handlePost(req, res, pathname);
    req.resume();
    if (pathname !== null && req.method === "GET") return handleGet(res, pathname);
    sendError(res, 404);
  }

  const server = http.createServer((req, res) => {
    route(req, res).catch(() => {
      console.error("Ghost Run: a request stopped with an unexpected error.");
      if (!res.headersSent) sendError(res, 500);
      else res.destroy();
    });
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, "127.0.0.1", () => {
      server.off("error", reject);
      port = (server.address() as AddressInfo).port;
      resolve({
        port,
        close: () =>
          new Promise<void>((done) => {
            server.close(() => done());
            server.closeAllConnections();
          }),
      });
    });
  });
}

function headerText(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? undefined : value;
}

const USAGE = "Usage: npm run local -- <repo folder>";

function fail(message: string, usage = false): never {
  console.error(message);
  if (usage) console.error(USAGE);
  process.exit(1);
}

async function main(): Promise<void> {
  const repoPath = process.argv[2];
  if (!repoPath) fail("Give the repo folder to run.", true);
  const ghostRunRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const outPath = path.join(ghostRunRoot, "public", "examples", `local-${repoNameOf(repoPath)}.json`);

  let pack: RoomPack;
  try {
    const result = await analyze(repoPath, outPath);
    pack = result.pack;
    console.log(result.summary);
  } catch (error) {
    if (error instanceof PackError) fail(error.message);
    fail(UNEXPECTED);
  }

  if (distIsOld(ghostRunRoot) && !buildWebApp(ghostRunRoot)) fail("Could not build the web app.");

  try {
    await startServer({ repoPath, pack, port: LOCAL_PORT, distDir: path.join(ghostRunRoot, "dist") });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EADDRINUSE") {
      fail(`Port ${LOCAL_PORT} is in use. Stop the program using it and try again.`);
    }
    fail("Could not start the server.");
  }
  console.log(`http://localhost:${LOCAL_PORT}`);
}

const self = process.argv[1] ? fs.realpathSync(process.argv[1]) : "";
if (self === fs.realpathSync(fileURLToPath(import.meta.url))) await main();
