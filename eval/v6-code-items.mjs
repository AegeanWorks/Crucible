// Fresh v6 code holdout for the skill-curriculum cycle. New short standalone
// items; none are suite v17 or v3/v4/v5 IDs. Targeted items cover the skill
// families the 0.5B base failed on v5; training data (synthetic) is generated
// only after this freeze and never includes these items.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v6-${id}`,
  label,
  category: "code-v6",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const V6_CODE_ITEMS = [
  code("shared-ending", "Longest shared ending", "returns the longest suffix shared by every word, or an empty string.", "sharedEnding",
    [c([["walking", "talking", "balking"]], "alking"), c([["cat", "dog"]], ""), c([[]], "")],
    `function sharedEnding(words) {
  if (!words.length) return "";
  let suffix = words[0];
  for (const word of words) while (!word.endsWith(suffix)) suffix = suffix.slice(1);
  return suffix;
}`),
  code("ending-length", "Shared ending length", "returns the length of the longest suffix shared by every word.", "endingLength",
    [c([["walking", "talking"]], 6), c([["cat", "dog"]], 0), c([[]], 0)],
    `function endingLength(words) {
  if (!words.length) return 0;
  let suffix = words[0];
  for (const word of words) while (!word.endsWith(suffix)) suffix = suffix.slice(1);
  return suffix.length;
}`),
  code("encode-runs", "Encode runs", "encodes each run of a repeated character as the character followed by its count, for example aaabbc becomes a3b2c1.", "encodeRuns",
    [c(["aaabbc"], "a3b2c1"), c([""], ""), c(["xyz"], "x1y1z1")],
    `function encodeRuns(text) {
  let out = "", i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && text[j] === text[i]) j += 1;
    out += text[i] + (j - i);
    i = j;
  }
  return out;
}`),
  code("decode-runs", "Decode runs", "decodes text where each character is followed by its repeat count, for example a3b2 becomes aaabb.", "decodeRuns",
    [c(["a3b2c1"], "aaabbc"), c([""], ""), c(["x1y1z1"], "xyz")],
    `function decodeRuns(text) {
  let out = "";
  for (let i = 0; i < text.length; i += 2) out += text[i].repeat(Number(text[i + 1]));
  return out;
}`),
  code("count-initial", "Count initial letter", "counts words made of letters that start with the given letter, ignoring case.", "countInitial",
    [c(["Dogs dig deep", "d"], 3), c(["Apple apricot", "a"], 2), c(["", "a"], 0)],
    `function countInitial(text, letter) {
  const target = letter.toLowerCase();
  return text.toLowerCase().split(/[^a-z]+/).filter((word) => word && word[0] === target).length;
}`),
  code("initial-words", "Words by initial", "returns the words made of letters that start with the given letter, in order and lower-cased.", "initialWords",
    [c(["Dogs dig deep", "d"], ["dogs", "dig", "deep"]), c(["Apple apricot", "a"], ["apple", "apricot"]), c(["", "a"], [])],
    `function initialWords(text, letter) {
  const target = letter.toLowerCase();
  return text.toLowerCase().split(/[^a-z]+/).filter((word) => word && word[0] === target);
}`),
  code("sentence-case", "Sentence case", "capitalizes the first letter of each sentence, where sentences end with a period, exclamation mark or question mark followed by optional spaces.", "sentenceCase",
    [c(["hello. world!"], "Hello. World!"), c(["a? b! c."], "A? B! C."), c([""], "")],
    `function sentenceCase(text) {
  return text.replace(/(^|[.!?]\\s*)([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase());
}`),
  code("capitalize-clauses", "Capitalize clauses", "capitalizes the first letter of each clause, where clauses are separated by a period, exclamation mark or question mark.", "capitalizeClauses",
    [c(["one. two! three?"], "One. Two! Three?"), c(["a.b"], "A.B"), c([""], "")],
    `function capitalizeClauses(text) {
  return text.replace(/(^|[.!?]\\s*)([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase());
}`),
  code("distinct-factor-sum", "Sum distinct factors", "returns the sum of the distinct prime factors of n; 1 has none.", "distinctFactorSum",
    [c([18], 5), c([97], 97), c([1], 0)],
    `function distinctFactorSum(n) {
  let sum = 0, value = n;
  for (let d = 2; d * d <= value; d += 1) {
    if (value % d !== 0) continue;
    sum += d;
    while (value % d === 0) value = Math.floor(value / d);
  }
  if (value > 1) sum += value;
  return sum;
}`),
  code("factor-count", "Count distinct factors", "returns how many distinct prime factors n has; 1 has none.", "factorCount",
    [c([18], 2), c([97], 1), c([1], 0)],
    `function factorCount(n) {
  let count = 0, value = n;
  for (let d = 2; d * d <= value; d += 1) {
    if (value % d !== 0) continue;
    count += 1;
    while (value % d === 0) value = Math.floor(value / d);
  }
  if (value > 1) count += 1;
  return count;
}`),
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
  code("caesar-shift", "Caesar shift", "shifts each ASCII letter in text by shift positions, wrapping within its case, and leaves other characters unchanged.", "caesarShift",
    [c(["abc", 1], "bcd"), c(["XYZ", 2], "ZAB"), c(["a-b", 3], "d-e")],
    `function caesarShift(text, shift) {
  return text.replace(/[a-z]/gi, (ch) => {
    const base = ch <= "Z" ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + shift) % 26 + 26) % 26 + base);
  });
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
  code("diagonal-sum", "Matrix diagonal sum", "returns the sum of the main diagonal of a square matrix, or 0 for an empty matrix.", "matrixDiagonal",
    [c([[[1, 2], [3, 4]]], 5), c([[]], 0), c([[[5]]], 5)],
    `function matrixDiagonal(matrix) {
  return matrix.reduce((sum, row, i) => sum + row[i], 0);
}`),
  code("binary-string", "Binary string", "returns the binary representation of a non-negative integer as a string, with 0 represented as \"0\".", "binaryString",
    [c([5], "101"), c([0], "0"), c([8], "1000")],
    `function binaryString(n) {
  return n.toString(2);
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
  code("unique-sorted", "Unique sorted", "returns the distinct numbers in an array sorted ascending.", "uniqueSorted",
    [c([[3, 1, 3, 2]], [1, 2, 3]), c([[]], []), c([[5, 5]], [5])],
    `function uniqueSorted(arr) {
  return [...new Set(arr)].sort((a, b) => a - b);
}`),
  code("range-sum", "Inclusive range sum", "returns the sum of the integers from start through end inclusive; if start is greater than end, returns 0.", "rangeSum",
    [c([1, 5], 15), c([3, 3], 3), c([5, 1], 0)],
    `function rangeSum(start, end) {
  if (start > end) return 0;
  let sum = 0;
  for (let i = start; i <= end; i += 1) sum += i;
  return sum;
}`),
  code("flatten-one", "Flatten one level", "flattens one level of nested arrays into a single array.", "flattenOne",
    [c([[1, [2, 3], 4]], [1, 2, 3, 4]), c([[[1], [2]]], [1, 2]), c([[]], [])],
    `function flattenOne(arr) {
  return arr.reduce((out, item) => out.concat(item), []);
}`),
];
