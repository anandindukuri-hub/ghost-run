// The fitter in design.md: names the student's ghost and picks the next input.
import { decode } from "./encode.ts";
import { grade } from "./grade.ts";
import type { Ghost, Room } from "./types.ts";

// One answered input, recorded by the Function_Screen (Requirement 18.1).
export type Attempt = {
  index: number; // the input's position in Room.inputs
  answer: string; // the student's answer, encoded like a result
  real: string; // Room.outputs[index]; the live real result when the room has no outputs
  ghosts: (string | null)[]; // each ghost's result at that input, null on a throw
};

// An idea still in play: the code or a ghost by its index in Room.ghosts.
export type Idea = "code" | number;

// Scores closer than this count as a tie, so the order of adding groups never breaks one.
const TIE = 1e-9;

function same(a: string, b: string): boolean {
  return grade(decode(a), decode(b)).equal;
}

// A null ghost result never matches an answer (Decision 3).
function matches(result: string | null, answer: string): boolean {
  return result !== null && same(result, answer);
}

export function fit(room: Room, attempts: Attempt[]): Ghost | "split" | "none" {
  const wrong = attempts.filter((a) => !same(a.real, a.answer));
  const fitting = room.ghosts.filter((_, g) => {
    const matched = wrong.filter((a) => matches(a.ghosts[g] ?? null, a.answer)).length;
    return matched >= 2 && wrong.length - matched <= 1;
  });
  if (fitting.length === 1) return fitting[0];
  return fitting.length > 1 ? "split" : "none";
}

export function ideasInPlay(room: Room, attempts: Attempt[]): Idea[] {
  const ideas: Idea[] = ["code"];
  room.ghosts.forEach((_, g) => {
    const misses = attempts.filter((a) => !matches(a.ghosts[g] ?? null, a.answer)).length;
    if (misses < 2) ideas.push(g);
  });
  return ideas;
}

function resultOf(room: Room, idea: Idea, index: number): string | null {
  const stored = idea === "code" ? room.outputs?.[index] : room.ghosts[idea].outputs?.[index];
  return stored ?? null;
}

// The group sizes of the ideas by result. Every null result shares one group.
function groupSizes(results: (string | null)[]): number[] {
  const reps: (string | null)[] = [];
  const sizes: number[] = [];
  for (const result of results) {
    const at = reps.findIndex((rep) =>
      rep === null || result === null ? rep === result : same(rep, result),
    );
    if (at === -1) {
      reps.push(result);
      sizes.push(1);
    } else sizes[at]++;
  }
  return sizes;
}

export function nextInput(room: Room, attempts: Attempt[]): number | null {
  const used = new Set(attempts.map((a) => a.index));
  const ideas = ideasInPlay(room, attempts);
  let best: number | null = null;
  let bestScore = Infinity;
  for (let i = 0; i < room.inputs.length; i++) {
    if (used.has(i)) continue;
    // One idea is one group of size 1 and scores 0, so no stored result is read.
    const sizes = ideas.length === 1 ? [1] : groupSizes(ideas.map((idea) => resultOf(room, idea, i)));
    const score = sizes.reduce((sum, size) => sum + (size / ideas.length) * Math.log2(size), 0);
    if (score < bestScore - TIE) {
      best = i;
      bestScore = score;
    }
  }
  return best;
}
