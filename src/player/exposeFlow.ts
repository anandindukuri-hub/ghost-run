// The steps of one check on the Planted_Bug_Screen: read the arguments, run the copy and
// the code twice each, then ask the Expose_Check.
import { decode } from "../engine/encode.ts";
import { exposeCheck } from "../engine/expose.ts";
import type { ExposeResult, Side } from "../engine/expose.ts";
import type { Outcome, Runner, Twice } from "./runner.ts";

export type ExposeOutcome =
  | { kind: "checked"; result: ExposeResult }
  | Extract<Outcome, { kind: "timeout" | "twoAnswers" | "unreadable" | "answerTimeout" }>;

// The answer reader's own words for an answer it could not read, as in the runner's check.
const CANNOT_READ = "Could not read your answer. ";

// Decision 7. The line break before ] ends a line comment in the text.
export function argsLiteral(text: string): string {
  return text.trim() === "" ? "[]" : "[" + text + "\n]";
}

// Decision 8: the copy runs twice, then the code runs twice. A timeout or two answers on
// either side grades nothing.
export async function runExpose(
  runner: Runner,
  copyBundle: string,
  codeBundle: string,
  text: string,
): Promise<ExposeOutcome> {
  const literal = argsLiteral(text);
  const read = await runner.read(literal);
  if (read === null) return { kind: "answerTimeout" };
  if (!read.ok) return { kind: "unreadable", message: read.message };
  // Tagged text that does not decode came from text that broke out of the reader's wrapper.
  try {
    decode(read.value);
  } catch (error) {
    return { kind: "unreadable", message: CANNOT_READ + String(error) };
  }
  const copy = await runner.runTwice(copyBundle, literal);
  if (copy.kind === "timeout" || copy.kind === "twoAnswers") return { kind: copy.kind };
  const code = await runner.runTwice(codeBundle, literal);
  if (code.kind === "timeout" || code.kind === "twoAnswers") return { kind: code.kind };
  return { kind: "checked", result: exposeCheck(side(copy), side(code)) };
}

function side(twice: Extract<Twice, { kind: "value" | "threw" }>): Side {
  return twice.kind === "value" ? { ok: true, value: twice.value } : { ok: false };
}
