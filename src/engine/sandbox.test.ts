import type { QuickJSWASMModule } from "quickjs-emscripten-core";
import { beforeAll, describe, expect, it } from "vitest";
import { loadQuickJS } from "../../tools/node-sandbox.ts";
import { runInSandbox } from "./sandbox.ts";

let quickjs: QuickJSWASMModule;

// Loaded before any test starts, so a timed run measures only the run.
beforeAll(async () => {
  quickjs = await loadQuickJS();
});

// vitest -t runs a test alone by its name, so each name is plain words that match only itself.
describe("runInSandbox", () => {
  it("fetch is not defined in the sandbox", () => {
    const bundle =
      'globalThis.__room = function load() { return fetch("https://example.test/scores"); };';
    expect(runInSandbox(quickjs, { bundle, args: "[]" })).toEqual({
      ok: false,
      kind: "error",
      message: expect.stringMatching(/^ReferenceError: .*\bfetch\b/),
    });
  });

  it("an endless loop stops as a timeout", () => {
    const bundle = "globalThis.__room = function spin() { while(true){} };";
    const started = Date.now();
    const result = runInSandbox(quickjs, { bundle, args: "[]" });
    const ms = Date.now() - started;
    expect(result).toEqual({ ok: false, kind: "timeout", message: expect.any(String) });
    expect(ms).toBeLessThanOrEqual(2500);
  });
});
