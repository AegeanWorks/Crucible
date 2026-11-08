// Fresh v5 code holdout for the stronger-student cycle. New short standalone
// items; no suite v17 IDs, no v3/v4 IDs, no train2 IDs. Every reference must
// pass evaluateResponse before pin5 is written.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v5-${id}`,
  label,
  category: "code-v5",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const V5_CODE_ITEMS = [
  code("sum-even-squares", "Sum even squares", "returns the sum of the squares of the even integers from 0 up to and including n.", "sumEvenSquares",
    [c([6], 56), c([0], 0), c([7], 56)],
    `function sumEvenSquares(n) {
  let sum = 0;
  for (let i = 0; i <= n; i += 2) sum += i * i;
  return sum;
}`),
  code("digital-root", "Digital root", "repeatedly adds the decimal digits of n until one digit remains, and returns it; 0 returns 0.", "digitalRoot",
    [c([9875], 2), c([0], 0), c([99], 9)],
    `function digitalRoot(n) {
  while (n >= 10) { n = String(n).split("").reduce((s, d) => s + Number(d), 0); }
  return n;
}`),
  code("count-vowels", "Count vowels", "counts the vowels a, e, i, o and u in text, ignoring case.", "countVowels",
    [c(["Duck Duck"], 2), c([""], 0), c(["AEIOU x"], 5)],
    `function countVowels(text) {
  return text.toLowerCase().split("").filter((ch) => "aeiou".includes(ch)).length;
}`),
  code("drop-vowels", "Remove vowels", "removes every vowel a, e, i, o and u from text, ignoring case.", "removeVowels",
    [c(["hello world"], "hll wrld"), c(["AEIOU"], ""), c(["xyz"], "xyz")],
    `function removeVowels(text) {
  return text.replace(/[aeiou]/gi, "");
}`),
  code("caesar", "Caesar shift", "shifts each ASCII letter in text by shift positions, wrapping within its case, and leaves other characters unchanged.", "caesar",
    [c(["abc", 1], "bcd"), c(["XYZ", 2], "ZAB"), c(["a-b", 3], "d-e")],
    `function caesar(text, shift) {
  return text.replace(/[a-z]/gi, (ch) => {
    const base = ch <= "Z" ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + shift) % 26 + 26) % 26 + base);
  });
}`),
  code("common-suffix", "Common suffix", "returns the longest common suffix of an array of strings, or an empty string.", "longestCommonSuffix",
    [c([["testing", "running", "swimming"]], "ing"), c([["a", "b"]], ""), c([[]], "")],
    `function longestCommonSuffix(words) {
  if (!words.length) return "";
  const rev = words.map((word) => word.split("").reverse().join(""));
  let prefix = rev[0];
  for (const word of rev) while (!word.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return prefix.split("").reverse().join("");
}`),
  code("run-length-encode", "Encode run length", "encodes each run of a repeated character as the character followed by its count, for example aaabcc becomes a3b1c2.", "runLengthEncode",
    [c(["aaabcc"], "a3b1c2"), c([""], ""), c(["abc"], "a1b1c1")],
    `function runLengthEncode(text) {
  let out = "", i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && text[j] === text[i]) j += 1;
    out += text[i] + (j - i);
    i = j;
  }
  return out;
}`),
  code("unique-sorted", "Unique sorted", "returns the distinct numbers in an array sorted ascending.", "uniqueSorted",
    [c([[3, 1, 3, 2]], [1, 2, 3]), c([[]], []), c([[5, 5]], [5])],
    `function uniqueSorted(arr) {
  return [...new Set(arr)].sort((a, b) => a - b);
}`),
  code("array-mode", "Array mode", "returns the most frequent value in an array, choosing the first value on a tie, or null for an empty array.", "arrayMode",
    [c([[1, 2, 2, 3]], 2), c([[1, 1, 2, 2]], 1), c([[]], null)],
    `function arrayMode(arr) {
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
  code("range-sum", "Inclusive range sum", "returns the sum of the integers from start through end inclusive; if start is greater than end, returns 0.", "rangeSum",
    [c([1, 5], 15), c([3, 3], 3), c([5, 1], 0)],
    `function rangeSum(start, end) {
  if (start > end) return 0;
  let sum = 0;
  for (let i = start; i <= end; i += 1) sum += i;
  return sum;
}`),
  code("binary-string", "Binary string", "returns the binary representation of a non-negative integer as a string, with 0 represented as \"0\".", "binaryString",
    [c([5], "101"), c([0], "0"), c([8], "1000")],
    `function binaryString(n) {
  return n.toString(2);
}`),
  code("nth-prime", "Nth prime", "returns the nth prime, where the first prime is 2; returns null when n is less than one.", "nthPrime",
    [c([1], 2), c([5], 11), c([0], null)],
    `function nthPrime(n) {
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
  code("armstrong", "Armstrong number", "returns true when n equals the sum of its digits each raised to the number of digits.", "isArmstrong",
    [c([153], true), c([123], false), c([0], true)],
    `function isArmstrong(n) {
  const digits = String(n).split("").map(Number);
  return digits.reduce((sum, d) => sum + d ** digits.length, 0) === n;
}`),
  code("rotate-right", "Rotate right", "returns the array rotated right by k positions, where k may be larger than the length.", "rotateRight",
    [c([[1, 2, 3, 4], 1], [4, 1, 2, 3]), c([[1, 2, 3], 4], [3, 1, 2]), c([[], 2], [])],
    `function rotateRight(arr, k) {
  if (!arr.length) return [];
  const n = arr.length, shift = ((k % n) + n) % n;
  return arr.slice(n - shift).concat(arr.slice(0, n - shift));
}`),
  code("flatten-one", "Flatten one level", "flattens one level of nested arrays into a single array.", "flattenOne",
    [c([[1, [2, 3], 4]], [1, 2, 3, 4]), c([[[1], [2]]], [1, 2]), c([[]], [])],
    `function flattenOne(arr) {
  return arr.reduce((out, item) => out.concat(item), []);
}`),
  code("invert-object", "Invert object", "returns an object whose keys are the string values of the input and whose values are the corresponding keys.", "invertObject",
    [c([{ a: 1, b: 2 }], { 1: "a", 2: "b" }), c([{}], {}), c([{ x: "y" }], { y: "x" })],
    `function invertObject(obj) {
  return Object.fromEntries(Object.entries(obj).map(([key, value]) => [String(value), key]));
}`),
  code("words-starting", "Words starting with a letter", "counts words made of letters that start with the given letter, ignoring case.", "countWordsStartingWith",
    [c(["the duck and the dog", "d"], 2), c(["Apple apricot", "a"], 2), c(["", "a"], 0)],
    `function countWordsStartingWith(text, letter) {
  const target = letter.toLowerCase();
  return text.toLowerCase().split(/[^a-z]+/).filter((word) => word && word[0] === target).length;
}`),
  code("diagonal-sum", "Matrix diagonal sum", "returns the sum of the main diagonal of a square matrix, or 0 for an empty matrix.", "matrixDiagonalSum",
    [c([[[1, 2], [3, 4]]], 5), c([[]], 0), c([[[5]]], 5)],
    `function matrixDiagonalSum(matrix) {
  return matrix.reduce((sum, row, i) => sum + row[i], 0);
}`),
  code("capitalize-sentences", "Capitalize sentences", "capitalizes the first letter of each sentence, where sentences end with a period, exclamation mark or question mark followed by optional spaces.", "capitalizeSentences",
    [c(["hello world. how are you?"], "Hello world. How are you?"), c(["a! b? c."], "A! B? C."), c([""], "")],
    `function capitalizeSentences(text) {
  return text.replace(/(^|[.!?]\\s*)([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase());
}`),
  code("prime-factor-sum", "Sum distinct prime factors", "returns the sum of the distinct prime factors of n; 1 has none.", "sumPrimeFactors",
    [c([12], 5), c([97], 97), c([1], 0)],
    `function sumPrimeFactors(n) {
  let sum = 0, value = n;
  for (let d = 2; d * d <= value; d += 1) {
    if (value % d !== 0) continue;
    sum += d;
    while (value % d === 0) value = Math.floor(value / d);
  }
  if (value > 1) sum += value;
  return sum;
}`),
];
