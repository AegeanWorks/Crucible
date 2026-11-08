// Fresh v7 code holdout for the retention cycle. New short standalone items:
// 10 targeted skill-family items and 10 general items (the four run-7 general
// regressions plus six controls). None are suite v17 or v3-v6 IDs. Training
// data is generated only after this freeze.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v7-${id}`,
  label,
  category: "code-v7",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const V7_CODE_ITEMS = [
  code("shared-tail", "Shared tail", "returns the longest suffix shared by every word in the array, or an empty string.", "sharedTail",
    [c([["eating", "talking"]], "ing"), c([["a", "b"]], ""), c([[]], "")],
    `function sharedTail(words) {
  if (!words.length) return "";
  let s = words[0];
  for (const w of words) while (!w.endsWith(s)) s = s.slice(1);
  return s;
}`),
  code("tail-length", "Tail length", "returns the length of the longest suffix shared by every word.", "tailLength",
    [c([["eating", "talking"]], 3), c([["a", "b"]], 0), c([[]], 0)],
    `function tailLength(words) {
  if (!words.length) return 0;
  let s = words[0];
  for (const w of words) while (!w.endsWith(s)) s = s.slice(1);
  return s.length;
}`),
  code("pack-runs", "Pack runs", "encodes each run of a repeated character as the character followed by its count, for example aaabbc becomes a3b2c1.", "packRuns",
    [c(["aaabbc"], "a3b2c1"), c([""], ""), c(["xyz"], "x1y1z1")],
    `function packRuns(text) {
  let out = "", i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && text[j] === text[i]) j += 1;
    out += text[i] + (j - i);
    i = j;
  }
  return out;
}`),
  code("unpack-runs", "Unpack runs", "decodes text where each character is followed by its repeat count, for example a3b2 becomes aaabb.", "unpackRuns",
    [c(["a3b2c1"], "aaabbc"), c([""], ""), c(["x1y1z1"], "xyz")],
    `function unpackRuns(text) {
  let out = "";
  for (let i = 0; i < text.length; i += 2) out += text[i].repeat(Number(text[i + 1]));
  return out;
}`),
  code("initial-count", "Initial count", "counts words made of letters that start with the given letter, ignoring case.", "initialCount",
    [c(["Dogs dig deep", "d"], 3), c(["Apple apricot", "a"], 2), c(["", "a"], 0)],
    `function initialCount(text, letter) {
  const t = letter.toLowerCase();
  return text.toLowerCase().split(/[^a-z]+/).filter((w) => w && w[0] === t).length;
}`),
  code("initial-list", "Initial list", "returns the words made of letters that start with the given letter, in order and lower-cased.", "initialList",
    [c(["Dogs dig deep", "d"], ["dogs", "dig", "deep"]), c(["Apple apricot", "a"], ["apple", "apricot"]), c(["", "a"], [])],
    `function initialList(text, letter) {
  const t = letter.toLowerCase();
  return text.toLowerCase().split(/[^a-z]+/).filter((w) => w && w[0] === t);
}`),
  code("fix-sentence", "Fix sentence case", "capitalizes the first letter of each sentence, where sentences end with a period, exclamation mark or question mark followed by optional spaces.", "fixSentenceCase",
    [c(["hello. world!"], "Hello. World!"), c(["a? b! c."], "A? B! C."), c([""], "")],
    `function fixSentenceCase(text) {
  return text.replace(/(^|[.!?]\\s*)([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase());
}`),
  code("fix-clause", "Fix clause case", "capitalizes the first letter of each clause, where clauses are separated by a period, exclamation mark or question mark.", "fixClauseCase",
    [c(["one. two! three?"], "One. Two! Three?"), c(["a.b"], "A.B"), c([""], "")],
    `function fixClauseCase(text) {
  return text.replace(/(^|[.!?]\\s*)([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase());
}`),
  code("factor-total", "Factor total", "returns the sum of the distinct prime factors of n; 1 has none.", "factorTotal",
    [c([18], 5), c([97], 97), c([1], 0)],
    `function factorTotal(n) {
  let sum = 0, value = n;
  for (let d = 2; d * d <= value; d += 1) {
    if (value % d !== 0) continue;
    sum += d;
    while (value % d === 0) value = Math.floor(value / d);
  }
  if (value > 1) sum += value;
  return sum;
}`),
  code("factor-types", "Factor types", "returns how many distinct prime factors n has; 1 has none.", "factorTypes",
    [c([18], 2), c([97], 1), c([1], 0)],
    `function factorTypes(n) {
  let count = 0, value = n;
  for (let d = 2; d * d <= value; d += 1) {
    if (value % d !== 0) continue;
    count += 1;
    while (value % d === 0) value = Math.floor(value / d);
  }
  if (value > 1) count += 1;
  return count;
}`),

  code("reduce-digits", "Reduce digits", "repeatedly adds the decimal digits of n until one digit remains, and returns it; 0 returns 0.", "reduceDigits",
    [c([9875], 2), c([0], 0), c([99], 9)],
    `function reduceDigits(n) {
  while (n >= 10) { n = String(n).split("").reduce((s, d) => s + Number(d), 0); }
  return n;
}`),
  code("shift-letters", "Shift letters", "shifts each ASCII letter in text by shift positions, wrapping within its case, and leaves other characters unchanged.", "shiftLetters",
    [c(["abc", 1], "bcd"), c(["XYZ", 2], "ZAB"), c(["a-b", 3], "d-e")],
    `function shiftLetters(text, shift) {
  return text.replace(/[a-z]/gi, (ch) => {
    const base = ch <= "Z" ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + shift) % 26 + 26) % 26 + base);
  });
}`),
  code("prime-at", "Prime at", "returns the nth prime, where the first prime is 2; returns null when n is less than one.", "primeAt",
    [c([1], 2), c([5], 11), c([0], null)],
    `function primeAt(n) {
  if (n < 1) return null;
  let count = 0, value = 1;
  while (count < n) {
    value += 1;
    let prime = true;
    for (let d = 2; d * d <= value; d += 1) if (value % d === 0) { prime = false; break; }
    if (prime) count += 1;
  }
  return value;
}`),
  code("most-common", "Most common value", "returns the most frequent value in an array, choosing the first value on a tie, or null for an empty array.", "mostCommon",
    [c([[1, 2, 2, 3]], 2), c([[1, 1, 2, 2]], 1), c([[]], null)],
    `function mostCommon(arr) {
  if (!arr.length) return null;
  const counts = new Map();
  let best = arr[0], bestCount = 0;
  for (const value of arr) {
    const count = (counts.get(value) || 0) + 1;
    counts.set(value, count);
    if (count > bestCount) { best = value; bestCount = count; }
  }
  return best;
}`),
  code("even-square-sum", "Even square sum", "returns the sum of the squares of the even integers from 0 up to and including n.", "evenSquareSum",
    [c([6], 56), c([0], 0), c([7], 56)],
    `function evenSquareSum(n) {
  let sum = 0;
  for (let i = 0; i <= n; i += 2) sum += i * i;
  return sum;
}`),
  code("diag-sum", "Diagonal sum", "returns the sum of the main diagonal of a square matrix, or 0 for an empty matrix.", "diagSum",
    [c([[[1, 2], [3, 4]]], 5), c([[]], 0), c([[[5]]], 5)],
    `function diagSum(matrix) {
  return matrix.reduce((sum, row, i) => sum + row[i], 0);
}`),
  code("to-binary", "To binary", "returns the binary representation of a non-negative integer as a string, with 0 represented as \"0\".", "toBinary",
    [c([5], "101"), c([0], "0"), c([8], "1000")],
    `function toBinary(n) {
  return n.toString(2);
}`),
  code("sorted-unique", "Sorted unique", "returns the distinct numbers in an array sorted ascending.", "sortedUnique",
    [c([[3, 1, 3, 2]], [1, 2, 3]), c([[]], []), c([[5, 5]], [5])],
    `function sortedUnique(arr) {
  return [...new Set(arr)].sort((a, b) => a - b);
}`),
  code("inclusive-sum", "Inclusive sum", "returns the sum of the integers from start through end inclusive; if start is greater than end, returns 0.", "inclusiveSum",
    [c([1, 5], 15), c([3, 3], 3), c([5, 1], 0)],
    `function inclusiveSum(start, end) {
  if (start > end) return 0;
  let sum = 0;
  for (let i = start; i <= end; i += 1) sum += i;
  return sum;
}`),
  code("flatten-level", "Flatten one level", "flattens one level of nested arrays into a single array.", "flattenLevel",
    [c([[1, [2, 3], 4]], [1, 2, 3, 4]), c([[[1], [2]]], [1, 2]), c([[]], [])],
    `function flattenLevel(arr) {
  return arr.reduce((out, item) => out.concat(item), []);
}`),
];
