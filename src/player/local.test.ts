import { describe, expect, it } from "vitest";
import type { FlipRequest, StateBody } from "../engine/flip.ts";
import type { BriefFacts } from "../engine/brief.ts";
import { isLocalMode, LOCAL_PORT, modeOf, postDefense, postFlip, postState } from "./local.ts";
import type { PostFn, PostInit } from "./local.ts";

// The real fetch fits the stub type, so the page can pass it directly.
const realFetch: PostFn = fetch;

type Call = { url: string; init: PostInit };

// A post that records every call and answers with the given status and body, or throws.
function stubPost(status: number, body: unknown, fail = false): { fetchFn: PostFn; calls: Call[] } {
  const calls: Call[] = [];
  const fetchFn: PostFn = async (url, init) => {
    calls.push({ url, init });
    if (fail) throw new Error("network down");
    return { status, text: async () => (typeof body === "string" ? body : JSON.stringify(body)) };
  };
  return { fetchFn, calls };
}

const STATE: StateBody = { roomId: "src/lib/leaderboard.ts#topScores", attempts: [], ghosts: [], beaten: [] };
const FLIP: FlipRequest = {
  roomId: "src/lib/leaderboard.ts#topScores",
  rule: "sort-numeric",
  answers: [{ index: 0, answer: "[10,9,2]" }],
  write: false,
};
const HEADERS = { "Content-Type": "application/json", "X-Ghost-Run": "1" };

describe("isLocalMode", () => {
  it("is true only for port 4317", () => {
    expect(typeof realFetch).toBe("function");
    expect(LOCAL_PORT).toBe("4317");
    expect(isLocalMode("4317")).toBe(true);
    for (const port of ["", "5173", "4173"]) expect(isLocalMode(port)).toBe(false);
  });

  it("gives the mode by port", () => {
    expect(modeOf("4317")).toBe("local");
    for (const port of ["", "5173", "4173"]) expect(modeOf(port)).toBe("website");
  });
});

describe("postState", () => {
  it("posts the body to /api/state with the two headers", async () => {
    const { fetchFn, calls } = stubPost(200, { ok: true });
    expect(await postState(STATE, fetchFn)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/state");
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.headers).toEqual(HEADERS);
    expect(JSON.parse(calls[0].init.body)).toEqual(STATE);
  });

  it("resolves false without a retry on a failed status or a network failure", async () => {
    for (const stub of [stubPost(400, { error: "Bad request." }), stubPost(200, "", true)]) {
      expect(await postState(STATE, stub.fetchFn)).toBe(false);
      expect(stub.calls).toHaveLength(1);
    }
  });
});

describe("postFlip", () => {
  it("posts the body to /api/flip with the two headers and returns the reply", async () => {
    const reply = { files: [{ path: "tests/ghost-run/topScores.test.ts", text: "x\n", exists: false }], written: [] };
    const { fetchFn, calls } = stubPost(200, reply);
    expect(await postFlip(FLIP, fetchFn)).toEqual({ ok: true, status: 200, reply });
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/flip");
    expect(calls[0].init.headers).toEqual(HEADERS);
    expect(JSON.parse(calls[0].init.body)).toEqual(FLIP);
  });

  it("takes only the string paths from a 500 body", async () => {
    const { fetchFn, calls } = stubPost(500, { error: "Write failed.", written: ["tests/ghost-run/topScores.test.ts", 7] });
    expect(await postFlip(FLIP, fetchFn)).toEqual({ ok: false, written: ["tests/ghost-run/topScores.test.ts"] });
    expect(calls).toHaveLength(1);
  });

  it("fails with no written paths on another status, a bad reply or a network failure", async () => {
    const stubs = [
      stubPost(400, { error: "Bad request.", written: ["a"] }),
      stubPost(200, { files: "nope", written: [] }),
      stubPost(200, "not json"),
      stubPost(200, "", true),
    ];
    for (const stub of stubs) {
      expect(await postFlip(FLIP, stub.fetchFn)).toEqual({ ok: false, written: [] });
      expect(stub.calls).toHaveLength(1);
    }
  });
});

describe("postDefense", () => {
  const FACTS: BriefFacts = {
    predictions: [{ roomId: "src/lib/leaderboard.ts#topScores", index: 0, right: false }],
    planted: { roomId: "src/lib/limits.ts#isFull", found: true },
    filed: [{ roomId: "src/lib/leaderboard.ts#topScores", test: true }],
  };

  it("posts only the facts to /api/defense with the two headers", async () => {
    const { fetchFn, calls } = stubPost(200, { ok: true });
    expect(await postDefense(FACTS, fetchFn)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/defense");
    expect(calls[0].init.headers).toEqual(HEADERS);
    expect(JSON.parse(calls[0].init.body)).toEqual(FACTS);
  });

  it("resolves false without a retry on a failed status or a network failure", async () => {
    for (const stub of [stubPost(400, { error: "Bad request." }), stubPost(200, "", true)]) {
      expect(await postDefense(FACTS, stub.fetchFn)).toBe(false);
      expect(stub.calls).toHaveLength(1);
    }
  });

  // Facts carrying line text, a path and extra props on every entry.
  const LINE_TEXT = ["You predicted topScores right.", "  return scores.sort();"];
  const NOISY = {
    lines: LINE_TEXT,
    path: "/tmp/x/.ghost-run/brief.json",
    code: "function isFull(seats) { return seats >= 10; }",
    predictions: [
      { roomId: "src/lib/leaderboard.ts#topScores", index: 0, right: false, answer: "[10, 9, 2]", line: LINE_TEXT[1] },
      { roomId: "src/lib/limits.ts#isFull", index: 2, right: true, file: "/tmp/x/src/lib/limits.ts" },
    ],
    planted: { roomId: "src/lib/limits.ts#isFull", found: false, text: "[10]", code: "return seats > 10;" },
    filed: [{ roomId: "src/lib/leaderboard.ts#topScores", test: false, path: "/tmp/x/tests/ghost-run/topScores.test.ts" }],
  };
  const NOISY_FACTS: BriefFacts = NOISY;

  it("posts exactly once to the relative URL /api/defense with POST and the two headers", async () => {
    const { fetchFn, calls } = stubPost(200, { ok: true });
    expect(await postDefense(NOISY_FACTS, fetchFn)).toBe(true);
    expect(calls.map((c) => c.url)).toEqual(["/api/defense"]);
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.headers).toEqual(HEADERS);
  });

  it("sends only room ids, input positions and booleans with no line text and no path", async () => {
    const { fetchFn, calls } = stubPost(200, { ok: true });
    await postDefense(NOISY_FACTS, fetchFn);
    const text = calls[0].init.body;
    const body: unknown = JSON.parse(text);
    expect(body).toEqual({
      predictions: [
        { roomId: "src/lib/leaderboard.ts#topScores", index: 0, right: false },
        { roomId: "src/lib/limits.ts#isFull", index: 2, right: true },
      ],
      planted: { roomId: "src/lib/limits.ts#isFull", found: false },
      filed: [{ roomId: "src/lib/leaderboard.ts#topScores", test: false }],
    });
    expect(Object.keys(body as object).sort()).toEqual(["filed", "planted", "predictions"]);
    expect(text).not.toContain("/tmp/");
    for (const line of LINE_TEXT) expect(text).not.toContain(line);
    expect(text).not.toContain(NOISY.code);
    for (const extra of ["lines", "path", "code", "answer", "line", "file", "text"]) {
      expect(text).not.toContain(`"${extra}"`);
    }
  });

  it("sends planted as null when the facts have no planted bug", async () => {
    const { fetchFn, calls } = stubPost(200, { ok: true });
    await postDefense({ ...NOISY_FACTS, planted: null }, fetchFn);
    expect(JSON.parse(calls[0].init.body).planted).toBeNull();
  });

  it("sends no retry after a 500, a 400 or a thrown fetch", async () => {
    const stubs = [stubPost(500, { error: "Write failed." }), stubPost(400, { error: "Bad request." }), stubPost(0, "", true)];
    for (const stub of stubs) {
      expect(await postDefense(NOISY_FACTS, stub.fetchFn)).toBe(false);
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(stub.calls.map((c) => c.url)).toEqual(["/api/defense"]);
    }
  });
});
