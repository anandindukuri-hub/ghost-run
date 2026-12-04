// J and K on the function screen: the next and previous run function in functionOrder.
import type { Room } from "../engine/types.ts";

export type Move = "next" | "prev";

// Only the fields the check reads, so tests can pass plain objects.
export type MoveKeyEvent = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  target: unknown;
};

function step(order: Room[], id: string, by: number): Room | null {
  const at = order.findIndex((room) => room.id === id);
  if (at < 0) return null;
  return order[at + by] ?? null;
}

// No wrap: null past either end and for an id not in the order.
export function nextInOrder(order: Room[], id: string): Room | null {
  return step(order, id, 1);
}

export function prevInOrder(order: Room[], id: string): Room | null {
  return step(order, id, -1);
}

function isTextBox(target: unknown): boolean {
  if (typeof target !== "object" || target === null) return false;
  const { tagName, isContentEditable } = target as { tagName?: unknown; isContentEditable?: unknown };
  if (isContentEditable === true) return true;
  return tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT";
}

// "next" for a plain j, "prev" for a plain k, else null. Ignored in a text box or with a modifier.
export function isMoveKey(event: MoveKeyEvent): Move | null {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return null;
  if (isTextBox(event.target)) return null;
  if (event.key === "j") return "next";
  if (event.key === "k") return "prev";
  return null;
}

export type MoveEvent = MoveKeyEvent & { defaultPrevented: boolean; preventDefault: () => void };

// Opens the next or previous run function for a plain J or K. Nothing at either end,
// in a text box, with a modifier or when another handler already used the key.
export function moveByKey(event: MoveEvent, order: Room[], id: string, open: (room: Room) => void): void {
  if (event.defaultPrevented) return;
  const move = isMoveKey(event);
  if (move === null) return;
  const to = move === "next" ? nextInOrder(order, id) : prevInOrder(order, id);
  if (to === null) return;
  event.preventDefault();
  open(to);
}
