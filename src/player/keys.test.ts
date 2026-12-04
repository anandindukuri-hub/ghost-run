import { describe, expect, it } from "vitest";
import type { Room } from "../engine/types.ts";
import { functionOrder } from "./FunctionList.tsx";
import { isMoveKey, nextInOrder, prevInOrder } from "./keys.ts";
import type { MoveKeyEvent } from "./keys.ts";

function room(name: string, usedBy: number, extra: Partial<Room> = {}): Room {
  return {
    id: `src/math.ts#${name}`,
    file: "src/math.ts",
    name,
    line: 1,
    code: `export function ${name}() {}`,
    tier: "run",
    usedBy,
    params: [],
    returns: "unknown",
    bundle: `globalThis.__room = () => 1;`,
    inputs: ["[]"],
    ghosts: [],
    ...extra,
  };
}

const order = [room("a", 3), room("b", 2), room("c", 1)];

function key(key: string, extra: Partial<MoveKeyEvent> = {}): MoveKeyEvent {
  return { key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: null, ...extra };
}

describe("nextInOrder and prevInOrder", () => {
  it("moves one step in the middle", () => {
    expect(nextInOrder(order, "src/math.ts#b")?.name).toBe("c");
    expect(prevInOrder(order, "src/math.ts#b")?.name).toBe("a");
  });

  it("does not wrap at either end", () => {
    expect(nextInOrder(order, "src/math.ts#c")).toBeNull();
    expect(prevInOrder(order, "src/math.ts#a")).toBeNull();
  });

  it("returns null for an id not in the order", () => {
    expect(nextInOrder(order, "src/math.ts#zzz")).toBeNull();
    expect(prevInOrder(order, "src/math.ts#zzz")).toBeNull();
    expect(nextInOrder([], "src/math.ts#a")).toBeNull();
  });

  it("follows functionOrder with Start here first and read functions left out", () => {
    const rooms = [
      room("busy", 9),
      room("start", 0, { startHere: true }),
      room("net", 20, { tier: "read", why: "calls the network", bundle: undefined }),
      room("quiet", 1),
    ];
    const ordered = functionOrder(rooms);
    expect(ordered.map((r) => r.name)).toEqual(["start", "busy", "quiet"]);
    expect(nextInOrder(ordered, "src/math.ts#start")?.name).toBe("busy");
    expect(nextInOrder(ordered, "src/math.ts#busy")?.name).toBe("quiet");
    expect(nextInOrder(ordered, "src/math.ts#quiet")).toBeNull();
    expect(prevInOrder(ordered, "src/math.ts#start")).toBeNull();
    expect(nextInOrder(ordered, "src/math.ts#net")).toBeNull();
  });
});

describe("isMoveKey", () => {
  it("reads a plain j as next and a plain k as prev", () => {
    expect(isMoveKey(key("j"))).toBe("next");
    expect(isMoveKey(key("k"))).toBe("prev");
  });

  it("works when the target is not a text box", () => {
    expect(isMoveKey(key("j", { target: { tagName: "BUTTON" } }))).toBe("next");
    expect(isMoveKey(key("k", { target: { tagName: "DIV", isContentEditable: false } }))).toBe("prev");
    expect(isMoveKey(key("j", { target: undefined }))).toBe("next");
  });

  it("ignores J and K with each modifier held", () => {
    for (const mod of ["ctrlKey", "metaKey", "altKey", "shiftKey"] as const) {
      expect(isMoveKey(key("j", { [mod]: true }))).toBeNull();
      expect(isMoveKey(key("k", { [mod]: true }))).toBeNull();
    }
  });

  it("ignores J and K in a text input or an editable element", () => {
    const targets = [
      { tagName: "INPUT" },
      { tagName: "TEXTAREA" },
      { tagName: "SELECT" },
      { tagName: "DIV", isContentEditable: true },
    ];
    for (const target of targets) {
      expect(isMoveKey(key("j", { target }))).toBeNull();
      expect(isMoveKey(key("k", { target }))).toBeNull();
    }
  });

  it("ignores other keys and uppercase J and K", () => {
    for (const k of ["J", "K", "Enter", "ArrowDown", "l", " "]) {
      expect(isMoveKey(key(k))).toBeNull();
    }
  });
});
