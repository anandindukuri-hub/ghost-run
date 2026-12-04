// The messages between the page and the sandbox Worker.
import type { ReadResult } from "../engine/answer.ts";
import type { RunResult } from "../engine/sandbox.ts";

// Page to Worker.
export type RunRequest = { type: "run"; id: number; bundle: string; args: string };
export type ReadRequest = { type: "read"; id: number; answer: string };
export type ToWorker = RunRequest | ReadRequest;

// Worker to page. ready comes once, after QuickJS has loaded. A result carries its
// request's id, with a RunResult for a run and a ReadResult for a read.
export type ReadyMessage = { type: "ready" };
export type ResultMessage = { type: "result"; id: number; result: RunResult | ReadResult };
export type FromWorker = ReadyMessage | ResultMessage;
