// Local_Mode: the page served by the Local_Server on port 4317, and its three posts.
import type { BriefFacts } from "../engine/brief.ts";
import type { FlipFile, FlipReply, FlipRequest, StateBody } from "../engine/flip.ts";

export const LOCAL_PORT = "4317";

// The part of fetch the posts use, so a test can pass a stub.
export type PostInit = { method: "POST"; headers: Record<string, string>; body: string };
export type PostFn = (url: string, init: PostInit) => Promise<{ status: number; text(): Promise<string> }>;

export type FlipResult = { ok: true; status: number; reply: FlipReply } | { ok: false; written: string[] };

// Local_Mode or Website_Mode, checked once from the page's port.
export type Mode = "local" | "website";

export function isLocalMode(port: string): boolean {
  return port === LOCAL_PORT;
}

export function modeOf(port: string): Mode {
  return isLocalMode(port) ? "local" : "website";
}

// Relative URLs, so each post goes to the page's own origin.
function post(url: string, body: unknown, fetchFn: PostFn) {
  return fetchFn(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Ghost-Run": "1" },
    body: JSON.stringify(body),
  });
}

// One try. Any failure resolves false and is never retried.
export async function postState(body: StateBody, fetchFn: PostFn): Promise<boolean> {
  try {
    const response = await post("/api/state", body, fetchFn);
    return response.status === 200;
  } catch {
    return false;
  }
}

// One try. Sends only room ids, input positions and booleans. Any failure resolves false
// and is never retried.
export async function postDefense(facts: BriefFacts, fetchFn: PostFn): Promise<boolean> {
  const body: BriefFacts = {
    predictions: facts.predictions.map((p) => ({ roomId: p.roomId, index: p.index, right: p.right })),
    planted: facts.planted === null ? null : { roomId: facts.planted.roomId, found: facts.planted.found },
    filed: facts.filed.map((f) => ({ roomId: f.roomId, test: f.test })),
  };
  try {
    const response = await post("/api/defense", body, fetchFn);
    return response.status === 200;
  } catch {
    return false;
  }
}

// One try. A status other than 200, a bad reply or a network failure resolves ok false.
export async function postFlip(body: FlipRequest, fetchFn: PostFn): Promise<FlipResult> {
  try {
    const response = await post("/api/flip", body, fetchFn);
    const parsed: unknown = JSON.parse(await response.text());
    if (response.status === 200) {
      return isFlipReply(parsed) ? { ok: true, status: 200, reply: parsed } : { ok: false, written: [] };
    }
    return { ok: false, written: response.status === 500 ? writtenOf(parsed) : [] };
  } catch {
    return { ok: false, written: [] };
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isFlipFile(value: unknown): value is FlipFile {
  return (
    isObject(value) &&
    typeof value.path === "string" &&
    typeof value.text === "string" &&
    typeof value.exists === "boolean"
  );
}

function isFlipReply(value: unknown): value is FlipReply {
  return (
    isObject(value) &&
    Array.isArray(value.files) &&
    value.files.every(isFlipFile) &&
    isStringList(value.written) &&
    (value.message === undefined || typeof value.message === "string") &&
    (value.install === undefined || typeof value.install === "string")
  );
}

// Only the string entries of a 500 body's written list.
function writtenOf(value: unknown): string[] {
  if (!isObject(value) || !Array.isArray(value.written)) return [];
  return value.written.filter((item): item is string => typeof item === "string");
}
