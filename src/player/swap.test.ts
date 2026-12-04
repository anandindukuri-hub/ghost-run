import { describe, expect, it } from "vitest";
import { swapScreen, type SwapEnv } from "./swap.ts";

// src has no Node types, so reach the test runner's process through globalThis.
type RejectionHub = {
  on: (event: "unhandledRejection", fn: (reason: unknown) => void) => void;
  off: (event: "unhandledRejection", fn: (reason: unknown) => void) => void;
};
const hub = (globalThis as unknown as { process: RejectionHub }).process;

const macrotask = () => new Promise<void>((done) => setTimeout(done, 20));

// A rejected promise that records each catch attached to it.
function rejected(name: string, catches: string[]): Promise<void> {
  const promise = Promise.reject(new Error(`${name} skipped`));
  const original = promise.catch.bind(promise);
  promise.catch = ((fn: (reason: unknown) => void) => {
    catches.push(name);
    return original(fn);
  }) as typeof promise.catch;
  return promise;
}

describe("swapScreen", () => {
  it("runs update at once with reduced motion and never starts a view transition", () => {
    let updates = 0;
    let starts = 0;
    const env: SwapEnv = {
      reducedMotion: () => true,
      doc: {
        startViewTransition: () => {
          starts += 1;
          throw new Error("must not start");
        },
      },
    };
    swapScreen(() => {
      updates += 1;
    }, env);
    expect(updates).toBe(1);
    expect(starts).toBe(0);
  });

  it("runs update at once when the document has no startViewTransition", () => {
    let updates = 0;
    swapScreen(
      () => {
        updates += 1;
      },
      { reducedMotion: () => false, doc: {} },
    );
    expect(updates).toBe(1);
  });

  it("starts one view transition and catches its rejected promises", async () => {
    const unhandled: unknown[] = [];
    const listen = (reason: unknown) => unhandled.push(reason);
    hub.on("unhandledRejection", listen);
    try {
      let updates = 0;
      let starts = 0;
      const catches: string[] = [];
      const env: SwapEnv = {
        reducedMotion: () => false,
        doc: {
          startViewTransition: (callback: () => void) => {
            starts += 1;
            callback();
            return {
              ready: rejected("ready", catches),
              finished: rejected("finished", catches),
              updateCallbackDone: rejected("updateCallbackDone", catches),
            };
          },
        },
      };
      swapScreen(() => {
        updates += 1;
      }, env);
      expect(starts).toBe(1);
      expect(updates).toBe(1);
      expect(catches).toEqual(expect.arrayContaining(["ready", "finished"]));
      await macrotask();
      expect(unhandled).toEqual([]);
    } finally {
      hub.off("unhandledRejection", listen);
    }
  });
});
