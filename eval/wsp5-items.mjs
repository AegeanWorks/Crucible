// WSP5 manual-edit evaluation tests. Frozen before the prune. Test A is the
// target skill-family set; Test B is the retention/control set. No IDs or
// prompts overlap v7/v8, train2, the corpus, or the suite.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id,
  label,
  category: id.includes("-a-") ? "code-wsp5-a" : "code-wsp5-b",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 512,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const WSP5_A_ITEMS = [
  code("w5-a-common-ending", "Common ending", "returns the longest suffix shared by every word in the array, or an empty string.", "commonEnding",
    [c([["testing", "nesting"]], "esting"), c([["runner", "sprint"]], ""), c([[]], "")],
    `function commonEnding(words) {
  if (!words.length) return "";
  let suffix = words[0];
  for (const word of words.slice(1)) {
    while (!word.endsWith(suffix)) suffix = suffix.slice(1);
    if (!suffix) return "";
  }
  return suffix;
}`),
  code("w5-a-encode-runs", "Encode runs", "encodes each run of a repeated character as its count followed by the character, for example aaabb becomes 3a2b.", "encodeRuns",
    [c(["aaabb"], "3a2b"), c([""], ""), c(["xyz"], "1x1y1z")],
    `function encodeRuns(text) {
  let out = "";
  for (let i = 0; i < text.length;) {
    let j = i;
    while (j < text.length && text[j] === text[i]) j += 1;
    out += (j - i) + text[i];
    i = j;
  }
  return out;
}`),
  code("w5-a-decode-runs", "Decode runs", "decodes text where each run is a repeat count followed by the character, for example 3a2b becomes aaabb.", "decodeRuns",
    [c(["3a2b"], "aaabb"), c([""], ""), c(["1x1y1z"], "xyz")],
    `function decodeRuns(text) {
  let out = "";
  for (let i = 0; i < text.length;) {
    let j = i;
    while (j < text.length && /[0-9]/.test(text[j])) j += 1;
    const count = Number(text.slice(i, j));
    const ch = text[j];
    out += ch.repeat(count);
    i = j + 1;
  }
  return out;
}`),
  code("w5-a-first-letters", "First letters", "returns the first letter of each whitespace-separated word, lowercased and joined.", "firstLetters",
    [c(["Alpha Beta"], "ab"), c(["  one   two "], "ot"), c([""], "")],
    `function firstLetters(text) {
  return text.split(/\\s+/).filter(Boolean).map((word) => word[0].toLowerCase()).join("");
}`),
  code("w5-a-match-initials", "Match initials", "returns the words whose first letter matches the given letter, case-insensitively, in input order.", "matchInitials",
    [c([["apple", "banana", "avocado"], "a"], ["apple", "avocado"]), c([["Dog", "cat"], "D"], ["Dog"]), c([[], "a"], [])],
    `function matchInitials(words, letter) {
  const target = letter.toLowerCase();
  return words.filter((word) => word && word[0].toLowerCase() === target);
}`),
  code("w5-a-sentence-case", "Sentence case", "capitalizes the first letter of each sentence, where sentences end with a period, exclamation mark or question mark, and leaves other characters unchanged.", "sentenceCase",
    [c(["one. two! three?"], "One. Two! Three?"), c(["a.b"], "A.B"), c([""], "")],
    `function sentenceCase(text) {
  let out = "";
  let cap = true;
  for (const ch of text) {
    if (cap && /[a-z]/i.test(ch)) {
      out += ch.toUpperCase();
      cap = false;
    } else {
      out += ch;
      if (/[.!?]/.test(ch)) cap = true;
    }
  }
  return out;
}`),
  code("w5-a-factor-sum", "Factor sum", "returns the sum of the distinct prime factors of n; n less than 2 returns 0.", "factorSum",
    [c([12], 5), c([7], 7), c([1], 0)],
    `function factorSum(n) {
  let sum = 0;
  for (let d = 2; d * d <= n; d += 1) {
    if (n % d === 0) {
      sum += d;
      while (n % d === 0) n /= d;
    }
  }
  if (n > 1) sum += n;
  return sum;
}`),
  code("w5-a-factor-count", "Factor count", "returns how many distinct prime factors n has; n less than 2 returns 0.", "factorCount",
    [c([12], 2), c([7], 1), c([1], 0)],
    `function factorCount(n) {
  let count = 0;
  for (let d = 2; d * d <= n; d += 1) {
    if (n % d === 0) {
      count += 1;
      while (n % d === 0) n /= d;
    }
  }
  if (n > 1) count += 1;
  return count;
}`),
  code("w5-a-largest-factor", "Largest factor", "returns the largest distinct prime factor of n; n less than 2 returns 0.", "largestFactor",
    [c([12], 3), c([35], 7), c([1], 0)],
    `function largestFactor(n) {
  let best = 0;
  for (let d = 2; d * d <= n; d += 1) {
    if (n % d === 0) {
      best = d;
      while (n % d === 0) n /= d;
    }
  }
  if (n > 1) best = n;
  return best;
}`),
  code("w5-a-longest-run", "Longest run", "returns the length of the longest run of the same character; an empty string returns 0.", "longestRun",
    [c(["aaabbc"], 3), c([""], 0), c(["abcd"], 1)],
    `function longestRun(text) {
  let best = 0, run = 0, prev = null;
  for (const ch of text) {
    if (ch === prev) run += 1;
    else { run = 1; prev = ch; }
    if (run > best) best = run;
  }
  return best;
}`),
];

export const WSP5_B_ITEMS = [
  code("w5-b-digit-root", "Digit root", "repeatedly adds the decimal digits of n until one digit remains, and returns it; 0 returns 0.", "digitRoot",
    [c([9875], 2), c([0], 0), c([99], 9)],
    `function digitRoot(n) {
  while (n >= 10) n = String(n).split("").reduce((sum, d) => sum + Number(d), 0);
  return n;
}`),
  code("w5-b-shift-letters", "Shift letters", "shifts every ASCII letter in text by a given number of positions, wrapping within its case, and leaves other characters unchanged.", "shiftLetters",
    [c(["abc", 1], "bcd"), c(["XYZ", 2], "ZAB"), c(["a-b", 3], "d-e")],
    `function shiftLetters(text, shift) {
  return text.replace(/[a-z]/gi, (ch) => {
    const base = ch <= "Z" ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + shift) % 26 + 26) % 26 + base);
  });
}`),
  code("w5-b-nth-prime", "Nth prime", "returns the nth prime, where the first prime is 2; returns null when n is less than one.", "nthPrime",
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
  code("w5-b-mode", "Array mode", "returns the most frequent value in an array, choosing the first value on a tie, or null for an empty array.", "arrayMode",
    [c([[1, 1, 2, 2]], 1), c([[3]], 3), c([[]], null)],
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
  code("w5-b-even-square-sum", "Even square sum", "returns the sum of the squares of the even numbers in the array.", "evenSquareSum",
    [c([[1, 2, 3, 4]], 20), c([[1, 3]], 0), c([[]], 0)],
    `function evenSquareSum(arr) {
  return arr.filter((n) => n % 2 === 0).reduce((sum, n) => sum + n * n, 0);
}`),
  code("w5-b-diag-sum", "Diagonal sum", "returns the sum of the main diagonal of a square matrix; an empty matrix returns 0.", "diagSum",
    [c([[[1, 2], [3, 4]]], 5), c([[[1]]], 1), c([[]], 0)],
    `function diagSum(matrix) {
  let sum = 0;
  for (let i = 0; i < matrix.length; i += 1) sum += matrix[i][i];
  return sum;
}`),
  code("w5-b-to-binary", "To binary", "returns the binary representation of a non-negative integer as a string.", "toBinary",
    [c([5], "101"), c([0], "0"), c([8], "1000")],
    `function toBinary(n) {
  return n.toString(2);
}`),
  code("w5-b-sorted-unique", "Sorted unique", "returns the distinct numbers in ascending order.", "sortedUnique",
    [c([[3, 1, 3, 2]], [1, 2, 3]), c([[]], []), c([[-1, -1, 0]], [-1, 0])],
    `function sortedUnique(arr) {
  return [...new Set(arr)].sort((a, b) => a - b);
}`),
  code("w5-b-inclusive-sum", "Inclusive sum", "returns the sum of the integers from a to b inclusive; when a is greater than b, returns 0.", "inclusiveSum",
    [c([1, 4], 10), c([5, 5], 5), c([4, 1], 0)],
    `function inclusiveSum(a, b) {
  if (a > b) return 0;
  let sum = 0;
  for (let i = a; i <= b; i += 1) sum += i;
  return sum;
}`),
  code("w5-b-flatten-one", "Flatten one level", "flattens one level of nested arrays, preserving order.", "flattenOne",
    [c([[[1, 2], [3]]], [1, 2, 3]), c([[1, 2]], [1, 2]), c([[]], [])],
    `function flattenOne(arr) {
  return arr.reduce((out, value) => out.concat(value), []);
}`),
];
