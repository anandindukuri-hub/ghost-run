import { describe, expect, it } from "vitest";
import type { ReadResult } from "../engine/answer.ts";
import { encode } from "../engine/encode.ts";
import { argsLiteral, runExpose } from "./exposeFlow.ts";
import type { Runner, Twice } from "./runner.ts";

// A stub runner: read gives the given result and runTwice gives the result for each bundle.
function stub(read: ReadResult | null, twice: Record<string, Twice>): { runner: Runner; runs: string[] } {
  const runs: string[] = [];
  const runner: Runner = {
    isReady: () => true,
    subscribe: () => () => {},
    check: () => Promise.reject(new Error("not used")),
    runTwice: (bundle, args) => {
      runs.push(bundle + " " + args);
      return Promise.resolve(twice[bundle] ?? { kind: "timeout" });
    },
    read: () => Promise.resolve(read),
    terminate: () => {},
  };
  return { runner, runs };
}

describe("argsLiteral", () => {
  it("wraps the text and gives [] for an empty box", () => {
    expect(argsLiteral("")).toBe("[]");
    expect(argsLiteral("143, 28")).toBe("[143, 28\n]");
  });
});

describe("runExpose", () => {
  it("runs the copy then the code on the same literal and exposes a difference", async () => {
    const { runner, runs } = stub(
      { ok: true, value: encode([143, 28]) },
      { copy: { kind: "value", value: 171 }, code: { kind: "value", value: 115 } },
    );
    const outcome = await runExpose(runner, "copy", "code", "143, 28");
    expect(runs).toEqual(["copy [143, 28\n]", "code [143, 28\n]"]);
    expect(outcome).toEqual({
      kind: "checked",
      result: { exposed: true, kind: "differ", copy: 171, code: 115 },
    });
  });

  it("runs nothing for an unreadable text", async () => {
    const message = "Type one value. Use [ ] for a list.";
    const { runner, runs } = stub({ ok: false, message }, {});
    expect(await runExpose(runner, "copy", "code", "1], [2")).toEqual({ kind: "unreadable", message });
    expect(runs).toEqual([]);
  });

  it("runs nothing when the reader's value does not decode", async () => {
    const { runner, runs } = stub({ ok: true, value: "not tagged" }, {});
    const outcome = await runExpose(runner, "copy", "code", "1");
    expect(outcome.kind).toBe("unreadable");
    expect(runs).toEqual([]);
  });

  it("runs nothing when the watchdog stops the read", async () => {
    const { runner, runs } = stub(null, {});
    expect(await runExpose(runner, "copy", "code", "1")).toEqual({ kind: "answerTimeout" });
    expect(runs).toEqual([]);
  });

  it("grades nothing and never runs the code when the copy times out", async () => {
    const { runner, runs } = stub(
      { ok: true, value: encode([1]) },
      { copy: { kind: "timeout" }, code: { kind: "value", value: 1 } },
    );
    expect(await runExpose(runner, "copy", "code", "1")).toEqual({ kind: "timeout" });
    expect(runs).toEqual(["copy [1\n]"]);
  });

  it("grades nothing when the code times out", async () => {
    const { runner, runs } = stub(
      { ok: true, value: encode([1]) },
      { copy: { kind: "value", value: 2 }, code: { kind: "timeout" } },
    );
    expect(await runExpose(runner, "copy", "code", "1")).toEqual({ kind: "timeout" });
    expect(runs).toEqual(["copy [1\n]", "code [1\n]"]);
  });

  it("grades nothing and never runs the code when the copy gives two answers", async () => {
    const { runner, runs } = stub(
      { ok: true, value: encode([1]) },
      { copy: { kind: "twoAnswers" }, code: { kind: "value", value: 1 } },
    );
    expect(await runExpose(runner, "copy", "code", "1")).toEqual({ kind: "twoAnswers" });
    expect(runs).toEqual(["copy [1\n]"]);
  });

  it("grades nothing when the code gives two answers", async () => {
    const { runner } = stub(
      { ok: true, value: encode([1]) },
      { copy: { kind: "value", value: 2 }, code: { kind: "twoAnswers" } },
    );
    expect(await runExpose(runner, "copy", "code", "1")).toEqual({ kind: "twoAnswers" });
  });

  it("exposes the input when the copy throws and the code returns", async () => {
    const { runner } = stub(
      { ok: true, value: encode([]) },
      { copy: { kind: "threw", message: "TypeError" }, code: { kind: "value", value: 0 } },
    );
    expect(await runExpose(runner, "copy", "code", "")).toEqual({
      kind: "checked",
      result: { exposed: true, kind: "copyThrew", code: 0 },
    });
  });
});
