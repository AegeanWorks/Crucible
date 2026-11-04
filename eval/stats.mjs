// Shared scoring statistics. medianSorted takes a pre-sorted ascending array and
// returns the true median over ALL samples (upper-middle for even counts).
export const medianSorted = (sorted) =>
  sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
