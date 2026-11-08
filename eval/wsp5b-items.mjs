// WSP5b second fresh pair. Frozen before the gentler manual edit. Test A is
// the target skill-family set; Test B is the retention/control set. No IDs or
// prompts overlap WSP5 A/B, v7/v8, train2, the corpus, or the suite.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id,
  label,
  category: id.includes("-a-") ? "code-wsp5b-a" : "code-wsp5b-b",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 512,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const WSP5B_A_ITEMS = [
  code("w5b-a-common-prefix", "Common prefix", "returns the longest prefix shared by every word in the array, or an empty string.", "commonPrefix",
    [c([["flower", "flow", "flight"]], "fl"), c([["dog", "cat"]], ""), c([[]], "")],
    `function commonPrefix(words) {
  if (!words.length) return "";
  let prefix = words[0];
  for (const word of words.slice(1)) {
    while (!word.startsWith(prefix)) prefix = prefix.slice(0, -1);
    if (!prefix) return "";
  }
  return prefix;
}`),
  code("w5b-a-encode-pairs", "Encode pairs", "encodes each run of a repeated character as the character followed by its count, for example aaabb becomes a3b2.", "encodePairs",
    [c(["aaabb"], "a3b2"), c([""], ""), c(["xyz"], "x1y1z1")],
    `function encodePairs(text) {
  let out = "";
  for (let i = 0; i < text.length;) {
    let j = i;
    while (j < text.length && text[j] === text[i]) j += 1;
    out += text[i] + (j - i);
    i = j;
  }
  return out;
}`),
  code("w5b-a-decode-pairs", "Decode pairs", "decodes text where each character is followed by its repeat count, for example a3b2 becomes aaabb.", "decodePairs",
    [c(["a3b2"], "aaabb"), c([""], ""), c(["x1y1z1"], "xyz")],
    `function decodePairs(text) {
  let out = "";
  for (let i = 0; i < text.length;) {
    const ch = text[i];
    let j = i + 1;
    while (j < text.length && /[0-9]/.test(text[j])) j += 1;
    out += ch.repeat(Number(text.slice(i + 1, j)));
    i = j;
  }
  return out;
}`),
  code("w5b-a-word-prefixes", "Word prefixes", "returns the first two letters of each whitespace-separated word, lowercased and joined.", "wordPrefixes",
    [c(["Alpha Beta"], "albe"), c(["one"], "on"), c([""], "")],
    `function wordPrefixes(text) {
  return text.split(/\\s+/).filter(Boolean).map((word) => word.slice(0, 2).toLowerCase()).join("");
}`),
  code("w5b-a-filter-prefix", "Filter prefix", "returns the words that start with the given prefix, case-insensitively, in input order.", "filterPrefix",
    [c([["apple", "apricot", "banana"], "ap"], ["apple", "apricot"]), c([["Dog", "cat"], "d"], ["Dog"]), c([[], "a"], [])],
    `function filterPrefix(words, prefix) {
  const target = prefix.toLowerCase();
  return words.filter((word) => word.toLowerCase().startsWith(target));
}`),
  code("w5b-a-capitalize-starts", "Capitalize starts", "capitalizes the first letter at the start or after a newline, period, exclamation mark or question mark, and leaves other characters unchanged.", "capitalizeStarts",
    [c(["one\ntwo. three!"], "One\nTwo. Three!"), c(["a.b"], "A.B"), c([""], "")],
    `function capitalizeStarts(text) {
  let out = "";
  let cap = true;
  for (const ch of text) {
    if (cap && /[a-z]/i.test(ch)) {
      out += ch.toUpperCase();
      cap = false;
    } else {
      out += ch;
      if (/[\\n.!?]/.test(ch)) cap = true;
    }
  }
  return out;
}`),
  code("w5b-a-factor-product", "Factor product", "returns the product of the distinct prime factors of n; n less than 2 returns 1.", "factorProduct",
    [c([12], 6), c([7], 7), c([1], 1)],
    `function factorProduct(n) {
  let product = 1;
  for (let d = 2; d * d <= n; d += 1) {
    if (n % d === 0) {
      product *= d;
      while (n % d === 0) n /= d;
    }
  }
  if (n > 1) product *= n;
  return product;
}`),
  code("w5b-a-factor-list", "Factor list", "returns the distinct prime factors of n in ascending order; n less than 2 returns an empty array.", "factorList",
    [c([12], [2, 3]), c([7], [7]), c([1], [])],
    `function factorList(n) {
  const out = [];
  for (let d = 2; d * d <= n; d += 1) {
    if (n % d === 0) {
      out.push(d);
      while (n % d === 0) n /= d;
    }
  }
  if (n > 1) out.push(n);
  return out;
}`),
  code("w5b-a-smallest-factor", "Smallest factor", "returns the smallest prime factor of n greater than 1; n less than 2 returns null.", "smallestFactor",
    [c([12], 2), c([7], 7), c([1], null)],
    `function smallestFactor(n) {
  if (n < 2) return null;
  for (let d = 2; d * d <= n; d += 1) if (n % d === 0) return d;
  return n;
}`),
  code("w5b-a-run-count", "Run count", "returns the number of runs of equal adjacent characters; an empty string returns 0.", "runCount",
    [c(["aaabbc"], 3), c([""], 0), c(["abcd"], 4)],
    `function runCount(text) {
  let count = 0;
  for (let i = 0; i < text.length; i += 1) if (i === 0 || text[i] !== text[i - 1]) count += 1;
  return count;
}`),
];

export const WSP5B_B_ITEMS = [
  code("w5b-b-digital-root", "Digital root", "returns the single digit reached by repeatedly summing the decimal digits of n; 0 returns 0.", "digitalRoot",
    [c([9875], 2), c([0], 0), c([99], 9)],
    `function digitalRoot(n) {
  while (n >= 10) n = String(n).split("").reduce((sum, d) => sum + Number(d), 0);
  return n;
}`),
  code("w5b-b-caesar", "Caesar shift", "shifts each ASCII letter in text by the given number, wrapping inside its case, and leaves other characters unchanged.", "caesarShift",
    [c(["abc", 1], "bcd"), c(["XYZ", 2], "ZAB"), c(["a-b", 3], "d-e")],
    `function caesarShift(text, shift) {
  return text.replace(/[a-z]/gi, (ch) => {
    const base = ch <= "Z" ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + shift) % 26 + 26) % 26 + base);
  });
}`),
  code("w5b-b-prime-index", "Prime index", "returns the prime at position n, counting 2 as position 1; returns null when n is less than one.", "primeAtIndex",
    [c([1], 2), c([5], 11), c([0], null)],
    `function primeAtIndex(n) {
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
  code("w5b-b-mode-value", "Mode value", "returns the most frequent value in arr, choosing the value that appears first when counts tie; an empty array returns null.", "modeValue",
    [c([[1, 1, 2, 2]], 1), c([[3]], 3), c([[]], null)],
    `function modeValue(arr) {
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
  code("w5b-b-even-squares", "Even squares", "returns the sum of the squares of all even numbers in arr.", "evenSquares",
    [c([[1, 2, 3, 4]], 20), c([[1, 3]], 0), c([[]], 0)],
    `function evenSquares(arr) {
  return arr.filter((n) => n % 2 === 0).reduce((sum, n) => sum + n * n, 0);
}`),
  code("w5b-b-trace", "Trace", "returns the trace of a square matrix (the sum of its main diagonal); an empty matrix returns 0.", "trace",
    [c([[[1, 2], [3, 4]]], 5), c([[[1]]], 1), c([[]], 0)],
    `function trace(matrix) {
  let sum = 0;
  for (let i = 0; i < matrix.length; i += 1) sum += matrix[i][i];
  return sum;
}`),
  code("w5b-b-binary-string", "Binary string", "returns the base-2 representation of a non-negative integer as a string.", "binaryString",
    [c([5], "101"), c([0], "0"), c([8], "1000")],
    `function binaryString(n) {
  return n.toString(2);
}`),
  code("w5b-b-unique-sorted", "Unique sorted", "returns the unique values in arr in ascending order.", "uniqueSorted",
    [c([[3, 1, 3, 2]], [1, 2, 3]), c([[]], []), c([[-1, -1, 0]], [-1, 0])],
    `function uniqueSorted(arr) {
  return [...new Set(arr)].sort((a, b) => a - b);
}`),
  code("w5b-b-range-sum", "Range sum", "returns the sum of every integer from a through b; returns 0 when a is greater than b.", "rangeSum",
    [c([1, 4], 10), c([5, 5], 5), c([4, 1], 0)],
    `function rangeSum(a, b) {
  if (a > b) return 0;
  let sum = 0;
  for (let i = a; i <= b; i += 1) sum += i;
  return sum;
}`),
  code("w5b-b-flatten-level", "Flatten level", "flattens one level of nesting in arr, preserving order.", "flattenLevel",
    [c([[[1, 2], [3]]], [1, 2, 3]), c([[1, 2]], [1, 2]), c([[]], [])],
    `function flattenLevel(arr) {
  return arr.reduce((out, value) => out.concat(value), []);
}`),
];
