// Reads the student's typed answer as one value, inside QuickJS only.
import type { QuickJSWASMModule } from "quickjs-emscripten-core";
import { ENC_SNIPPET } from "./encode.ts";
import { evalInSandbox, PRELUDE } from "./sandbox.ts";
import type { Failure } from "./sandbox.ts";

export type ReadResult =
  | { ok: true; value: string } // tagged JSON text for exactly one value
  | { ok: false; message: string };

const BUDGET_MS = 200;
const ONE_VALUE = "Type one value. Use [ ] for a list.";
const TOO_LONG = "Stopped after 0.2 seconds. Your answer runs too long or forever.";
const TOO_BIG = "Your answer needs too much memory. Type a smaller value.";

// A fresh runtime with no bundle. The prelude freezes the clock as in a run, so new Date()
// in an answer is the time the code sees. A host failure throws, as in evalInSandbox.
export function readAnswer(quickjs: QuickJSWASMModule, answer: string): ReadResult {
  const scripts = [PRELUDE, ENC_SNIPPET, wrap(answer)];
  const result = evalInSandbox(quickjs, scripts, { timeoutMs: BUDGET_MS });
  if (!result.ok) return { ok: false, message: failureText(result) };
  if (!result.value.startsWith("1:")) return { ok: false, message: ONE_VALUE };
  return { ok: true, value: result.value.slice(2) };
}

// The wrapper in design.md. The line break before ] ends a line comment in the answer.
// A lone hole, the answer ",", is not a value. The list is named __answer so an unquoted
// a in the answer reads "'a' is not defined" like any other unquoted word.
function wrap(answer: string): string {
  return `(function () {
  const __answer = [ ${answer}
  ];
  return __answer.length === 1 && 0 in __answer
    ? "1:" + __enc(__answer[0])
    : "n:" + __answer.length;
})()`;
}

// A syntax error or a throw keeps the error's name and text.
function failureText(failure: Failure): string {
  if (failure.kind === "timeout") return TOO_LONG;
  if (failure.kind === "memory") return TOO_BIG;
  return "Could not read your answer. " + failure.message;
}
