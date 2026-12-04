// The rows of the My ghost's answer table: each Matched_Input with its decoded values.
import type { ReadResult } from "../engine/answer.ts";
import { decode } from "../engine/encode.ts";
import type { Attempt } from "../engine/fit.ts";
import { splitInputs } from "../engine/flip.ts";
import type { Ghost, Room } from "../engine/types.ts";

export type MatchedRow = { index: number; args: unknown[]; answer: unknown; real: unknown };

export type ReadFn = (text: string) => Promise<ReadResult | null>;

// The student's decoded answer per input, from the last Attempt for each index.
export function lastAnswers(attempts: Attempt[]): Map<number, unknown> {
  const answers = new Map<number, unknown>();
  for (const attempt of attempts) answers.set(attempt.index, decode(attempt.answer));
  return answers;
}

// The Matched_Inputs in input order, each with its arguments read inside QuickJS.
// null when any value cannot be read, so the screen shows no broken rows.
export async function readMatchedRows(
  room: Room,
  ghost: Ghost,
  attempts: Attempt[],
  read: ReadFn,
): Promise<MatchedRow[] | null> {
  try {
    const answers = lastAnswers(attempts);
    const { matched } = splitInputs(room, ghost, answers);
    const rows: MatchedRow[] = [];
    for (const index of matched) {
      const result = await read(room.inputs[index]);
      if (result === null || !result.ok) return null;
      const args = decode(result.value);
      const real = room.outputs?.[index];
      if (!Array.isArray(args) || typeof real !== "string") return null;
      rows.push({ index, args, answer: answers.get(index), real: decode(real) });
    }
    return rows;
  } catch {
    return null;
  }
}
