import { QuickJSWASMModule } from "quickjs-emscripten-core";
import { assert, describe, expect, it } from "vitest";
import { decode } from "../src/engine/encode.ts";
import { loadQuickJS, runBundle } from "../tools/node-sandbox.ts";

describe("node-sandbox", () => {
  it("loads QuickJS once and gives two calls the same module", async () => {
    // The second call starts before the first one has loaded.
    const first = loadQuickJS();
    const second = loadQuickJS();
    expect(await first).toBeInstanceOf(QuickJSWASMModule);
    expect(await second).toBe(await first);
  });

  it("runs a small bundle to an ok result", async () => {
    const result = await runBundle({
      bundle: "globalThis.__room = function (a, b) { return a + b; };",
      args: "[1, 2]",
    });
    expect(result).toEqual({ ok: true, value: expect.any(String), ms: expect.any(Number) });
    assert(result.ok);
    expect(decode(result.value)).toBe(3);
  });
});
