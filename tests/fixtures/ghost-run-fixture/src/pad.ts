import leftPad from "left-pad-fixture";
import { readFileSync } from "node:fs";

export function padName(name: string): string {
  return leftPad(name, 8);
}

// Never calls a package, so it stays run and still bundles.
export function shout(text: string): string {
  return text.toUpperCase() + "!";
}
