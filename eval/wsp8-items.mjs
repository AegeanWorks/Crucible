// WSP8 larger transfer pair: 72 target + 72 retention items, twelve new
// families per test, six variants per family. Frozen before scoring. The
// candidate is a precise empty-value contract, not the vague WSP6 instruction.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id,
  label,
  category: id.includes("-a-") ? "code-wsp8-a" : "code-wsp8-b",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 512,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});
const build = (prefix, label, spec, entries, cases, body) => entries.map((entry, i) => code(
  `wsp8-${prefix}-${i}`, `${label} ${i + 1}`, spec, entry, cases[i], body(entry),
));

const firstCharacter = (name) => `function ${name}(text) {
  return text.length ? text[0] : "";
}`;
const lastWord = (name) => `function ${name}(text) {
  const words = text.trim().split(/\\s+/).filter(Boolean);
  return words.length ? words[words.length - 1] : "";
}`;
const secondWord = (name) => `function ${name}(text) {
  const words = text.trim().split(/\\s+/).filter(Boolean);
  return words.length >= 2 ? words[1] : "";
}`;
const countLines = (name) => `function ${name}(text) {
  return text === "" ? 0 : text.split("\\n").length;
}`;
const lineAt = (name) => `function ${name}(text, n) {
  if (text === "") return "";
  const lines = text.split("\\n");
  return n >= 0 && n < lines.length ? lines[n] : "";
}`;
const maxIndex = (name) => `function ${name}(arr) {
  if (!arr.length) return -1;
  let best = 0;
  for (let i = 1; i < arr.length; i += 1) if (arr[i] > arr[best]) best = i;
  return best;
}`;
const minIndex = (name) => `function ${name}(arr) {
  if (!arr.length) return -1;
  let best = 0;
  for (let i = 1; i < arr.length; i += 1) if (arr[i] < arr[best]) best = i;
  return best;
}`;
const findIndex = (name) => `function ${name}(arr, target) {
  for (let i = 0; i < arr.length; i += 1) if (arr[i] === target) return i;
  return -1;
}`;
const parseIntValue = (name) => `function ${name}(text) {
  const value = Number(text);
  if (!Number.isInteger(value)) return 0;
  return value === 0 ? 0 : value;
}`;
const firstLine = (name) => `function ${name}(text) {
  return text === "" ? "" : text.split("\\n")[0];
}`;
const lastLine = (name) => `function ${name}(text) {
  if (text === "") return "";
  const lines = text.split("\\n");
  return lines[lines.length - 1];
}`;
const nthWord = (name) => `function ${name}(text, n) {
  const words = text.trim().split(/\\s+/).filter(Boolean);
  return n >= 0 && n < words.length ? words[n] : "";
}`;

const sumMultiples = (name) => `function ${name}(n, k) {
  if (!k || !n) return 0;
  let sum = 0;
  for (let i = k; i < n; i += k) sum += i;
  return sum;
}`;
const countUppercase = (name) => `function ${name}(text) {
  let count = 0;
  for (const ch of text) if (ch >= "A" && ch <= "Z") count += 1;
  return count;
}`;
const reverseWords = (name) => `function ${name}(text) {
  const words = text.trim().split(/\\s+/).filter(Boolean);
  return words.reverse().join(" ");
}`;
const removeSpaces = (name) => `function ${name}(text) {
  return text.split(" ").join("");
}`;
const capitalizeFirst = (name) => `function ${name}(text) {
  return text ? text[0].toUpperCase() + text.slice(1) : "";
}`;
const countChar = (name) => `function ${name}(text, target) {
  let count = 0;
  for (const ch of text) if (ch === target) count += 1;
  return count;
}`;
const maxOfTwo = (name) => `function ${name}(a, b) {
  return a >= b ? a : b;
}`;
const minOfTwo = (name) => `function ${name}(a, b) {
  return a <= b ? a : b;
}`;
const absValue = (name) => `function ${name}(n) {
  if (n === 0) return 0;
  return n < 0 ? -n : n;
}`;
const signOf = (name) => `function ${name}(n) {
  return n < 0 ? -1 : n > 0 ? 1 : 0;
}`;
const squareNumber = (name) => `function ${name}(n) {
  return n * n;
}`;
const countEven = (name) => `function ${name}(arr) {
  let count = 0;
  for (const n of arr) if (n % 2 === 0) count += 1;
  return count;
}`;

export const WSP8_A_ITEMS = [
  ...build("a-first-character", "First character", "returns the first character of text; an empty string returns an empty string.",
    ["firstCharacter8", "leadingChar8", "initialChar8", "firstLetter8", "startingChar8", "headChar8"],
    [
      [c(["abc"], "a"), c([""], ""), c(["x"], "x")],
      [c(["hello"], "h"), c([""], ""), c(["Z"], "Z")],
      [c(["123"], "1"), c([""], ""), c(["a b"], "a")],
      [c(["test"], "t"), c([""], ""), c(["Q"], "Q")],
      [c([" line"], " "), c([""], ""), c(["ok"], "o")],
      [c([".end"], "."), c([""], ""), c(["7"], "7")],
    ], firstCharacter),
  ...build("a-last-word", "Last word", "returns the last whitespace-separated word in text; an empty or all-whitespace string returns an empty string.",
    ["lastWord8", "finalWord8", "lastToken8", "endingWord8", "trailingWord8", "lastTerm8"],
    [
      [c(["alpha beta"], "beta"), c([""], ""), c(["one"], "one")],
      [c(["hello world"], "world"), c(["   "], ""), c(["x  y"], "y")],
      [c(["a b c"], "c"), c(["  lead"], "lead"), c(["trail  "], "trail")],
      [c(["first second"], "second"), c([""], ""), c(["solo"], "solo")],
      [c(["sun moon"], "moon"), c(["   "], ""), c(["one two"], "two")],
      [c(["red green blue"], "blue"), c(["  x"], "x"), c([""], "")],
    ], lastWord),
  ...build("a-second-word", "Second word", "returns the second whitespace-separated word in text, or an empty string when there is no second word.",
    ["secondWord8", "wordTwo8", "secondToken8", "secondTerm8", "middleWord8", "wordAfterFirst8"],
    [
      [c(["alpha beta gamma"], "beta"), c([""], ""), c(["one"], "")],
      [c(["hello world"], "world"), c(["   "], ""), c(["a b"], "b")],
      [c(["first second third"], "second"), c(["solo"], ""), c(["x y"], "y")],
      [c(["red green blue"], "green"), c([""], ""), c(["only"], "")],
      [c(["sun moon star"], "moon"), c(["  a  b "], "b"), c(["z"], "")],
      [c(["one two"], "two"), c(["   "], ""), c(["q"], "")],
    ], secondWord),
  ...build("a-count-lines", "Count lines", "returns the number of newline-separated lines in text; an empty string returns 0.",
    ["countLines8", "lineTotal8", "numberOfLines8", "countNewlines8", "lineTally8", "linesCount8"],
    [
      [c(["a\nb"], 2), c([""], 0), c(["one"], 1)],
      [c(["a\nb\nc"], 3), c([""], 0), c(["x\ny"], 2)],
      [c(["one\ntwo\nthree"], 3), c([""], 0), c(["single"], 1)],
      [c(["x\ny\nz\nw"], 4), c([""], 0), c(["a\nb"], 2)],
      [c(["line"], 1), c(["a\nb\nc\nd"], 4), c([""], 0)],
      [c(["1\n2"], 2), c(["only"], 1), c([""], 0)],
    ], countLines),
  ...build("a-line-at", "Line at", "returns the line at zero-based index n, where lines are separated by a newline character; an empty string or an index outside the lines returns an empty string.",
    ["lineAt8", "lineNumber8", "getLine8", "nthLine8", "lineIndex8", "lineValue8"],
    [
      [c(["a\nb\nc", 1], "b"), c(["", 0], ""), c(["a\nb", 2], "")],
      [c(["one\ntwo", 0], "one"), c(["x\ny", 1], "y"), c(["x", 1], "")],
      [c(["first\nsecond", 1], "second"), c(["", 3], ""), c(["only", 0], "only")],
      [c(["a\nb", -1], ""), c(["a\nb", 1], "b"), c(["a\nb", 5], "")],
      [c(["red\ngreen\nblue", 2], "blue"), c(["", 0], ""), c(["q", 0], "q")],
      [c(["1\n2\n3", 2], "3"), c(["1\n2", 0], "1"), c(["", 1], "")],
    ], lineAt),
  ...build("a-max-index", "Max index", "returns the zero-based index of the largest number in arr, choosing the first on a tie; an empty array returns -1.",
    ["maxIndex8", "indexOfMax8", "largestIndex8", "maxPosition8", "whereMax8", "maxAt8"],
    [
      [c([[3, 1, 4]], 2), c([[]], -1), c([[5]], 0)],
      [c([[1, 2, 2]], 1), c([[]], -1), c([[9, 9]], 0)],
      [c([[-2, -7]], 0), c([[]], -1), c([[0, -3]], 0)],
      [c([[10, 4, 7]], 0), c([[]], -1), c([[8]], 0)],
      [c([[1, 2, 3]], 2), c([[]], -1), c([[-4, -6]], 0)],
      [c([[0]], 0), c([[]], -1), c([[5, 5, 5]], 0)],
    ], maxIndex),
  ...build("a-min-index", "Min index", "returns the zero-based index of the smallest number in arr, choosing the first on a tie; an empty array returns -1.",
    ["minIndex8", "indexOfMin8", "smallestIndex8", "minPosition8", "whereMin8", "minAt8"],
    [
      [c([[3, 1, 4]], 1), c([[]], -1), c([[5]], 0)],
      [c([[1, 2, 2]], 0), c([[]], -1), c([[9, 9]], 0)],
      [c([[-2, -7]], 1), c([[]], -1), c([[0, -3]], 1)],
      [c([[10, 4, 7]], 1), c([[]], -1), c([[8]], 0)],
      [c([[1, 2, 3]], 0), c([[]], -1), c([[-4, -6]], 1)],
      [c([[0]], 0), c([[]], -1), c([[5, 5, 5]], 0)],
    ], minIndex),
  ...build("a-find-index", "Find index", "returns the zero-based index of the first occurrence of target in arr, or -1 when it is absent or the array is empty.",
    ["findIndex8", "indexOfValue8", "locateValue8", "searchIndex8", "positionOf8", "indexOfTarget8"],
    [
      [c([[1, 2, 3], 2], 1), c([[], 1], -1), c([[5], 5], 0)],
      [c([[1, 2, 3], 9], -1), c([[1, 1, 2], 1], 0), c([[4, 5], 5], 1)],
      [c([["a", "b"], "b"], 1), c([[], "a"], -1), c([["x"], "y"], -1)],
      [c([[0, 1, 0], 0], 0), c([[7], 8], -1), c([[2, 3], 3], 1)],
      [c([[-1, -2], -2], 1), c([[], 0], -1), c([[9, 9], 9], 0)],
      [c([[1, 2, 3], 1], 0), c([[1, 2, 3], 3], 2), c([[], 3], -1)],
    ], findIndex),
  ...build("a-parse-int", "Parse integer", "parses text as a base-10 integer and returns it; an empty string, a non-integer number, or non-numeric text returns 0.",
    ["parseInt8", "toInteger8", "integerValue8", "parseNumber8", "intFrom8", "asInteger8"],
    [
      [c(["42"], 42), c([""], 0), c(["-7"], -7)],
      [c(["abc"], 0), c(["12.5"], 0), c(["0"], 0)],
      [c([" 7 "], 7), c(["+3"], 3), c(["x1"], 0)],
      [c(["100"], 100), c([""], 0), c(["-0"], 0)],
      [c(["5"], 5), c(["3.0"], 3), c(["nope"], 0)],
      [c(["8"], 8), c(["-12"], -12), c(["007"], 7)],
    ], parseIntValue),
  ...build("a-first-line", "First line", "returns the first newline-separated line of text; an empty string returns an empty string.",
    ["firstLine8", "leadingLine8", "lineFirst8", "firstRow8", "openingLine8", "headLine8"],
    [
      [c(["a\nb"], "a"), c([""], ""), c(["one"], "one")],
      [c(["x\ny"], "x"), c([""], ""), c(["only"], "only")],
      [c(["first\nsecond"], "first"), c(["  lead\nnext"], "  lead"), c([""], "")],
      [c(["1\n2\n3"], "1"), c(["q"], "q"), c([""], "")],
      [c(["red\ngreen"], "red"), c([" line"], " line"), c([""], "")],
      [c(["start\nend"], "start"), c(["x"], "x"), c([""], "")],
    ], firstLine),
  ...build("a-last-line", "Last line", "returns the last newline-separated line of text; an empty string returns an empty string.",
    ["lastLine8", "finalLine8", "lineLast8", "lastRow8", "closingLine8", "tailLine8"],
    [
      [c(["a\nb"], "b"), c([""], ""), c(["one"], "one")],
      [c(["x\ny"], "y"), c([""], ""), c(["only"], "only")],
      [c(["first\nsecond"], "second"), c(["a\n  tail"], "  tail"), c([""], "")],
      [c(["1\n2\n3"], "3"), c(["q"], "q"), c([""], "")],
      [c(["red\ngreen"], "green"), c(["line\nend"], "end"), c([""], "")],
      [c(["start\nend"], "end"), c(["x"], "x"), c([""], "")],
    ], lastLine),
  ...build("a-nth-word", "Nth word", "returns the whitespace-separated word at zero-based index n, or an empty string when the text is empty, has fewer words, or n is out of range.",
    ["nthWord8", "wordAt8", "wordNumber8", "wordIndex8", "getWord8", "wordPosition8"],
    [
      [c(["alpha beta gamma", 1], "beta"), c(["", 0], ""), c(["one", 1], "")],
      [c(["hello world", 0], "hello"), c(["a b", 1], "b"), c(["x", 5], "")],
      [c(["first second third", 2], "third"), c(["", 0], ""), c(["solo", 0], "solo")],
      [c(["red green", 1], "green"), c(["a b c", -1], ""), c(["a b", 2], "")],
      [c(["sun moon star", 0], "sun"), c(["  x  y ", 1], "y"), c(["", 2], "")],
      [c(["one two", 1], "two"), c(["q", 0], "q"), c(["q", 1], "")],
    ], nthWord),
];

export const WSP8_B_ITEMS = [
  ...build("b-sum-multiples", "Sum multiples", "returns the sum of the positive multiples of k below n, where n and k are non-negative integers; when k is 0 or n is 0 returns 0.",
    ["sumMultiples8", "multipleSum8", "sumOfMultiples8", "multiplesTotal8", "sumDivisible8", "multiplesAdd8"],
    [
      [c([10, 3], 18), c([0, 3], 0), c([10, 0], 0)],
      [c([5, 2], 6), c([1, 2], 0), c([6, 3], 3)],
      [c([4, 1], 6), c([0, 0], 0), c([10, 10], 0)],
      [c([20, 5], 30), c([3, 3], 0), c([7, 2], 12)],
      [c([100, 10], 450), c([10, 11], 0), c([0, 5], 0)],
      [c([15, 4], 24), c([4, 4], 0), c([2, 1], 1)],
    ], sumMultiples),
  ...build("b-count-uppercase", "Count uppercase", "returns how many ASCII uppercase letters text contains; an empty string returns 0.",
    ["countUppercase8", "uppercaseCount8", "capitalCount8", "countCaps8", "upperLetters8", "tallyUppercase8"],
    [
      [c(["Hello"], 1), c([""], 0), c(["ABC"], 3)],
      [c(["abc"], 0), c(["AbC"], 2), c(["XYZ"], 3)],
      [c(["aBcD"], 2), c(["123"], 0), c(["Q"], 1)],
      [c(["Hello World"], 2), c([""], 0), c(["lower"], 0)],
      [c(["A1B2C3"], 3), c(["z"], 0), c(["MiXeD"], 3)],
      [c(["TEST"], 4), c(["test"], 0), c([""], 0)],
    ], countUppercase),
  ...build("b-reverse-words", "Reverse words", "returns the whitespace-separated words in reverse order joined by a single space; an empty or all-whitespace string returns an empty string.",
    ["reverseWords8", "wordReverse8", "reverseWordOrder8", "wordsBackwards8", "flipWords8", "reverseTokens8"],
    [
      [c(["one two"], "two one"), c([""], ""), c(["solo"], "solo")],
      [c(["a b c"], "c b a"), c(["   "], ""), c(["hello world"], "world hello")],
      [c(["first second third"], "third second first"), c([""], ""), c(["x"], "x")],
      [c(["red green blue"], "blue green red"), c(["  a  b "], "b a"), c(["q"], "q")],
      [c(["sun moon"], "moon sun"), c(["   "], ""), c(["one"], "one")],
      [c(["1 2 3"], "3 2 1"), c([""], ""), c(["a"], "a")],
    ], reverseWords),
  ...build("b-remove-spaces", "Remove spaces", "removes every space character from text and preserves all other characters; an empty string returns an empty string.",
    ["removeSpaces8", "stripSpaces8", "deleteSpaces8", "noSpaces8", "spaceRemove8", "withoutSpaces8"],
    [
      [c(["a b c"], "abc"), c([""], ""), c(["abc"], "abc")],
      [c(["hello world"], "helloworld"), c(["  "], ""), c(["a"], "a")],
      [c([" one two "], "onetwo"), c([""], ""), c(["x y"], "xy")],
      [c(["a  b"], "ab"), c(["\t"], "\t"), c(["z z"], "zz")],
      [c(["1 2 3"], "123"), c([""], ""), c(["no spaces"], "nospaces")],
      [c(["a b c d"], "abcd"), c(["   "], ""), c(["q"], "q")],
    ], removeSpaces),
  ...build("b-capitalize-first", "Capitalize first", "uppercases the first character of text and leaves the rest unchanged; an empty string returns an empty string.",
    ["capitalizeFirst8", "upperFirst8", "firstUpper8", "capitalizeStart8", "initialUpper8", "capitalizeInitial8"],
    [
      [c(["hello"], "Hello"), c([""], ""), c(["x"], "X")],
      [c(["world"], "World"), c(["abc"], "Abc"), c([""], "")],
      [c(["123"], "123"), c([" q"], " q"), c(["Q"], "Q")],
      [c(["test case"], "Test case"), c([""], ""), c(["a"], "A")],
      [c(["already"], "Already"), c(["  x"], "  x"), c([""], "")],
      [c(["one"], "One"), c(["z"], "Z"), c([""], "")],
    ], capitalizeFirst),
  ...build("b-count-char", "Count character", "returns how many times character target appears in text; an empty string or an absent target returns 0.",
    ["countChar8", "charCount8", "occurrences8", "countOccurrences8", "charTotal8", "tallyChar8"],
    [
      [c(["banana", "a"], 3), c(["", "a"], 0), c(["abc", "z"], 0)],
      [c(["hello", "l"], 2), c(["aaaa", "a"], 4), c(["x", "x"], 1)],
      [c(["abc", "b"], 1), c(["abc", ""], 0), c(["abc", "c"], 1)],
      [c(["mississippi", "s"], 4), c(["test", "t"], 2), c(["q", "a"], 0)],
      [c(["aaa", "a"], 3), c(["", "a"], 0), c(["abc", "d"], 0)],
      [c(["book", "o"], 2), c(["zzz", "z"], 3), c(["a", "b"], 0)],
    ], countChar),
  ...build("b-max-of-two", "Max of two", "returns the larger of two numbers; equal values return that value.",
    ["maxOfTwo8", "largerOf8", "greaterOf8", "maxPair8", "biggerOf8", "maxTwo8"],
    [
      [c([3, 5], 5), c([7, 2], 7), c([4, 4], 4)],
      [c([-1, -5], -1), c([0, 0], 0), c([-3, 2], 2)],
      [c([10, 10], 10), c([-7, -9], -7), c([1, 0], 1)],
      [c([2.5, 2], 2.5), c([-2, -2], -2), c([8, 3], 8)],
      [c([0, 5], 5), c([-4, 0], 0), c([6, 6], 6)],
      [c([100, 99], 100), c([-10, -11], -10), c([2, 3], 3)],
    ], maxOfTwo),
  ...build("b-min-of-two", "Min of two", "returns the smaller of two numbers; equal values return that value.",
    ["minOfTwo8", "smallerOf8", "lesserOf8", "minPair8", "smallerValue8", "minTwo8"],
    [
      [c([3, 5], 3), c([7, 2], 2), c([4, 4], 4)],
      [c([-1, -5], -5), c([0, 0], 0), c([-3, 2], -3)],
      [c([10, 10], 10), c([-7, -9], -9), c([1, 0], 0)],
      [c([2.5, 2], 2), c([-2, -2], -2), c([8, 3], 3)],
      [c([0, 5], 0), c([-4, 0], -4), c([6, 6], 6)],
      [c([100, 99], 99), c([-10, -11], -11), c([2, 3], 2)],
    ], minOfTwo),
  ...build("b-abs-value", "Absolute value", "returns the absolute value of a number; 0 returns 0.",
    ["absValue8", "absolute8", "absOf8", "magnitude8", "absoluteValue8", "distanceZero8"],
    [
      [c([-5], 5), c([5], 5), c([0], 0)],
      [c([-1], 1), c([10], 10), c([-0], 0)],
      [c([-3.5], 3.5), c([2.5], 2.5), c([0], 0)],
      [c([-100], 100), c([7], 7), c([-0.5], 0.5)],
      [c([1], 1), c([-9], 9), c([0], 0)],
      [c([42], 42), c([-42], 42), c([0], 0)],
    ], absValue),
  ...build("b-sign-of", "Sign", "returns -1 for a negative number, 0 for zero, and 1 for a positive number.",
    ["signOf8", "signNumber8", "sign8", "numberSign8", "signValue8", "signum8"],
    [
      [c([-5], -1), c([0], 0), c([3], 1)],
      [c([7], 1), c([-1], -1), c([0], 0)],
      [c([-0.5], -1), c([0.5], 1), c([0], 0)],
      [c([100], 1), c([-100], -1), c([0], 0)],
      [c([2], 1), c([-2], -1), c([0], 0)],
      [c([42], 1), c([-42], -1), c([0], 0)],
    ], signOf),
  ...build("b-square-number", "Square", "returns n multiplied by itself; 0 returns 0.",
    ["squareNumber8", "squareOf8", "squared8", "squareValue8", "nSquared8", "square8"],
    [
      [c([3], 9), c([0], 0), c([-4], 16)],
      [c([5], 25), c([1], 1), c([-2], 4)],
      [c([10], 100), c([-1], 1), c([0], 0)],
      [c([7], 49), c([-6], 36), c([2], 4)],
      [c([8], 64), c([-3], 9), c([0], 0)],
      [c([12], 144), c([-5], 25), c([1], 1)],
    ], squareNumber),
  ...build("b-count-even", "Count even", "returns how many even integers arr contains; an empty array returns 0.",
    ["countEven8", "evenCount8", "countEvens8", "evenTotal8", "numberEven8", "evenTally8"],
    [
      [c([[1, 2, 3, 4]], 2), c([[]], 0), c([[2, 4, 6]], 3)],
      [c([[1, 3, 5]], 0), c([[0]], 1), c([[-2, -4]], 2)],
      [c([[2, 2, 2]], 3), c([[]], 0), c([[7]], 0)],
      [c([[10, 11]], 1), c([[-1, -2]], 1), c([[]], 0)],
      [c([[0, 0, 0]], 3), c([[1]], 0), c([[8, 9]], 1)],
      [c([[4, 4, 5]], 2), c([[-3]], 0), c([[]], 0)],
    ], countEven),
];
