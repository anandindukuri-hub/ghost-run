// ghost-run: planted
export function topScores(scores: number[]) {
  return [...scores].sort().reverse().slice(0, 3);
}
