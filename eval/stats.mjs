// Shared scoring statistics. medianSorted takes a pre-sorted ascending array and
// returns the true median over ALL samples: the mean of the two central values
// for an even count, not the upper-middle element.
export const medianSorted = (sorted) => {
  const n = sorted.length;
  if (!n) return 0;
  const mid = n >> 1;
  return n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
