// The "Not sure? Pick one." choices for one input: the code's result and each ghost's result,
// each shown once, in plain string order rotated by the input's position.
import { decode } from "../engine/encode.ts";
import { grade } from "../engine/grade.ts";
import { holdsFunction, printValue } from "../engine/literal.ts";
import type { Room } from "../engine/types.ts";
import { showValue } from "./showValue.ts";

// text is what the choice shows. box is what it puts in the answer box.
export type Choice = { value: unknown; text: string; box: string };

const MAX_CHOICES = 4;

export function buildChoices(room: Room, index: number): Choice[] {
  const codeOutput = room.outputs?.[index];
  if (codeOutput === undefined) return [];
  const code = decode(codeOutput);
  // The code's answer is always among the choices, so no choices when it cannot be printed.
  if (holdsFunction(code)) return [];

  const kept: unknown[] = [code];
  for (const ghost of room.ghosts) {
    if (kept.length === MAX_CHOICES) break;
    const output = ghost.outputs?.[index];
    if (output === null || output === undefined) continue;
    const value = decode(output);
    if (holdsFunction(value)) continue;
    if (kept.some((other) => grade(other, value).equal)) continue;
    kept.push(value);
  }

  const choices = kept.map((value) => ({ value, text: showValue(value), box: printValue(value) }));
  // Array sort is stable. This compare is the default sort's UTF-16 code unit order.
  choices.sort((a, b) => (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
  const shift = index % choices.length;
  return [...choices.slice(shift), ...choices.slice(0, shift)];
}
