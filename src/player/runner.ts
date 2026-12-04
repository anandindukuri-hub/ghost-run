// The run client in design.md. It owns the sandbox Worker, gives every request a 3 second
// watchdog and runs the code twice before it grades an answer.
import type { ReadResult } from "../engine/answer.ts";
import { decode } from "../engine/encode.ts";
import { grade } from "../engine/grade.ts";
import type { Failure, RunResult } from "../engine/sandbox.ts";
import type { FromWorker, ToWorker } from "./messages.ts";

// The part of a Worker the runner uses, so a test can pass a stub.
export type SandboxWorker = {
  postMessage(message: ToWorker): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<FromWorker>) => void) | null;
};

// How a check ends. The screen words each kind. A message comes from the sandbox or the
// answer reader.
export type Outcome =
  | { kind: "graded"; equal: boolean; where?: string; result: unknown; answer: unknown }
  | { kind: "timeout" } // a run passed the deadline or the watchdog stopped it
  | { kind: "twoAnswers" } // the two runs disagree
  | { kind: "failed"; message: string } // both runs failed the same way
  | { kind: "unreadable"; message: string } // the answer is not one value
  | { kind: "answerTimeout" }; // the watchdog stopped the Worker while it read the answer

// How two runs of one bundle end.
export type Twice =
  | { kind: "value"; value: unknown }
  | { kind: "threw"; message: string } // both runs failed with "error" or "memory" the same way
  | { kind: "timeout" } // a run passed its deadline or the watchdog stopped it
  | { kind: "twoAnswers" }; // the two runs disagree

export type Runner = {
  isReady(): boolean;
  // Calls the listener when isReady changes. Returns a function that unsubscribes.
  subscribe(listener: () => void): () => void;
  check(bundle: string, args: string, answer: string): Promise<Outcome>;
  // Runs a bundle twice behind the 3 second watchdog, as check does.
  runTwice(bundle: string, args: string): Promise<Twice>;
  // Reads one value's text inside QuickJS. null when the watchdog stopped the Worker.
  read(text: string): Promise<ReadResult | null>;
  // Stops the Worker for good and clears every timer. A pending check ends at once.
  terminate(): void;
};

const WATCHDOG_MS = 3000;
// The answer reader's own words for an answer it could not read.
const CANNOT_READ = "Could not read your answer. ";

type Value = { ok: true; value: unknown } | Failure;
type Reply = RunResult | ReadResult | null; // null when the Worker was stopped first
type Pending = { resolve: (reply: Reply) => void; timer: ReturnType<typeof setTimeout> };

// Vite finds the Worker by this exact expression.
function makeSandboxWorker(): SandboxWorker {
  return new Worker(new URL("./sandbox.worker.ts", import.meta.url), { type: "module" });
}

export function createRunner(makeWorker: () => SandboxWorker = makeSandboxWorker): Runner {
  const pending = new Map<number, Pending>();
  const listeners = new Set<() => void>();
  let nextId = 1;
  let ready = false;
  let stopped = false;
  let worker = start();

  // A new Worker is not ready until it posts ready.
  function start(): SandboxWorker {
    const next = makeWorker();
    next.onmessage = (event) => receive(event.data);
    return next;
  }

  function receive(message: FromWorker): void {
    if (message.type === "ready") {
      setReady(true);
      return;
    }
    const entry = pending.get(message.id);
    if (entry === undefined) return;
    pending.delete(message.id);
    clearTimeout(entry.timer);
    entry.resolve(message.result);
  }

  function setReady(value: boolean): void {
    if (ready === value) return;
    ready = value;
    for (const listener of listeners) listener();
  }

  // Every request still pending on the Worker ends with null.
  function stopWorker(): void {
    worker.onmessage = null;
    worker.terminate();
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.resolve(null);
    }
    pending.clear();
  }

  function send(request: ToWorker): Promise<Reply> {
    if (stopped) return Promise.resolve(null);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        stopWorker();
        worker = start();
        setReady(false);
      }, WATCHDOG_MS);
      pending.set(request.id, { resolve, timer });
      worker.postMessage(request);
    });
  }

  // "timeout" when the deadline or the watchdog stopped the run.
  async function runOnce(bundle: string, args: string): Promise<Value | "timeout"> {
    // The Worker answers a run with a RunResult.
    const result = (await send({ type: "run", id: nextId++, bundle, args })) as RunResult | null;
    if (result === null || (!result.ok && result.kind === "timeout")) return "timeout";
    return result.ok ? decodeText(result.value) : result;
  }

  // The flowchart in design.md. A timeout in either run grades nothing.
  async function check(bundle: string, args: string, answer: string): Promise<Outcome> {
    const first = await runOnce(bundle, args);
    if (first === "timeout") return { kind: "timeout" };
    const second = await runOnce(bundle, args);
    if (second === "timeout") return { kind: "timeout" };
    if (!agree(first, second)) return { kind: "twoAnswers" };
    if (!first.ok) return { kind: "failed", message: first.message };
    // The Worker answers a read with a ReadResult.
    const read = (await send({ type: "read", id: nextId++, answer })) as ReadResult | null;
    if (read === null) return { kind: "answerTimeout" };
    if (!read.ok) return { kind: "unreadable", message: read.message };
    const typed = decodeText(read.value);
    if (!typed.ok) return { kind: "unreadable", message: CANNOT_READ + typed.message };
    const { equal, where } = grade(first.value, typed.value);
    return { kind: "graded", equal, where, result: first.value, answer: typed.value };
  }

  // A timeout in either run gives nothing else.
  async function runTwice(bundle: string, args: string): Promise<Twice> {
    const first = await runOnce(bundle, args);
    if (first === "timeout") return { kind: "timeout" };
    const second = await runOnce(bundle, args);
    if (second === "timeout") return { kind: "timeout" };
    if (!agree(first, second)) return { kind: "twoAnswers" };
    return first.ok ? { kind: "value", value: first.value } : { kind: "threw", message: first.message };
  }

  return {
    isReady: () => ready,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    check,
    runTwice,
    // The Worker answers a read with a ReadResult.
    read: (text) => send({ type: "read", id: nextId++, answer: text }) as Promise<ReadResult | null>,
    terminate() {
      stopped = true;
      stopWorker();
      setReady(false);
    },
  };
}

// Two runs agree when both values grade equal or both failed with the same kind and message.
function agree(a: Value, b: Value): boolean {
  if (a.ok && b.ok) return grade(a.value, b.value).equal;
  if (!a.ok && !b.ok) return a.kind === b.kind && a.message === b.message;
  return false;
}

// decode rejects text that a bundle replacing __enc or an answer breaking out of the
// reader's wrapper can give. Its error reads "name: message" like a sandbox failure.
function decodeText(text: string): Value {
  try {
    return { ok: true, value: decode(text) };
  } catch (error) {
    return { ok: false, kind: "error", message: String(error) };
  }
}
