import { notify } from "./notify";

export function alertUser(name: string): string {
  return notify("Hello " + name);
}
