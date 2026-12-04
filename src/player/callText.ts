// The call text for an argument list literal: ["wait..."] gives "wait..." and [] gives "".
import { showInvisible } from "../engine/invisible.ts";

export function callArgs(input: string): string {
  const text = input.trim();
  const inner = text.startsWith("[") && text.endsWith("]") ? text.slice(1, -1).trim() : text;
  return showInvisible(inner);
}
