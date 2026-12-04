// Three rules apply: sort-numeric on the first line of the body, then or-precedence and or-keeps-zero.
export function raceTime(laps: number[], penalty: number, pitTime: number) {
  const best = laps.sort()[0];
  return best + penalty + pitTime || 0;
}

// Throws on every input: every candidate list is shorter than 4.
// Its sort-numeric ghost is dropped with the function.
export function leagueTable(points: number[]) {
  if (points.length < 4) throw new Error("A league needs at least 4 teams.");
  return points.sort().reverse();
}
