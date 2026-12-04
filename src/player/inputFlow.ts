// The steps through a function's inputs: the attempt record, the stale check and the next input.
import { decode, encode } from "../engine/encode.ts";
import type { Attempt } from "../engine/fit.ts";
import { ideasInPlay, nextInput } from "../engine/fit.ts";
import { grade } from "../engine/grade.ts";
import type { Room } from "../engine/types.ts";

// The prepared real result at an input, or undefined when the pack stores none there.
function stored(room: Room, index: number): string | undefined {
  const text = room.outputs?.[index];
  return typeof text === "string" ? text : undefined;
}

// True when the live real result differs from the prepared one. A prepared result that
// cannot be read counts as different, so nothing is graded against it.
export function isStale(room: Room, index: number, live: unknown): boolean {
  const text = stored(room, index);
  if (text === undefined) return false;
  try {
    return !grade(decode(text), live).equal;
  } catch {
    return true;
  }
}

// The real result is the prepared one when the pack has it and the live one otherwise.
export function attemptFor(room: Room, index: number, answer: unknown, live: unknown): Attempt {
  return {
    index,
    answer: encode(answer),
    real: stored(room, index) ?? encode(live),
    ghosts: room.ghosts.map((ghost) => ghost.outputs?.[index] ?? null),
  };
}

// A room with no prepared results takes its inputs in order.
export function pickNext(room: Room, attempts: Attempt[]): number | null {
  if (room.outputs !== undefined) return nextInput(room, attempts);
  const used = new Set(attempts.map((a) => a.index));
  for (let i = 0; i < room.inputs.length; i++) if (!used.has(i)) return i;
  return null;
}

// How many of the function's ghosts are still in play.
export function ghostsInPlay(room: Room, attempts: Attempt[]): number {
  return ideasInPlay(room, attempts).filter((idea) => idea !== "code").length;
}

function same(a: string, b: string): boolean {
  return grade(decode(a), decode(b)).equal;
}

// The wrong answers, counted the way fit counts them.
export function wrongAnswers(attempts: Attempt[]): Attempt[] {
  return attempts.filter((a) => !same(a.real, a.answer));
}

// How many wrong answers the ghost at this index matched, out of all wrong answers.
// A null ghost result never matches.
export function fitCounts(attempts: Attempt[], ghost: number): { matched: number; wrong: number } {
  const wrong = wrongAnswers(attempts);
  const matched = wrong.filter((a) => {
    const result = a.ghosts[ghost] ?? null;
    return result !== null && same(result, a.answer);
  }).length;
  return { matched, wrong: wrong.length };
}

// The inputs for "Beat your ghost": up to two of the ghost's Witnesses among the stored
// inputs, where the ghost returns a value that differs from the code's. Unanswered inputs
// come first, then answered ones, each in input order. A ghost that threw there does not count.
export function beatInputs(room: Room, ghost: number, attempts: Attempt[]): number[] {
  const outputs = room.ghosts[ghost]?.outputs;
  const witnesses: number[] = [];
  for (let i = 0; i < room.inputs.length; i++) {
    const real = stored(room, i);
    const mine = outputs?.[i];
    if (real !== undefined && typeof mine === "string" && differs(real, mine)) witnesses.push(i);
  }
  const used = new Set(attempts.map((a) => a.index));
  const fresh = witnesses.filter((i) => !used.has(i));
  const seen = witnesses.filter((i) => used.has(i));
  return [...fresh, ...seen].slice(0, 2);
}

// A stored result that cannot be read never counts as a difference.
function differs(a: string, b: string): boolean {
  try {
    return !same(a, b);
  } catch {
    return false;
  }
}

// The 1978 room is the one with a buggy-1978 ghost. No pack field marks it.
export function is1978(room: Room): boolean {
  return room.ghosts.some((ghost) => ghost.rule === "buggy-1978");
}

// Two or more wrong answers and no ghost left in play (Requirement 26.7).
export function noSingleIdea(room: Room, attempts: Attempt[]): boolean {
  return wrongAnswers(attempts).length >= 2 && ghostsInPlay(room, attempts) === 0;
}
