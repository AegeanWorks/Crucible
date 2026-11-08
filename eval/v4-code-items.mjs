// Fresh v4 code holdout: short standalone functions with new entry names and
// test cases. No setup; every reference must pass evaluateResponse before the
// v4 pin is written. These items are not suite v17 IDs and are not in train2.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v4-${id}`,
  label,
  category: "code-v4",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const V4_CODE_ITEMS = [
  code("sum-odd-squares", "Sum odd squares", "returns the sum of the squares of the odd integers from 1 up to and including n.", "sumOddSquares",
    [c([5], 35), c([1], 1), c([0], 0)],
    `function sumOddSquares(n) {
  let sum = 0;
  for (let i = 1; i <= n; i += 2) sum += i * i;
  return sum;
}`),
  code("count-letter", "Count a letter", "counts how many times a letter appears in text, ignoring case.", "countLetter",
    [c(["DuckDuck", "d"], 2), c(["abc", "z"], 0), c(["", "a"], 0)],
    `function countLetter(text, letter) {
  const target = letter.toLowerCase();
  return text.toLowerCase().split("").filter((ch) => ch === target).length;
}`),
  code("reverse-each-word", "Reverse each word", "returns text with each whitespace-separated word reversed and the original single spaces kept.", "reverseEachWord",
    [c(["the quick duck"], "eht kciuq kcud"), c([""], ""), c(["a b"], "a b")],
    `function reverseEachWord(text) {
  return text.split(" ").map((word) => word.split("").reverse().join("")).join(" ");
}`),
  code("perfect-square", "Perfect square", "returns true when n is a perfect square, including 0.", "isPerfectSquare",
    [c([16], true), c([15], false), c([0], true)],
    `function isPerfectSquare(n) {
  return Number.isInteger(Math.sqrt(n));
}`),
  code("wrap-index", "Wrap an index", "wraps an integer index into the range 0 through n - 1, including negative indices.", "wrapIndex",
    [c([-1, 5], 4), c([7, 5], 2), c([0, 3], 0)],
    `function wrapIndex(i, n) {
  return ((i % n) + n) % n;
}`),
  code("max-by-length", "Longest word", "returns the first word with the greatest length, or null for an empty array.", "maxByLength",
    [c([["a", "bb", "cc"]], "bb"), c([["a", "bbb", "cc"]], "bbb"), c([[]], null)],
    `function maxByLength(words) {
  if (!words.length) return null;
  return words.reduce((best, word) => word.length > best.length ? word : best);
}`),
  code("dedupe-last", "Keep last occurrences", "returns the unique values of an array ordered by their last occurrence.", "dedupeKeepLast",
    [c([[1, 2, 1, 3, 2]], [1, 3, 2]), c([["a", "a"]], ["a"]), c([[]], [])],
    `function dedupeKeepLast(arr) {
  return [...new Set(arr.slice().reverse())].reverse();
}`),
  code("chunk-count", "Count chunks", "returns how many chunks of the given positive size are needed to hold every element.", "chunkCount",
    [c([[1, 2, 3, 4, 5], 2], 3), c([[], 3], 0), c([[1], 4], 1)],
    `function chunkCount(arr, size) {
  return Math.ceil(arr.length / size);
}`),
  code("set-bits", "Count set bits", "returns the number of 1 bits in the binary form of a non-negative integer.", "countSetBits",
    [c([7], 3), c([8], 1), c([0], 0)],
    `function countSetBits(n) {
  let count = 0;
  while (n > 0) { count += n & 1; n = Math.floor(n / 2); }
  return count;
}`),
  code("digit-product", "Digit product", "returns the product of the decimal digits of a non-negative integer; 0 has product 0.", "digitProduct",
    [c([123], 6), c([0], 0), c([10], 0)],
    `function digitProduct(n) {
  if (n === 0) return 0;
  let product = 1;
  while (n > 0) { product *= n % 10; n = Math.floor(n / 10); }
  return product;
}`),
  code("rotate-left", "Rotate an array", "returns the array rotated left by k positions, where k may be larger than the length.", "rotateLeft",
    [c([[1, 2, 3, 4], 1], [2, 3, 4, 1]), c([[1, 2, 3], 4], [2, 3, 1]), c([[], 2], [])],
    `function rotateLeft(arr, k) {
  if (!arr.length) return [];
  const n = arr.length, shift = k % n;
  return arr.slice(shift).concat(arr.slice(0, shift));
}`),
  code("common-prefix", "Common prefix", "returns the longest common prefix of an array of strings, or an empty string.", "commonPrefix",
    [c([["flower", "flow", "flight"]], "fl"), c([["a", "b"]], ""), c([[]], "")],
    `function commonPrefix(words) {
  if (!words.length) return "";
  let prefix = words[0];
  for (const word of words) while (!word.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return prefix;
}`),
  code("run-length-decode", "Decode run length", "decodes text where each character is followed by its repeat count, for example a3b1 becomes aaab.", "runLengthDecode",
    [c(["a3b1c2"], "aaabcc"), c([""], ""), c(["a1"], "a")],
    `function runLengthDecode(text) {
  let out = "";
  for (let i = 0; i < text.length; i += 2) out += text[i].repeat(Number(text[i + 1]));
  return out;
}`),
  code("pairs-to-object", "Pairs to object", "turns an array of [key, value] pairs into an object; later duplicates win.", "pairsToObject",
    [c([[["a", 1], ["b", 2]]], { a: 1, b: 2 }), c([[["a", 1], ["a", 3]]], { a: 3 }), c([[]], {})],
    `function pairsToObject(pairs) {
  return Object.fromEntries(pairs);
}`),
  code("even-fib-sum", "Even Fibonacci sum", "returns the sum of the even Fibonacci numbers not greater than limit.", "sumEvenFibonacci",
    [c([10], 10), c([1], 0), c([2], 2)],
    `function sumEvenFibonacci(limit) {
  let a = 1, b = 2, sum = 0;
  while (b <= limit) { if (b % 2 === 0) sum += b; [a, b] = [b, a + b]; }
  return sum;
}`),
  code("power-of-two", "Power of two", "returns true when n is a positive power of two.", "isPowerOfTwo",
    [c([8], true), c([6], false), c([1], true), c([0], false)],
    `function isPowerOfTwo(n) {
  return n > 0 && (n & (n - 1)) === 0;
}`),
  code("count-primes", "Count primes", "returns how many primes are strictly less than limit.", "countPrimes",
    [c([10], 4), c([2], 0), c([20], 8)],
    `function countPrimes(limit) {
  let count = 0;
  for (let n = 2; n < limit; n += 1) {
    let prime = true;
    for (let d = 2; d * d <= n; d += 1) if (n % d === 0) { prime = false; break; }
    if (prime) count += 1;
  }
  return count;
}`),
  code("safe-parse", "Safe integer parse", "returns the integer value when text contains only an optional sign and digits, otherwise returns fallback.", "safeParseInt",
    [c(["12", -1], 12), c(["-7", 0], -7), c(["12x", -1], -1), c(["", -1], -1)],
    `function safeParseInt(text, fallback) {
  return /^-?\\d+$/.test(text) ? parseInt(text, 10) : fallback;
}`),
  code("word-frequencies", "Word frequencies", "returns an object mapping each lower-cased word of letters to how many times it occurs.", "wordFrequencies",
    [c(["a b a"], { a: 2, b: 1 }), c([""], {}), c(["Duck duck"], { duck: 2 })],
    `function wordFrequencies(text) {
  const out = {};
  for (const word of text.toLowerCase().split(/[^a-z]+/).filter(Boolean)) out[word] = (out[word] || 0) + 1;
  return out;
}`),
  code("title-words", "Title words", "capitalizes the first letter of each whitespace-separated word and lower-cases the rest.", "titleWords",
    [c(["hello DUCK"], "Hello Duck"), c([""], ""), c(["a b"], "A B")],
    `function titleWords(text) {
  return text.split(" ").map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(" ");
}`),
];
