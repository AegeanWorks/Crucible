// WSP7 transfer pair: 60 target + 60 retention items over families not used in
// WSP5/5b/5c/6. Target families all have an empty/out-of-range edge where the
// natural implementation can return the wrong value. Frozen before scoring.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id,
  label,
  category: id.includes("-a-") ? "code-wsp7-a" : "code-wsp7-b",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 512,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});
const build = (prefix, label, spec, entries, cases, body) => entries.map((entry, i) => code(
  `wsp7-${prefix}-${i}`, `${label} ${i + 1}`, spec, entry, cases[i], body(entry),
));

const countWords = (name) => `function ${name}(text) {
  const words = text.trim().split(/\\s+/).filter(Boolean);
  return words.length;
}`;
const maxValue = (name) => `function ${name}(arr) {
  if (!arr.length) return null;
  let best = arr[0];
  for (const value of arr) if (value > best) best = value;
  return best;
}`;
const minValue = (name) => `function ${name}(arr) {
  if (!arr.length) return null;
  let best = arr[0];
  for (const value of arr) if (value < best) best = value;
  return best;
}`;
const average = (name) => `function ${name}(arr) {
  if (!arr.length) return 0;
  let sum = 0;
  for (const value of arr) sum += value;
  return sum / arr.length;
}`;
const lastCharacter = (name) => `function ${name}(text) {
  return text.length ? text[text.length - 1] : "";
}`;
const longestWord = (name) => `function ${name}(text) {
  const words = text.trim().split(/\\s+/).filter(Boolean);
  if (!words.length) return "";
  let best = words[0];
  for (const word of words) if (word.length > best.length) best = word;
  return best;
}`;
const medianNumber = (name) => `function ${name}(arr) {
  if (!arr.length) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}`;
const rangeValue = (name) => `function ${name}(arr) {
  if (!arr.length) return 0;
  let low = arr[0], high = arr[0];
  for (const value of arr) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  return high - low;
}`;
const nthCharacter = (name) => `function ${name}(text, n) {
  return n >= 0 && n < text.length ? text[n] : "";
}`;
const firstWord = (name) => `function ${name}(text) {
  const words = text.trim().split(/\\s+/).filter(Boolean);
  return words.length ? words[0] : "";
}`;

const sumDigits = (name) => `function ${name}(n) {
  let sum = 0;
  for (const ch of String(n)) sum += Number(ch);
  return sum;
}`;
const countVowels = (name) => `function ${name}(text) {
  let count = 0;
  for (const ch of text.toLowerCase()) if ("aeiou".includes(ch)) count += 1;
  return count;
}`;
const reverseString = (name) => `function ${name}(text) {
  return text.split("").reverse().join("");
}`;
const isPalindrome = (name) => `function ${name}(text) {
  return text === text.split("").reverse().join("");
}`;
const factorial = (name) => `function ${name}(n) {
  let result = 1;
  for (let i = 2; i <= n; i += 1) result *= i;
  return result;
}`;
const fibonacci = (name) => `function ${name}(n) {
  if (n < 2) return n;
  let a = 0, b = 1;
  for (let i = 2; i <= n; i += 1) {
    const next = a + b;
    a = b;
    b = next;
  }
  return b;
}`;
const gcd = (name) => `function ${name}(a, b) {
  while (b) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a;
}`;
const power = (name) => `function ${name}(base, exp) {
  let result = 1;
  for (let i = 0; i < exp; i += 1) result *= base;
  return result;
}`;
const removeVowels = (name) => `function ${name}(text) {
  return [...text].filter((ch) => !"aeiou".includes(ch.toLowerCase())).join("");
}`;
const titleCase = (name) => `function ${name}(text) {
  const words = text.trim().split(/\\s+/).filter(Boolean);
  return words.map((word) => word[0].toUpperCase() + word.slice(1).toLowerCase()).join(" ");
}`;

export const WSP7_A_ITEMS = [
  ...build("a-count-words", "Count words", "returns the number of whitespace-separated words in text; an empty or all-whitespace string returns 0.",
    ["countWords7", "wordTotal7", "countTokens7", "wordTally7", "countSeparated7", "wordsCount7"],
    [
      [c(["one two three"], 3), c([""], 0), c(["   "], 0)],
      [c(["hello"], 1), c([""], 0), c(["a b"], 2)],
      [c(["alpha beta gamma delta"], 4), c(["   "], 0), c(["one"], 1)],
      [c(["a  b"], 2), c([""], 0), c(["x y z"], 3)],
      [c(["  leading"], 1), c(["trailing  "], 1), c([""], 0)],
      [c(["one\ttwo"], 2), c(["a b c d e"], 5), c([""], 0)],
    ], countWords),
  ...build("a-max-value", "Max value", "returns the largest number in arr; an empty array returns null.",
    ["maxValue7", "largestNumber7", "maximumOf7", "maxNumber7", "highestValue7", "greatestValue7"],
    [
      [c([[3, 1, 4, 1, 5]], 5), c([[]], null), c([[-2, -7]], -2)],
      [c([[9]], 9), c([[]], null), c([[2, 2]], 2)],
      [c([[-5, -1, -9]], -1), c([[]], null), c([[0, -3]], 0)],
      [c([[10, 4, 7]], 10), c([[]], null), c([[8]], 8)],
      [c([[1, 2, 3]], 3), c([[]], null), c([[-4, -6]], -4)],
      [c([[0]], 0), c([[]], null), c([[5, 5, 5]], 5)],
    ], maxValue),
  ...build("a-min-value", "Min value", "returns the smallest number in arr; an empty array returns null.",
    ["minValue7", "smallestNumber7", "minimumOf7", "minNumber7", "lowestValue7", "leastValue7"],
    [
      [c([[3, 1, 4]], 1), c([[]], null), c([[-2, -7]], -7)],
      [c([[9]], 9), c([[]], null), c([[2, 2]], 2)],
      [c([[-5, -1, -9]], -9), c([[]], null), c([[0, -3]], -3)],
      [c([[10, 4, 7]], 4), c([[]], null), c([[8]], 8)],
      [c([[1, 2, 3]], 1), c([[]], null), c([[-4, -6]], -6)],
      [c([[0]], 0), c([[]], null), c([[5, 5, 5]], 5)],
    ], minValue),
  ...build("a-average", "Average", "returns the arithmetic mean of arr; an empty array returns 0.",
    ["average7", "meanValue7", "averageOf7", "meanNumber7", "arithmeticMean7", "averageArray7"],
    [
      [c([[1, 2, 3]], 2), c([[]], 0), c([[4, 4]], 4)],
      [c([[2, 4]], 3), c([[]], 0), c([[5]], 5)],
      [c([[0, 10]], 5), c([[]], 0), c([[1, 2]], 1.5)],
      [c([[-2, 2]], 0), c([[]], 0), c([[6, 8]], 7)],
      [c([[10, 20, 30]], 20), c([[]], 0), c([[3, 3, 3]], 3)],
      [c([[1, 1, 1, 1]], 1), c([[]], 0), c([[9, 3]], 6)],
    ], average),
  ...build("a-last-character", "Last character", "returns the last character of text; an empty string returns an empty string.",
    ["lastCharacter7", "finalChar7", "lastChar7", "endingChar7", "lastLetter7", "finalCharacter7"],
    [
      [c(["abc"], "c"), c([""], ""), c(["x"], "x")],
      [c(["hello"], "o"), c([""], ""), c(["a b"], "b")],
      [c(["123"], "3"), c([""], ""), c(["z"], "z")],
      [c(["line"], "e"), c([""], ""), c(["Q"], "Q")],
      [c(["space "], " "), c([""], ""), c(["ok"], "k")],
      [c(["end."], "."), c([""], ""), c(["7"], "7")],
    ], lastCharacter),
  ...build("a-longest-word", "Longest word", "returns the longest whitespace-separated word in text, choosing the first on a tie; an empty or all-whitespace string returns an empty string.",
    ["longestWord7", "biggestWord7", "longestToken7", "largestWord7", "longestTerm7", "maxWord7"],
    [
      [c(["the quick brown fox"], "quick"), c([""], ""), c(["one"], "one")],
      [c(["a bb ccc"], "ccc"), c(["   "], ""), c(["hi there"], "there")],
      [c(["alpha beta"], "alpha"), c([""], ""), c(["x y"], "x")],
      [c(["javascript is fun"], "javascript"), c(["   "], ""), c(["go"], "go")],
      [c(["red green blue"], "green"), c([""], ""), c(["aa b"], "aa")],
      [c(["sun moon"], "moon"), c(["  "], ""), c(["test"], "test")],
    ], longestWord),
  ...build("a-median-number", "Median", "returns the median of the numbers in arr, averaging the two middle values for an even count; an empty array returns null.",
    ["medianNumber7", "medianValue7", "middleValue7", "medianOf7", "middleNumber7", "medianArray7"],
    [
      [c([[3, 1, 2]], 2), c([[]], null), c([[5]], 5)],
      [c([[1, 3, 2, 4]], 2.5), c([[]], null), c([[7, 7]], 7)],
      [c([[10, 2, 8]], 8), c([[]], null), c([[1, 2, 100]], 2)],
      [c([[-1, 0, 1]], 0), c([[]], null), c([[4, 6]], 5)],
      [c([[9, 1, 5, 3, 7]], 5), c([[]], null), c([[2]], 2)],
      [c([[2, 4, 6, 8]], 5), c([[]], null), c([[1, 1]], 1)],
    ], medianNumber),
  ...build("a-range-value", "Range", "returns the difference between the largest and smallest numbers in arr; an empty array returns 0.",
    ["rangeValue7", "valueRange7", "spanValue7", "rangeOf7", "spreadValue7", "rangeNumber7"],
    [
      [c([[1, 5, 3]], 4), c([[]], 0), c([[7]], 0)],
      [c([[-2, 2]], 4), c([[]], 0), c([[10, 4]], 6)],
      [c([[0, 0]], 0), c([[]], 0), c([[3, 9, 1]], 8)],
      [c([[-5, -1]], 4), c([[]], 0), c([[2, 2]], 0)],
      [c([[100, 1]], 99), c([[]], 0), c([[6, 6, 6]], 0)],
      [c([[4, 8]], 4), c([[]], 0), c([[-3, 7]], 10)],
    ], rangeValue),
  ...build("a-nth-character", "Nth character", "returns the character at zero-based index n; an empty string or an index outside the string returns an empty string.",
    ["nthCharacter7", "charAt7", "characterAt7", "charIndex7", "nthChar7", "indexChar7"],
    [
      [c(["abc", 1], "b"), c(["", 0], ""), c(["abc", 3], "")],
      [c(["hello", 0], "h"), c(["hello", 4], "o"), c(["hello", 5], "")],
      [c(["x", 0], "x"), c(["x", 1], ""), c(["", 2], "")],
      [c(["test", 2], "s"), c(["test", -1], ""), c(["test", 10], "")],
      [c(["a b", 1], " "), c(["a b", 2], "b"), c(["a b", 3], "")],
      [c(["12345", 4], "5"), c(["12345", 5], ""), c(["", 0], "")],
    ], nthCharacter),
  ...build("a-first-word", "First word", "returns the first whitespace-separated word in text; an empty or all-whitespace string returns an empty string.",
    ["firstWord7", "leadingWord7", "firstToken7", "wordStart7", "firstTerm7", "initialWord7"],
    [
      [c(["hello world"], "hello"), c([""], ""), c(["   "], "")],
      [c(["one"], "one"), c(["  leading"], "leading"), c(["trailing  "], "trailing")],
      [c(["a b c"], "a"), c(["  x  y "], "x"), c([""], "")],
      [c(["first second"], "first"), c(["\t tab"], "tab"), c(["   "], "")],
      [c(["sun"], "sun"), c(["moon star"], "moon"), c([""], "")],
      [c(["alpha beta"], "alpha"), c(["  gamma"], "gamma"), c(["   "], "")],
    ], firstWord),
];

export const WSP7_B_ITEMS = [
  ...build("b-sum-digits", "Sum digits", "returns the sum of the decimal digits of a non-negative integer n; 0 returns 0.",
    ["sumDigits7", "digitTotal7", "digitSum7", "sumOfDigits7", "digitAdd7", "addDigits7"],
    [
      [c([123], 6), c([0], 0), c([999], 27)],
      [c([10], 1), c([5], 5), c([1000], 1)],
      [c([42], 6), c([7], 7), c([2026], 10)],
      [c([111], 3), c([90], 9), c([12345], 15)],
      [c([8], 8), c([0], 0), c([555], 15)],
      [c([19], 10), c([100], 1), c([444], 12)],
    ], sumDigits),
  ...build("b-count-vowels", "Count vowels", "returns how many vowels (a, e, i, o, u, case-insensitive) text contains; an empty string returns 0.",
    ["countVowels7", "vowelCount7", "countVowelLetters7", "vowelTotal7", "numberOfVowels7", "tallyVowels7"],
    [
      [c(["hello"], 2), c([""], 0), c(["AEIOU"], 5)],
      [c(["xyz"], 0), c(["apple"], 2), c(["why"], 0)],
      [c(["abc"], 1), c(["education"], 5), c([""], 0)],
      [c(["rhythm"], 0), c(["AeI"], 3), c(["sky"], 0)],
      [c(["banana"], 3), c(["zzz"], 0), c(["oo"], 2)],
      [c(["orange"], 3), c(["umbrella"], 3), c([""], 0)],
    ], countVowels),
  ...build("b-reverse-string", "Reverse string", "returns text with its characters in reverse order; an empty string returns an empty string.",
    ["reverseString7", "reverseText7", "invertString7", "stringReverse7", "flipString7", "backwards7"],
    [
      [c(["abc"], "cba"), c([""], ""), c(["a"], "a")],
      [c(["hello"], "olleh"), c(["ab"], "ba"), c([""], "")],
      [c(["123"], "321"), c(["x y"], "y x"), c(["z"], "z")],
      [c(["level"], "level"), c(["ab cd"], "dc ba"), c([""], "")],
      [c(["Q"], "Q"), c(["test"], "tset"), c(["  "], "  ")],
      [c(["moon"], "noom"), c([""], ""), c(["ab"], "ba")],
    ], reverseString),
  ...build("b-is-palindrome", "Palindrome", "returns true when text reads the same forwards and backwards, comparing characters exactly (case-sensitive); an empty string returns true.",
    ["isPalindrome7", "palindromeCheck7", "readsSame7", "palindrome7", "sameBackwards7", "isMirror7"],
    [
      [c(["level"], true), c([""], true), c(["abc"], false)],
      [c(["abba"], true), c(["a"], true), c(["ab"], false)],
      [c(["racecar"], true), c(["hello"], false), c([""], true)],
      [c(["1221"], true), c(["123"], false), c(["x"], true)],
      [c(["madam"], true), c(["Madam"], false), c([""], true)],
      [c(["noon"], true), c(["moon"], false), c(["aa"], true)],
    ], isPalindrome),
  ...build("b-factorial", "Factorial", "returns the factorial of a non-negative integer n; 0 and 1 return 1.",
    ["factorial7", "fact7", "factorialOf7", "nFactorial7", "computeFactorial7", "factValue7"],
    [
      [c([0], 1), c([1], 1), c([5], 120)],
      [c([2], 2), c([3], 6), c([4], 24)],
      [c([6], 720), c([0], 1), c([2], 2)],
      [c([7], 5040), c([1], 1), c([3], 6)],
      [c([8], 40320), c([4], 24), c([0], 1)],
      [c([9], 362880), c([5], 120), c([1], 1)],
    ], factorial),
  ...build("b-fibonacci", "Fibonacci", "returns the nth Fibonacci number with F(0)=0 and F(1)=1.",
    ["fibonacci7", "fib7", "fibonacciNumber7", "nthFibonacci7", "computeFibonacci7", "fibValue7"],
    [
      [c([0], 0), c([1], 1), c([10], 55)],
      [c([2], 1), c([3], 2), c([7], 13)],
      [c([5], 5), c([6], 8), c([0], 0)],
      [c([8], 21), c([9], 34), c([1], 1)],
      [c([4], 3), c([12], 144), c([2], 1)],
      [c([11], 89), c([13], 233), c([0], 0)],
    ], fibonacci),
  ...build("b-gcd", "GCD", "returns the greatest common divisor of non-negative integers a and b; gcd(0, 0) returns 0.",
    ["gcd7", "greatestCommonDivisor7", "commonDivisor7", "gcdOf7", "greatestDivisor7", "gcdValue7"],
    [
      [c([12, 8], 4), c([0, 0], 0), c([7, 7], 7)],
      [c([18, 24], 6), c([5, 0], 5), c([0, 9], 9)],
      [c([100, 75], 25), c([1, 1], 1), c([8, 12], 4)],
      [c([17, 5], 1), c([30, 45], 15), c([0, 1], 1)],
      [c([14, 21], 7), c([9, 6], 3), c([2, 2], 2)],
      [c([48, 18], 6), c([0, 5], 5), c([11, 22], 11)],
    ], gcd),
  ...build("b-power", "Power", "returns base raised to the non-negative integer exponent exp; exp 0 returns 1.",
    ["power7", "powerOf7", "raisePower7", "powValue7", "exponentiate7", "pow7"],
    [
      [c([2, 3], 8), c([5, 0], 1), c([10, 1], 10)],
      [c([3, 2], 9), c([2, 0], 1), c([7, 2], 49)],
      [c([4, 3], 64), c([1, 100], 1), c([0, 0], 1)],
      [c([2, 10], 1024), c([9, 1], 9), c([6, 2], 36)],
      [c([3, 4], 81), c([0, 5], 0), c([5, 2], 25)],
      [c([2, 8], 256), c([11, 0], 1), c([4, 2], 16)],
    ], power),
  ...build("b-remove-vowels", "Remove vowels", "removes every vowel (a, e, i, o, u, case-insensitive) from text and preserves all other characters; an empty string returns an empty string.",
    ["removeVowels7", "stripVowels7", "vowelRemove7", "withoutVowels7", "deleteVowels7", "dropVowels7"],
    [
      [c(["hello"], "hll"), c([""], ""), c(["AEIOU"], "")],
      [c(["xyz"], "xyz"), c(["apple"], "ppl"), c(["why"], "why")],
      [c(["banana"], "bnn"), c(["education"], "dctn"), c([""], "")],
      [c(["rhythm"], "rhythm"), c(["AeI"], ""), c(["sky"], "sky")],
      [c(["orange"], "rng"), c(["umbrella"], "mbrll"), c([""], "")],
      [c(["queue"], "q"), c(["book"], "bk"), c(["aa"], "")],
    ], removeVowels),
  ...build("b-title-case", "Title case", "capitalizes the first letter of each whitespace-separated word and lowercases the rest, joining words with a single space; an empty or all-whitespace string returns an empty string.",
    ["titleCase7", "titleWords7", "capitalizeWords7", "headlineCase7", "titleText7", "wordTitle7"],
    [
      [c(["hello world"], "Hello World"), c([""], ""), c(["  one   two "], "One Two")],
      [c(["java script"], "Java Script"), c(["A"], "A"), c(["   "], "")],
      [c(["the quick fox"], "The Quick Fox"), c(["mIxEd"], "Mixed"), c([""], "")],
      [c(["a b c"], "A B C"), c(["  x  "], "X"), c(["one"], "One")],
      [c(["hello"], "Hello"), c(["TEST CASE"], "Test Case"), c([""], "")],
      [c(["open ai"], "Open Ai"), c(["  beta"], "Beta"), c(["   "], "")],
    ], titleCase),
];
