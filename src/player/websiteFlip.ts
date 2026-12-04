// The website flow of the flip: the Test_File and Handoff_File texts built in the browser.
// It reads each needed input inside QuickJS and sends nothing anywhere.
import { decode } from "../engine/encode.ts";
import type { Attempt } from "../engine/fit.ts";
import { buildFlip, splitInputs } from "../engine/flip.ts";
import type { FlipTexts } from "../engine/flip.ts";
import type { Ghost, Room } from "../engine/types.ts";
import { lastAnswers } from "./matchedRows.ts";
import type { ReadFn } from "./matchedRows.ts";

// The two texts or the function value message. null when there is no Matched_Input or
// when any value cannot be read, so the screen shows no broken file.
export async function websiteTexts(
  room: Room,
  ghost: Ghost,
  attempts: Attempt[],
  read: ReadFn,
): Promise<FlipTexts | null> {
  try {
    const answers = lastAnswers(attempts);
    const split = splitInputs(room, ghost, answers);
    if (split.matched.length === 0) return null;
    const args = new Map<number, unknown[]>();
    for (const index of [...split.matched, ...split.unchanged]) {
      const result = await read(room.inputs[index]);
      if (result === null || !result.ok) return null;
      const value = decode(result.value);
      if (!Array.isArray(value)) return null;
      args.set(index, value);
    }
    return buildFlip({ room, ghost, answers, args, split });
  } catch {
    return null;
  }
}
