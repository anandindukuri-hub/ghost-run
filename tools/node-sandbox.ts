// Loads QuickJS in Node for tests and tools. Repo code runs only inside this QuickJS.
// No Node built in imports: engine tests import this file under tsconfig.app.json too.
import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";
import type { QuickJSWASMModule } from "quickjs-emscripten-core";
import { readAnswer } from "../src/engine/answer.ts";
import type { ReadResult } from "../src/engine/answer.ts";
import { runInSandbox } from "../src/engine/sandbox.ts";
import type { RunOptions, RunResult } from "../src/engine/sandbox.ts";

let loading: Promise<QuickJSWASMModule> | undefined;

// Every call gets the first call's promise, so QuickJS loads once.
// import() type checks under both tsconfigs. A static default import fails under nodenext.
export function loadQuickJS(): Promise<QuickJSWASMModule> {
  loading ??= newQuickJSWASMModuleFromVariant(import("@jitl/quickjs-wasmfile-release-sync"));
  return loading;
}

// Forgets the cached module after a host failure outside runBundle, so the next
// loadQuickJS loads a fresh QuickJS.
export function forgetQuickJS(): void {
  loading = undefined;
}

// Runs a bundle in the cached module. runInSandbox throws only when the host failed and
// that module is unusable, so the next call loads a fresh QuickJS.
export async function runBundle(opts: RunOptions): Promise<RunResult> {
  const quickjs = await loadQuickJS();
  try {
    return runInSandbox(quickjs, opts);
  } catch (error) {
    loading = undefined;
    throw error;
  }
}

// Reads a typed answer in the cached module. A throw drops that module, as in runBundle.
export async function readTypedAnswer(answer: string): Promise<ReadResult> {
  const quickjs = await loadQuickJS();
  try {
    return readAnswer(quickjs, answer);
  } catch (error) {
    loading = undefined;
    throw error;
  }
}
