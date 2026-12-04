import { add } from "@/math";

// A const arrow function. The reduce callback is a nested function.
export const total = (items: number[]): number =>
  items.reduce((sum, n) => add(sum, n), 0);

// A const function expression.
export const label = function (name: string, count: number): string {
  return name + ": " + count;
};
