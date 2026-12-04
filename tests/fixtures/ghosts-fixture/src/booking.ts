// The or-precedence ghost differs from seatCount whenever guests is 0 and the sum is not.
export function seatCount(adults: number, kids: number, guests: number) {
  return adults + kids + guests || 1;
}

// Throws on some inputs: more than 4 seats. Its or-precedence ghost also throws on
// [2, 2, 0], where the code returns 4.
export function tableSize(adults: number, kids: number, babies: number) {
  const seats = adults + kids + babies || 1;
  if (seats > 4) throw new Error("A table seats at most 4 people.");
  return seats;
}

// Four parameters, so it gets no generated inputs. Only its prepared inputs run.
export function orderTotal(subtotal: number, shipping: number, tip: number, minimum: number) {
  return subtotal + shipping + tip || minimum;
}
