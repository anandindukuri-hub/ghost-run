import { afterEach, describe, expect, it, vi } from "vitest";
import { encode } from "../engine/encode.ts";
import type { RunResult } from "../engine/sandbox.ts";
import type { FromWorker, ToWorker } from "./messages.ts";
import { createRunner } from "./runner.ts";
import type { SandboxWorker } from "./runner.ts";

// A stub Worker that answers each run with the next scripted result.
// "silent" sends no answer, so the watchdog stops the Worker.
type Script = (RunResult | "silent")[];

function stubWorker(script: Script): { make: () => SandboxWorker; runs: ToWorker[] } {
  const runs: ToWorker[] = [];
  const make = (): SandboxWorker => {
    const worker: SandboxWorker = {
      onmessage: null,
      terminate: () => {},
      postMessage(message) {
        runs.push(message);
        const next = script.shift();
        if (next === undefined || next === "silent") return;
        const reply: FromWorker = { type: "result", id: message.id, result: next };
        queueMicrotask(() => worker.onmessage?.({ data: reply } as MessageEvent<FromWorker>));
      },
    };
    return worker;
  };
  return { make, runs };
}

const ok = (value: unknown): RunResult => ({ ok: true, value: encode(value), ms: 1 });
const fail = (kind: "error" | "memory" | "timeout", message: string): RunResult => ({
  ok: false,
  kind,
  message,
});

describe("runTwice", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("gives the value when both runs return the same result", async () => {
    const { make, runs } = stubWorker([ok([9, 2, 10]), ok([9, 2, 10])]);
    const runner = createRunner(make);
    expect(await runner.runTwice("bundle", "[[10, 9, 2]]")).toEqual({ kind: "value", value: [9, 2, 10] });
    expect(runs).toHaveLength(2);
    expect(runs.every((run) => run.type === "run" && run.bundle === "bundle" && run.args === "[[10, 9, 2]]")).toBe(
      true,
    );
    runner.terminate();
  });

  it("keeps values JSON would lose", async () => {
    const { make } = stubWorker([ok(Number.NaN), ok(Number.NaN)]);
    const runner = createRunner(make);
    expect(await runner.runTwice("bundle", "[]")).toEqual({ kind: "value", value: Number.NaN });
    runner.terminate();
  });

  it("gives threw when both runs fail with error the same way", async () => {
    const { make } = stubWorker([fail("error", "TypeError: x is null"), fail("error", "TypeError: x is null")]);
    const runner = createRunner(make);
    expect(await runner.runTwice("bundle", "[]")).toEqual({ kind: "threw", message: "TypeError: x is null" });
    runner.terminate();
  });

  it("gives threw when both runs run out of memory the same way", async () => {
    const { make } = stubWorker([fail("memory", "out of memory"), fail("memory", "out of memory")]);
    const runner = createRunner(make);
    expect(await runner.runTwice("bundle", "[]")).toEqual({ kind: "threw", message: "out of memory" });
    runner.terminate();
  });

  it("gives timeout when the first run passes its deadline and runs nothing more", async () => {
    const { make, runs } = stubWorker([fail("timeout", "stopped"), ok(1)]);
    const runner = createRunner(make);
    expect(await runner.runTwice("bundle", "[]")).toEqual({ kind: "timeout" });
    expect(runs).toHaveLength(1);
    runner.terminate();
  });

  it("gives timeout when the second run passes its deadline", async () => {
    const { make } = stubWorker([ok(1), fail("timeout", "stopped")]);
    const runner = createRunner(make);
    expect(await runner.runTwice("bundle", "[]")).toEqual({ kind: "timeout" });
    runner.terminate();
  });

  it("gives timeout when the watchdog stops the Worker", async () => {
    vi.useFakeTimers();
    const { make } = stubWorker(["silent"]);
    const runner = createRunner(make);
    const result = runner.runTwice("bundle", "[]");
    await vi.advanceTimersByTimeAsync(3000);
    expect(await result).toEqual({ kind: "timeout" });
    runner.terminate();
  });

  it("gives twoAnswers when the two runs return different values", async () => {
    const { make } = stubWorker([ok(1), ok(2)]);
    const runner = createRunner(make);
    expect(await runner.runTwice("bundle", "[]")).toEqual({ kind: "twoAnswers" });
    runner.terminate();
  });

  it("gives twoAnswers when one run returns and the other throws", async () => {
    const { make } = stubWorker([ok(1), fail("error", "Error: no")]);
    const runner = createRunner(make);
    expect(await runner.runTwice("bundle", "[]")).toEqual({ kind: "twoAnswers" });
    runner.terminate();
  });

  it("gives twoAnswers when the two runs fail differently", async () => {
    const { make } = stubWorker([fail("error", "Error: a"), fail("memory", "Error: a")]);
    const runner = createRunner(make);
    expect(await runner.runTwice("bundle", "[]")).toEqual({ kind: "twoAnswers" });
    runner.terminate();
  });
});
