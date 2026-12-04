// The page state of the flip and the pure choices the My ghost's answer screen makes.
import type { Attempt } from "../engine/fit.ts";
import { handoffPath, testPath } from "../engine/flip.ts";
import type { FlipReply, FlipRequest, FlipTexts } from "../engine/flip.ts";

export type FlipView =
  | { kind: "idle" }
  | { kind: "asking" } // waiting for the preview
  | { kind: "preview"; reply: FlipReply } // the Write_Preview
  | { kind: "writing"; reply: FlipReply }
  | { kind: "written"; written: string[]; message?: string }
  | { kind: "failed"; written: string[] } // Could not write the files.
  | { kind: "website"; texts: FlipTexts }; // Show the failing test

export const NO_VITEST = "This repo has no vitest yet. Install it, then try again:";
export const ALREADY_THERE = "A file is already there. Writing replaces it.";
export const COULD_NOT_WRITE = "Could not write the files.";
export const WEBSITE_CANNOT_SAVE = "The website can't save these files. Run Ghost Run on your own repo to save them.";

// The Flip_Request: the rule and, per input, the last Attempt's index and answer only.
export function flipRequest(roomId: string, rule: string, attempts: Attempt[], write: boolean): FlipRequest {
  const last = new Map<number, string>();
  for (const attempt of attempts) last.set(attempt.index, attempt.answer);
  const answers = [...last].map(([index, answer]) => ({ index, answer }));
  return { roomId, rule, answers, write };
}

// Write the files shows only when the preview lists a file (design Decision 5).
export function canWrite(reply: FlipReply): boolean {
  return reply.files.length > 0;
}

export function wroteHandoff(written: string[], name: string): boolean {
  return written.includes(handoffPath(name));
}

// A write that holds the Handoff_File files the bug. Returns whether the test came with it,
// or null when nothing was filed.
export function filedTest(written: string[], name: string): boolean | null {
  return wroteHandoff(written, name) ? written.includes(testPath(name)) : null;
}

export function nextStepLine(name: string): string {
  return "In Kiro chat, pick Bug Fix, attach " + handoffPath(name) + " with # and ask for the bugfix spec.";
}
