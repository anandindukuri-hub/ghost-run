// Every value becomes one digit from 0 to 9, so sort() orders them the same as text or
// as numbers. The sort-numeric ghost agrees with the code on every input, finds no
// Witness even after the seeded draw and is dropped.
export function lastDigits(values: number[]) {
  const digits = values.map((v) => (Number.isFinite(v) ? Math.abs(Math.trunc(v)) % 10 : 0));
  return digits.sort();
}
