import { describe, expect, it } from "vitest";
import type { StateBody } from "../engine/flip.ts";
import { encode } from "../engine/encode.ts";
import { fit } from "../engine/fit.ts";
import type { Attempt } from "../engine/fit.ts";
import type { Room } from "../engine/types.ts";
import { attemptFor } from "./inputFlow.ts";
import { afterCheck, NOTHING_SAVED, sendState, stateBody } from "./stateBody.ts";
import type { Saved } from "./stateBody.ts";

// topScores from the worked check, with its sort-numeric ghost.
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
  bundle: "globalThis.__room = (s) => s;",
  inputs: ["[[10, 9, 2]]", "[[100, 25, 3]]", "[[5, 40, 300]]", "[[1, 10, 2]]"],
  outputs: [encode([9, 2, 10]), encode([3, 25, 100]), encode([5, 40, 300]), encode([2, 10, 1])],
  ghosts: [
    {
      rule: "sort-numeric",
      line: 2,
      before: "  return scores.sort().reverse();",
      after: "  return scores.sort((a, b) => a - b).reverse();",
      bundle: "",
      outputs: [encode([10, 9, 2]), encode([100, 25, 3]), encode([300, 40, 5]), encode([10, 2, 1])],
    },
  ],
};

// One graded check the way the function screen handles it: record, fit, maybe beat, send.
function step(
  attempts: Attempt[],
  saved: Saved,
  index: number,
  answer: unknown,
  wonBeat: boolean,
  sent: StateBody[],
) {
  const attempt = attemptFor(room, index, answer, answer);
  const done = [...attempts, attempt];
  const equal = attempt.answer === attempt.real;
  const found = equal ? null : fit(room, done);
  const named = typeof found === "object" && found !== null ? found.rule : null;
  const next = afterCheck(saved, named, wonBeat ? "sort-numeric" : null);
  sendState("local", (body) => sent.push(body), stateBody(room, done, next));
  return { attempts: done, saved: next };
}

describe("afterCheck", () => {
  it("keeps the named ghosts in naming order, each once", () => {
    let saved = afterCheck(NOTHING_SAVED, "sort-numeric", null);
    saved = afterCheck(saved, "sort-copy", null);
    saved = afterCheck(saved, "sort-numeric", null);
    expect(saved.ghosts).toEqual(["sort-numeric", "sort-copy"]);
    expect(saved.beaten).toEqual([]);
  });

  it("adds a beaten ghost once", () => {
    let saved = afterCheck(NOTHING_SAVED, null, "sort-numeric");
    saved = afterCheck(saved, null, "sort-numeric");
    expect(saved).toEqual({ ghosts: [], beaten: ["sort-numeric"] });
  });
});

describe("stateBody", () => {
  it("holds the room id, the attempts and only the function's own rule ids", () => {
    const attempts = [attemptFor(room, 0, [10, 9, 2], [9, 2, 10])];
    const body = stateBody(room, attempts, { ghosts: ["sort-numeric", "plus-adds"], beaten: ["loop-bound"] });
    expect(body).toEqual({ roomId: room.id, attempts, ghosts: ["sort-numeric"], beaten: [] });
    expect(body.attempts[0].ghosts).toHaveLength(room.ghosts.length);
  });
});

describe("sendState", () => {
  it("posts once in local mode", () => {
    const sent: StateBody[] = [];
    const body = stateBody(room, [], NOTHING_SAVED);
    expect(sendState("local", (b) => sent.push(b), body)).toBe(true);
    expect(sent).toEqual([body]);
  });

  it("never posts in website mode", () => {
    let calls = 0;
    expect(sendState("website", () => calls++, stateBody(room, [], NOTHING_SAVED))).toBe(false);
    expect(calls).toBe(0);
  });

  it("swallows a failed or throwing post and does not retry", async () => {
    let calls = 0;
    const body = stateBody(room, [], NOTHING_SAVED);
    expect(sendState("local", () => (calls++, Promise.reject(new Error("down"))), body)).toBe(true);
    expect(
      sendState(
        "local",
        () => {
          calls++;
          throw new Error("down");
        },
        body,
      ),
    ).toBe(true);
    await Promise.resolve();
    expect(calls).toBe(2);
  });
});

describe("the state sent through one function's session", () => {
  it("sends after each attempt, after the ghost is named and after the ghost is beaten", () => {
    const sent: StateBody[] = [];
    let now = { attempts: [] as Attempt[], saved: NOTHING_SAVED };
    // Two answers like sort-numeric: the second one names it.
    now = step(now.attempts, now.saved, 0, [10, 9, 2], false, sent);
    expect(sent[0].attempts).toHaveLength(1);
    expect(sent[0].ghosts).toEqual([]);
    now = step(now.attempts, now.saved, 1, [100, 25, 3], false, sent);
    expect(sent[1].ghosts).toEqual(["sort-numeric"]);
    expect(sent[1].beaten).toEqual([]);
    // The beat: two right answers, the second shows Ghost beaten.
    now = step(now.attempts, now.saved, 2, [5, 40, 300], false, sent);
    now = step(now.attempts, now.saved, 3, [2, 10, 1], true, sent);
    expect(sent).toHaveLength(4);
    expect(sent[3]).toEqual({
      roomId: room.id,
      attempts: now.attempts,
      ghosts: ["sort-numeric"],
      beaten: ["sort-numeric"],
    });
  });
});
