// Planted for the demo, so the planter must skip it. It comes first in pack order
// and its flip would differ on the candidate 9.
// ghost-run: planted
export function overLimit(seats: number): boolean {
  return seats > 9;
}

// Flipping >= to > differs on the candidate 10.
export function isFull(seats: number): boolean { return seats >= 10; }

// Three comparisons. Flipping the first one differs on the candidate 0.
export function seatBand(seats: number): string {
  if (seats < 0) return "none";
  if (seats <= 4) return "small";
  if (seats > 8) return "large";
  return "medium";
}
