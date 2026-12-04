// Runs repo code inside QuickJS only. Each run gets a fresh runtime with limits and a
// deadline. The sandbox installs no host function, so the code has no network or timers.
import type {
  QuickJSContext,
  QuickJSHandle,
  QuickJSRuntime,
  QuickJSWASMModule,
} from "quickjs-emscripten-core";
import { shouldInterruptAfterDeadline } from "quickjs-emscripten-core";
import { ENC_SNIPPET } from "./encode.ts";

export type RunOptions = {
  bundle: string;
  args: string; // argument list literal text, for example ["wait..."]
  timeoutMs?: number; // default 2000
  memoryBytes?: number; // default 64 MB
  stackBytes?: number; // default 96 KB
};
export type Failure = { ok: false; kind: "timeout" | "memory" | "error"; message: string };
export type RunResult =
  | { ok: true; value: string; ms: number } // value is tagged JSON text
  | Failure;
export type Limits = Pick<RunOptions, "timeoutMs" | "memoryBytes" | "stackBytes">;
export type EvalResult = { ok: true; value: string } | Failure;

const TIMEOUT_MS = 2000;
const MEMORY_BYTES = 64 * 1024 * 1024;
// QuickJS must stop deep recursion before the host's own stack runs out, which is about
// 500 KB in a Chrome Worker. 96 KB allows about 510 levels of recursion.
const STACK_BYTES = 96 * 1024;
// Room to read the thrown value after the code used up its memory.
const READ_ROOM = 1024 * 1024;
const OUT_OF_MEMORY = "InternalError: out of memory";
const NOT_TEXT = "TypeError: the result is not text";
const BROKEN = "This QuickJS module failed outside the sandbox. Load a new one.";

// Freezes the clock at 2026-01-01T00:00:00Z and seeds Math.random, so every run repeats.
// Date with arguments works as usual and shares Date.prototype, so instanceof Date holds.
// The answer reader runs it too.
export const PRELUDE = `(function () {
  var RealDate = globalThis.Date;
  var FIXED = 1767225600000;
  function Date() {
    if (!new.target) return new RealDate(FIXED).toString();
    var args = arguments.length === 0 ? [FIXED] : Array.prototype.slice.call(arguments);
    return Reflect.construct(RealDate, args, new.target);
  }
  Date.prototype = RealDate.prototype;
  Date.prototype.constructor = Date;
  Date.now = function now() { return FIXED; };
  Date.parse = RealDate.parse;
  Date.UTC = RealDate.UTC;
  globalThis.Date = Date;
  var seed = 2026;
  Math.random = function random() {
    seed = (seed + 0x6d2b79f5) | 0;
    var t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
})();`;

// A module whose host failed, for example when the host's own stack ran out. QuickJS may
// be left broken there, so it is never used again.
const broken = new WeakSet<QuickJSWASMModule>();

export function runInSandbox(quickjs: QuickJSWASMModule, opts: RunOptions): RunResult {
  const started = Date.now();
  // The line break ends any line comment in args.
  const call = "__enc(__room.apply(null, " + opts.args + "\n))";
  const result = evalInSandbox(quickjs, [PRELUDE, ENC_SNIPPET, opts.bundle, call], opts);
  return result.ok ? { ok: true, value: result.value, ms: Date.now() - started } : result;
}

// Evaluates the scripts in order in a fresh runtime. Success holds the last script's text.
// A host failure throws and marks the module, so the caller must load QuickJS again.
export function evalInSandbox(
  quickjs: QuickJSWASMModule,
  scripts: string[],
  limits: Limits = {},
): EvalResult {
  if (broken.has(quickjs)) throw new Error(BROKEN);
  const runtime = quickjs.newRuntime();
  const context = runtime.newContext();
  try {
    return evalScripts(runtime, context, scripts, limits);
  } catch (error) {
    broken.add(quickjs);
    throw error;
  } finally {
    // After a host failure, freeing the runtime aborts on the objects it left behind.
    if (!broken.has(quickjs)) {
      context.dispose();
      runtime.dispose();
    }
  }
}

function evalScripts(
  runtime: QuickJSRuntime,
  context: QuickJSContext,
  scripts: string[],
  limits: Limits,
): EvalResult {
  const memoryBytes = limits.memoryBytes ?? MEMORY_BYTES;
  runtime.setMemoryLimit(memoryBytes);
  runtime.setMaxStackSize(limits.stackBytes ?? STACK_BYTES);
  const deadline = Date.now() + (limits.timeoutMs ?? TIMEOUT_MS);
  const pastDeadline = shouldInterruptAfterDeadline(deadline);
  let stopped = false;
  runtime.setInterruptHandler((rt) => {
    if (pastDeadline(rt) === true) stopped = true;
    return stopped;
  });
  let text: string | undefined;
  for (const script of scripts) {
    const result = context.evalCode(script, "sandbox.js", { type: "global" });
    if (result.error) {
      runtime.setMemoryLimit(memoryBytes + READ_ROOM);
      const message = thrownText(context, result.error);
      // dump frees a thrown promise itself.
      if (result.error.alive) result.error.dispose();
      const kind = stopped ? "timeout" : message === OUT_OF_MEMORY ? "memory" : "error";
      return { ok: false, kind, message };
    }
    text = context.typeof(result.value) === "string" ? context.getString(result.value) : undefined;
    result.value.dispose();
  }
  if (text === undefined) return { ok: false, kind: "error", message: NOT_TEXT };
  return { ok: true, value: text };
}

// An error reads "name: message". Any other thrown value reads "Thrown value: x".
function thrownText(context: QuickJSContext, error: QuickJSHandle): string {
  const value: unknown = context.dump(error);
  // QuickJS throws null when it has no memory left to build its own error, so null reads
  // as out of memory. Code that throws null on purpose reads the same way.
  if (value === null) return OUT_OF_MEMORY;
  if (typeof value === "object" && typeof (value as { message?: unknown }).message === "string") {
    const { name, message } = value as { name?: unknown; message: string };
    const label = typeof name === "string" && name !== "" ? name : "Error";
    return message === "" ? label : label + ": " + message;
  }
  if (typeof value === "bigint") return "Thrown value: " + value + "n";
  const shown =
    typeof value === "string" || typeof value === "object" ? JSON.stringify(value) : String(value);
  return "Thrown value: " + shown;
}
