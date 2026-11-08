// WSP6 confirmation pair: 60 target + 60 retention items, six variants per
// family. Frozen before scoring. No overlap with WSP5/WSP5b/WSP5c, v7/v8,
// train2, corpus, or the suite.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id,
  label,
  category: id.includes("-a-") ? "code-wsp6-a" : "code-wsp6-b",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 512,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});
const build = (prefix, label, spec, entries, cases, body) => entries.map((entry, i) => code(
  `wsp6-${prefix}-${i}`, `${label} ${i + 1}`, spec, entry, cases[i], body(entry),
));

const commonSuffix = (name) => `function ${name}(words) {
  if (!words.length) return "";
  let suffix = words[0];
  for (const word of words.slice(1)) {
    while (!word.endsWith(suffix)) suffix = suffix.slice(1);
    if (!suffix) return "";
  }
  return suffix;
}`;
const commonPrefix = (name) => `function ${name}(words) {
  if (!words.length) return "";
  let prefix = words[0];
  for (const word of words.slice(1)) {
    while (!word.startsWith(prefix)) prefix = prefix.slice(0, -1);
    if (!prefix) return "";
  }
  return prefix;
}`;
const encodeCounts = (name) => `function ${name}(text) {
  let out = "";
  for (let i = 0; i < text.length;) {
    let j = i;
    while (j < text.length && text[j] === text[i]) j += 1;
    out += (j - i) + text[i];
    i = j;
  }
  return out;
}`;
const decodeCounts = (name) => `function ${name}(text) {
  let out = "";
  for (let i = 0; i < text.length;) {
    let j = i;
    while (j < text.length && /[0-9]/.test(text[j])) j += 1;
    out += text[j].repeat(Number(text.slice(i, j)));
    i = j + 1;
  }
  return out;
}`;
const initials = (name) => `function ${name}(text) {
  return text.split(/\\s+/).filter(Boolean).map((word) => word[0].toLowerCase()).join("");
}`;
const sentenceCase = (name) => `function ${name}(text) {
  let out = "";
  let cap = true;
  for (const ch of text) {
    if (cap && /[a-z]/i.test(ch)) { out += ch.toUpperCase(); cap = false; }
    else { out += ch; if (/[.!?]/.test(ch)) cap = true; }
  }
  return out;
}`;
const factorSum = (name) => `function ${name}(n) {
  let sum = 0;
  for (let d = 2; d * d <= n; d += 1) {
    if (n % d === 0) { sum += d; while (n % d === 0) n /= d; }
  }
  if (n > 1) sum += n;
  return sum;
}`;
const factorList = (name) => `function ${name}(n) {
  const out = [];
  for (let d = 2; d * d <= n; d += 1) {
    if (n % d === 0) { out.push(d); while (n % d === 0) n /= d; }
  }
  if (n > 1) out.push(n);
  return out;
}`;
const factorCount = (name) => `function ${name}(n) {
  let count = 0;
  for (let d = 2; d * d <= n; d += 1) {
    if (n % d === 0) { count += 1; while (n % d === 0) n /= d; }
  }
  if (n > 1) count += 1;
  return count;
}`;
const longestRun = (name) => `function ${name}(text) {
  let best = 0, run = 0, prev = null;
  for (const ch of text) {
    if (ch === prev) run += 1;
    else { run = 1; prev = ch; }
    if (run > best) best = run;
  }
  return best;
}`;
const digitalRoot = (name) => `function ${name}(n) {
  while (n >= 10) n = String(n).split("").reduce((sum, d) => sum + Number(d), 0);
  return n;
}`;
const caesar = (name) => `function ${name}(text, shift) {
  return text.replace(/[a-z]/gi, (ch) => {
    const base = ch <= "Z" ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + shift) % 26 + 26) % 26 + base);
  });
}`;
const nthPrime = (name) => `function ${name}(n) {
  if (n < 1) return null;
  let count = 0, value = 1;
  while (count < n) {
    value += 1;
    let prime = true;
    for (let d = 2; d * d <= value; d += 1) if (value % d === 0) { prime = false; break; }
    if (prime) count += 1;
  }
  return value;
}`;
const mode = (name) => `function ${name}(arr) {
  if (!arr.length) return null;
  const counts = new Map();
  let best = arr[0], bestCount = 0;
  for (const value of arr) {
    const count = (counts.get(value) || 0) + 1;
    counts.set(value, count);
    if (count > bestCount) { best = value; bestCount = count; }
  }
  return best;
}`;
const evenSquares = (name) => `function ${name}(arr) {
  return arr.filter((n) => n % 2 === 0).reduce((sum, n) => sum + n * n, 0);
}`;
const diagSum = (name) => `function ${name}(matrix) {
  let sum = 0;
  for (let i = 0; i < matrix.length; i += 1) sum += matrix[i][i];
  return sum;
}`;
const toBinary = (name) => `function ${name}(n) {
  return n.toString(2);
}`;
const sortedUnique = (name) => `function ${name}(arr) {
  return [...new Set(arr)].sort((a, b) => a - b);
}`;
const inclusiveSum = (name) => `function ${name}(a, b) {
  if (a > b) return 0;
  let sum = 0;
  for (let i = a; i <= b; i += 1) sum += i;
  return sum;
}`;
const flattenOne = (name) => `function ${name}(arr) {
  return arr.reduce((out, value) => out.concat(value), []);
}`;

export const WSP6_A_ITEMS = [
  ...build("a-common-suffix", "Common suffix", "returns the longest suffix shared by every word in the array, or an empty string.",
    ["commonTail6", "sharedEnding6", "suffixMatch6", "tailCommon6", "endingMatch6", "lastShared6"],
    [
      [c([["testing", "nesting"]], "esting"), c([["runner", "sprint"]], ""), c([[]], "")],
      [c([["baking", "making"]], "aking"), c([["cat", "dog"]], ""), c([["x"]], "x")],
      [c([["formal", "abysmal"]], "mal"), c([["a", "b"]], ""), c([["solo"]], "solo")],
      [c([["walking", "talking"]], "alking"), c([["red", "blue"]], ""), c([["one"]], "one")],
      [c([["fishing", "wishing"]], "ishing"), c([["cat", "cats"]], ""), c([["z"]], "z")],
      [c([["running", "gunning"]], "unning"), c([["a", "b"]], ""), c([["go"]], "go")],
    ], commonSuffix),
  ...build("a-common-prefix", "Common prefix", "returns the longest prefix shared by every word in the array, or an empty string.",
    ["commonHead6", "sharedStart6", "prefixMatch6", "headCommon6", "startMatch6", "firstShared6"],
    [
      [c([["flower", "flow", "flight"]], "fl"), c([["dog", "cat"]], ""), c([[]], "")],
      [c([["apple", "apricot", "ape"]], "ap"), c([["x", "y"]], ""), c([["one"]], "one")],
      [c([["inter", "internet", "internal"]], "inter"), c([["a", "b"]], ""), c([["z"]], "z")],
      [c([["stone", "stove", "stop"]], "sto"), c([["red", "blue"]], ""), c([["m"]], "m")],
      [c([["car", "cart", "carbon"]], "car"), c([["x", "y"]], ""), c([["q"]], "q")],
      [c([["pre", "press", "pretty"]], "pre"), c([["a", "b"]], ""), c([["n"]], "n")],
    ], commonPrefix),
  ...build("a-encode-counts", "Encode counts", "encodes each run of a repeated character as its count followed by the character, for example aaabb becomes 3a2b.",
    ["packCounts6", "runEncode6", "countRuns6", "encodeRuns6", "runPack6", "countChars6"],
    [
      [c(["aaabb"], "3a2b"), c([""], ""), c(["xyz"], "1x1y1z")],
      [c(["aab"], "2a1b"), c(["z"], "1z"), c(["aabbcc"], "2a2b2c")],
      [c(["111"], "31"), c([""], ""), c(["ab"], "1a1b")],
      [c(["aa"], "2a"), c(["b"], "1b"), c(["ccd"], "2c1d")],
      [c(["abcd"], "1a1b1c1d"), c([""], ""), c(["zzz"], "3z")],
      [c(["aabb"], "2a2b"), c(["x"], "1x"), c(["yyy"], "3y")],
    ], encodeCounts),
  ...build("a-decode-counts", "Decode counts", "decodes text where each run is a repeat count followed by the character, for example 3a2b becomes aaabb.",
    ["unpackCounts6", "runDecode6", "expandRuns6", "decodeRuns6", "runUnpack6", "expandCounts6"],
    [
      [c(["3a2b"], "aaabb"), c([""], ""), c(["1x1y1z"], "xyz")],
      [c(["2a1b"], "aab"), c(["1z"], "z"), c(["2a2b2c"], "aabbcc")],
      [c(["3x"], "xxx"), c([""], ""), c(["1a1b"], "ab")],
      [c(["2a"], "aa"), c(["1b"], "b"), c(["2c1d"], "ccd")],
      [c(["1a1b1c1d"], "abcd"), c([""], ""), c(["3z"], "zzz")],
      [c(["2a2b"], "aabb"), c(["1x"], "x"), c(["3y"], "yyy")],
    ], decodeCounts),
  ...build("a-initials", "Initials", "returns the first letter of each whitespace-separated word, lowercased and joined.",
    ["firstInitials6", "leadingLetters6", "wordHeads6", "initialLetters6", "wordInitials6", "firstChars6"],
    [
      [c(["Alpha Beta"], "ab"), c(["  one   two "], "ot"), c([""], "")],
      [c(["Hello World"], "hw"), c(["a b c"], "abc"), c([""], "")],
      [c(["One"], "o"), c(["  X  Y "], "xy"), c([""], "")],
      [c(["Foo Bar Baz"], "fbb"), c(["a  b"], "ab"), c([""], "")],
      [c(["Test Case"], "tc"), c(["x y z"], "xyz"), c([""], "")],
      [c(["Quick Brown Fox"], "qbf"), c(["one two"], "ot"), c([""], "")],
    ], initials),
  ...build("a-sentence-case", "Sentence case", "capitalizes the first letter of each sentence, where sentences end with a period, exclamation mark or question mark, and leaves other characters unchanged.",
    ["capitalizeSentences6", "sentenceStarts6", "caseSentences6", "sentenceCaps6", "startCase6", "sentenceUpper6"],
    [
      [c(["one. two! three?"], "One. Two! Three?"), c(["a.b"], "A.B"), c([""], "")],
      [c(["first. second"], "First. Second"), c(["x!y?"], "X!Y?"), c([""], "")],
      [c(["hello"], "Hello"), c(["a? b!"], "A? B!"), c([""], "")],
      [c(["this is one. that is two"], "This is one. That is two"), c(["a.b.c"], "A.B.C"), c([""], "")],
      [c(["lower case"], "Lower case"), c(["x.y"], "X.Y"), c([""], "")],
      [c(["one? two! three."], "One? Two! Three."), c(["z"], "Z"), c([""], "")],
    ], sentenceCase),
  ...build("a-factor-sum", "Factor sum", "returns the sum of the distinct prime factors of n; n less than 2 returns 0.",
    ["sumPrimeFactors6", "distinctFactorSum6", "primeFactorTotal6", "factorSum6", "sumDistinct6", "primeSum6"],
    [
      [c([12], 5), c([7], 7), c([1], 0)],
      [c([18], 5), c([11], 11), c([1], 0)],
      [c([30], 10), c([13], 13), c([1], 0)],
      [c([20], 7), c([17], 17), c([1], 0)],
      [c([42], 12), c([19], 19), c([1], 0)],
      [c([60], 10), c([23], 23), c([1], 0)],
    ], factorSum),
  ...build("a-factor-list", "Factor list", "returns the distinct prime factors of n in ascending order; n less than 2 returns an empty array.",
    ["primeFactorList6", "distinctFactors6", "factorSet6", "factorList6", "primeFactors6", "distinctList6"],
    [
      [c([12], [2, 3]), c([7], [7]), c([1], [])],
      [c([18], [2, 3]), c([11], [11]), c([1], [])],
      [c([30], [2, 3, 5]), c([13], [13]), c([1], [])],
      [c([20], [2, 5]), c([17], [17]), c([1], [])],
      [c([42], [2, 3, 7]), c([19], [19]), c([1], [])],
      [c([60], [2, 3, 5]), c([23], [23]), c([1], [])],
    ], factorList),
  ...build("a-factor-count", "Factor count", "returns how many distinct prime factors n has; n less than 2 returns 0.",
    ["primeFactorCount6", "distinctFactorCount6", "factorTally6", "factorCount6", "countDistinct6", "primeCount6"],
    [
      [c([12], 2), c([7], 1), c([1], 0)],
      [c([18], 2), c([11], 1), c([1], 0)],
      [c([30], 3), c([13], 1), c([1], 0)],
      [c([20], 2), c([17], 1), c([1], 0)],
      [c([42], 3), c([19], 1), c([1], 0)],
      [c([60], 3), c([23], 1), c([1], 0)],
    ], factorCount),
  ...build("a-longest-run", "Longest run", "returns the length of the longest run of the same character; an empty string returns 0.",
    ["maxRunLength6", "longestRepeat6", "runMaximum6", "longestRun6", "maxRepeat6", "runLength6"],
    [
      [c(["aaabbc"], 3), c([""], 0), c(["abcd"], 1)],
      [c(["aabbbb"], 4), c([""], 0), c(["a"], 1)],
      [c(["abcde"], 1), c([""], 0), c(["zz"], 2)],
      [c(["aa"], 2), c([""], 0), c(["ab"], 1)],
      [c(["aabbaa"], 2), c([""], 0), c(["a"], 1)],
      [c(["aaaa"], 4), c([""], 0), c(["abc"], 1)],
    ], longestRun),
];

export const WSP6_B_ITEMS = [
  ...build("b-digital-root", "Digital root", "repeatedly adds the decimal digits of n until one digit remains, and returns it; 0 returns 0.",
    ["digitalRoot6", "digitReduction6", "singleDigit6", "rootDigits6", "digitRoot6", "reduceToDigit6"],
    [
      [c([9875], 2), c([0], 0), c([99], 9)],
      [c([1234], 1), c([0], 0), c([55], 1)],
      [c([8888], 5), c([0], 0), c([12], 3)],
      [c([456], 6), c([0], 0), c([19], 1)],
      [c([789], 6), c([0], 0), c([37], 1)],
      [c([2026], 1), c([0], 0), c([100], 1)],
    ], digitalRoot),
  ...build("b-caesar", "Caesar shift", "shifts each ASCII letter in text by shift positions, wrapping within its case, and leaves other characters unchanged.",
    ["caesarShift6", "letterShift6", "rotateLetters6", "shiftText6", "caesarText6", "alphabetShift6"],
    [
      [c(["abc", 1], "bcd"), c(["XYZ", 2], "ZAB"), c(["a-b", 3], "d-e")],
      [c(["xyz", 1], "yza"), c(["AbC", 2], "CdE"), c(["z", 1], "a")],
      [c(["hello", 2], "jgnnq"), c(["A-z", 1], "B-a"), c(["", 5], "")],
      [c(["abc", 0], "abc"), c(["ZZ", 1], "AA"), c(["a1", 2], "c1")],
      [c(["test", 3], "whvw"), c(["Q", 2], "S"), c(["-", 4], "-")],
      [c(["code", 5], "htij"), c(["abc", 26], "abc"), c(["x", 2], "z")],
    ], caesar),
  ...build("b-prime-index", "Prime index", "returns the nth prime, where the first prime is 2; returns null when n is less than one.",
    ["nthPrime6", "primeAt6", "primeNumber6", "primeIndex6", "primePosition6", "primeForN6"],
    [
      [c([1], 2), c([5], 11), c([0], null)],
      [c([2], 3), c([6], 13), c([0], null)],
      [c([3], 5), c([10], 29), c([0], null)],
      [c([4], 7), c([7], 17), c([0], null)],
      [c([8], 19), c([9], 23), c([0], null)],
      [c([11], 31), c([12], 37), c([0], null)],
    ], nthPrime),
  ...build("b-mode", "Array mode", "returns the most frequent value in an array, choosing the first value on a tie, or null for an empty array.",
    ["arrayMode6", "mostFrequent6", "modeValue6", "modeOf6", "frequentValue6", "modeNumber6"],
    [
      [c([[1, 1, 2, 2]], 1), c([[3]], 3), c([[]], null)],
      [c([[4, 4, 5, 5]], 4), c([[7]], 7), c([[]], null)],
      [c([[9, 8, 9]], 9), c([[1, 2, 2]], 2), c([[]], null)],
      [c([[1, 2, 2, 3]], 2), c([[5]], 5), c([[]], null)],
      [c([[6, 6, 6]], 6), c([[1, 1, 2]], 1), c([[]], null)],
      [c([[2, 3, 3]], 3), c([[8]], 8), c([[]], null)],
    ], mode),
  ...build("b-even-squares", "Even square sum", "returns the sum of the squares of the even numbers in the array.",
    ["evenSquareSum6", "sumEvenSquares6", "evenSquares6", "squareEvens6", "evenSquareTotal6", "sumEvens6"],
    [
      [c([[1, 2, 3, 4]], 20), c([[1, 3]], 0), c([[]], 0)],
      [c([[2, 4]], 20), c([[5]], 0), c([[]], 0)],
      [c([[0, 1, 2]], 4), c([[7]], 0), c([[]], 0)],
      [c([[2, 6]], 40), c([[1, 5]], 0), c([[]], 0)],
      [c([[4, 8]], 80), c([[3]], 0), c([[]], 0)],
      [c([[10, 2]], 104), c([[9]], 0), c([[]], 0)],
    ], evenSquares),
  ...build("b-diag-sum", "Diagonal sum", "returns the sum of the main diagonal of a square matrix; an empty matrix returns 0.",
    ["diagSum6", "matrixTrace6", "diagonalTotal6", "traceMatrix6", "mainDiagonal6", "diagTotal6"],
    [
      [c([[[1, 2], [3, 4]]], 5), c([[[1]]], 1), c([[]], 0)],
      [c([[[2, 0], [0, 3]]], 5), c([[[4]]], 4), c([[]], 0)],
      [c([[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], 15), c([[[0]]], 0), c([[]], 0)],
      [c([[[5, 1], [2, 6]]], 11), c([[[7]]], 7), c([[]], 0)],
      [c([[[1, 0], [0, 1]]], 2), c([[[2]]], 2), c([[]], 0)],
      [c([[[3, 4], [5, 6]]], 9), c([[[8]]], 8), c([[]], 0)],
    ], diagSum),
  ...build("b-binary", "Binary", "returns the binary representation of a non-negative integer as a string.",
    ["toBinary6", "binaryString6", "baseTwo6", "binaryForm6", "binaryOf6", "base2String6"],
    [
      [c([5], "101"), c([0], "0"), c([8], "1000")],
      [c([6], "110"), c([1], "1"), c([10], "1010")],
      [c([2], "10"), c([0], "0"), c([15], "1111")],
      [c([3], "11"), c([4], "100"), c([7], "111")],
      [c([9], "1001"), c([12], "1100"), c([16], "10000")],
      [c([20], "10100"), c([31], "11111"), c([32], "100000")],
    ], toBinary),
  ...build("b-sorted-unique", "Sorted unique", "returns the distinct numbers in ascending order.",
    ["sortedUnique6", "uniqueSorted6", "distinctSorted6", "uniqueAscending6", "sortedDistinct6", "uniqueOrdered6"],
    [
      [c([[3, 1, 3, 2]], [1, 2, 3]), c([[]], []), c([[-1, -1, 0]], [-1, 0])],
      [c([[5, 5, 2]], [2, 5]), c([[]], []), c([[1]], [1])],
      [c([[9, 8, 7]], [7, 8, 9]), c([[]], []), c([[0, 0]], [0])],
      [c([[4, 2, 4, 1]], [1, 2, 4]), c([[]], []), c([[3]], [3])],
      [c([[1, 2, 3]], [1, 2, 3]), c([[]], []), c([[2, 2]], [2])],
      [c([[10, 5, 10, 5]], [5, 10]), c([[]], []), c([[-3, -3]], [-3])],
    ], sortedUnique),
  ...build("b-inclusive-sum", "Inclusive sum", "returns the sum of the integers from a to b inclusive; when a is greater than b, returns 0.",
    ["inclusiveSum6", "rangeSum6", "sumBetween6", "sumRange6", "inclusiveTotal6", "rangeTotal6"],
    [
      [c([1, 4], 10), c([5, 5], 5), c([4, 1], 0)],
      [c([2, 3], 5), c([7, 7], 7), c([5, 2], 0)],
      [c([0, 3], 6), c([1, 1], 1), c([3, 0], 0)],
      [c([3, 6], 18), c([2, 2], 2), c([6, 3], 0)],
      [c([10, 12], 33), c([4, 4], 4), c([12, 10], 0)],
      [c([1, 10], 55), c([0, 0], 0), c([10, 1], 0)],
    ], inclusiveSum),
  ...build("b-flatten-one", "Flatten one level", "flattens one level of nested arrays, preserving order.",
    ["flattenOne6", "flattenLevel6", "flattenOnce6", "flattenSingle6", "flattenNested6", "flattenDepth6"],
    [
      [c([[[1, 2], [3]]], [1, 2, 3]), c([[1, 2]], [1, 2]), c([[]], [])],
      [c([[[4], [5, 6]]], [4, 5, 6]), c([[7]], [7]), c([[]], [])],
      [c([[[8, 9]]], [8, 9]), c([[[1], [2]]], [1, 2]), c([[]], [])],
      [c([[[1], [2], [3]]], [1, 2, 3]), c([[4, 5]], [4, 5]), c([[]], [])],
      [c([[[6, 7], [8]]], [6, 7, 8]), c([[9]], [9]), c([[]], [])],
      [c([[[10, 11]]], [10, 11]), c([[12, 13]], [12, 13]), c([[]], [])],
    ], flattenOne),
];
