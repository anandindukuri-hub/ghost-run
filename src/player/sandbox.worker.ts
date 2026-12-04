// The sandbox Worker. Repo code runs only inside QuickJS here, with no host function.
import variant from "@jitl/quickjs-singlefile-browser-release-sync";
import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";
import type { QuickJSWASMModule } from "quickjs-emscripten-core";
import { readAnswer } from "../engine/answer.ts";
import type { ReadResult } from "../engine/answer.ts";
import { runInSandbox } from "../engine/sandbox.ts";
import type { RunResult } from "../engine/sandbox.ts";
import type { FromWorker, ToWorker } from "./messages.ts";

// The two members of the Worker's scope used here. The DOM lib types self as a Window,
// whose postMessage and onmessage fit these, so no cast is needed.
type Scope = {
  postMessage(message: FromWorker): void;
  onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
};
const scope: Scope = self;

let quickjs = newQuickJSWASMModuleFromVariant(variant);
quickjs.then(() => scope.postMessage({ type: "ready" }));

// Requests are answered one at a time in arrival order. A request that arrives while
// QuickJS loads or reloads waits for the module.
let queue = Promise.resolve();
scope.onmessage = (event) => {
  const request = event.data;
  queue = queue.then(() => answer(request));
};

async function answer(request: ToWorker): Promise<void> {
  let result: RunResult | ReadResult;
  try {
    result = handle(await quickjs, request);
  } catch (error) {
    // The host failed, which breaks that module, or QuickJS did not load. Either way
    // later requests wait for a fresh module.
    quickjs = newQuickJSWASMModuleFromVariant(variant);
    result = failure(request, error);
  }
  scope.postMessage({ type: "result", id: request.id, result });
}

function handle(module: QuickJSWASMModule, request: ToWorker): RunResult | ReadResult {
  if (request.type === "read") return readAnswer(module, request.answer);
  return runInSandbox(module, { bundle: request.bundle, args: request.args });
}

// An Error reads "name: message", as a sandbox failure does.
function failure(request: ToWorker, error: unknown): RunResult | ReadResult {
  const message = String(error);
  return request.type === "read" ? { ok: false, message } : { ok: false, kind: "error", message };
}
