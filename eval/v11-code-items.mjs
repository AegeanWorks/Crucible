// Fresh v11 out-of-family code holdout for run-11. Twenty short standalone
// items over ten new families not used by v10, the run-8/9/10 curriculum, the
// run-10 corpus, suite v17, train2, the corpus, v3-v10, or WSP5-8. Frozen
// before scoring.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v11-${id}`,
  label,
  category: "code-v11",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const V11_CODE_ITEMS = [
  code("max-profit", "Max profit", "returns the largest profit from one buy followed by one later sell in prices; fewer than two prices return 0.", "maxProfit",
    [c([[7, 1, 5, 3, 6, 4]], 5), c([[]], 0), c([[7, 6, 4, 3, 1]], 0)],
    `function maxProfit(prices) {
  if (prices.length < 2) return 0;
  let low = prices[0], best = 0;
  for (const price of prices) {
    if (price < low) low = price;
    else if (price - low > best) best = price - low;
  }
  return best;
}`),
  code("best-profit", "Best profit", "returns the best one-buy one-sell profit; fewer than two prices return 0.", "bestProfit",
    [c([[1, 2]], 1), c([[2, 4, 1]], 2), c([[3, 3]], 0)],
    `function bestProfit(prices) {
  if (prices.length < 2) return 0;
  let low = prices[0], best = 0;
  for (const price of prices) {
    if (price < low) low = price;
    else if (price - low > best) best = price - low;
  }
  return best;
}`),
  code("gas-station", "Gas station", "returns the starting station index for a circuit when the total gas covers the total cost, or -1; empty arrays return -1.", "gasStation",
    [c([[1, 2, 3, 4, 5], [3, 4, 5, 1, 2]], 3), c([[2, 3, 4], [3, 4, 3]], -1), c([[], []], -1)],
    `function gasStation(gas, cost) {
  let total = 0, tank = 0, start = 0;
  for (let i = 0; i < gas.length; i += 1) {
    const delta = gas[i] - cost[i];
    total += delta;
    tank += delta;
    if (tank < 0) { start = i + 1; tank = 0; }
  }
  return gas.length && total >= 0 ? start : -1;
}`),
  code("station-start", "Station start", "returns the gas-station starting index or -1; empty returns -1.", "stationStart",
    [c([[1], [1]], 0), c([[1, 2], [2, 1]], 1), c([[5], [4]], 0)],
    `function stationStart(gas, cost) {
  let total = 0, tank = 0, start = 0;
  for (let i = 0; i < gas.length; i += 1) {
    const delta = gas[i] - cost[i];
    total += delta;
    tank += delta;
    if (tank < 0) { start = i + 1; tank = 0; }
  }
  return gas.length && total >= 0 ? start : -1;
}`),
  code("jump-game", "Jump game", "returns true when every index can reach the last index using the jump lengths in nums; an empty array returns true.", "canJump",
    [c([[2, 3, 1, 1, 4]], true), c([[3, 2, 1, 0, 4]], false), c([[]], true)],
    `function canJump(nums) {
  if (!nums.length) return true;
  let reach = 0;
  for (let i = 0; i < nums.length; i += 1) {
    if (i > reach) return false;
    reach = Math.max(reach, i + nums[i]);
  }
  return true;
}`),
  code("jump-reach", "Jump reach", "returns true when the last index is reachable; empty returns true.", "jumpReach",
    [c([[0]], true), c([[0, 1]], false), c([[2, 0, 0]], true)],
    `function jumpReach(nums) {
  if (!nums.length) return true;
  let reach = 0;
  for (let i = 0; i < nums.length; i += 1) {
    if (i > reach) return false;
    reach = Math.max(reach, i + nums[i]);
  }
  return true;
}`),
  code("set-zeroes", "Set zeroes", "sets an entire row and column to 0 for every 0 cell in a matrix; an empty matrix returns an empty array.", "setZeroes",
    [c([[[1, 2], [3, 0]]], [[1, 0], [0, 0]]), c([[]], []), c([[[1]]], [[1]])],
    `function setZeroes(matrix) {
  if (!matrix.length || !matrix[0].length) return [];
  const rows = new Set(), cols = new Set();
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix[0].length; c += 1) {
      if (matrix[r][c] === 0) { rows.add(r); cols.add(c); }
    }
  }
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix[0].length; c += 1) {
      if (rows.has(r) || cols.has(c)) matrix[r][c] = 0;
    }
  }
  return matrix;
}`),
  code("zero-matrix", "Zero matrix", "sets rows and columns to 0 for every 0 cell; an empty matrix returns an empty array.", "zeroMatrix",
    [c([[[0]]], [[0]]), c([[[1, 1], [0, 1]]], [[0, 1], [0, 0]]), c([[[1, 0, 1]]], [[0, 0, 0]])],
    `function zeroMatrix(matrix) {
  if (!matrix.length || !matrix[0].length) return [];
  const rows = new Set(), cols = new Set();
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix[0].length; c += 1) {
      if (matrix[r][c] === 0) { rows.add(r); cols.add(c); }
    }
  }
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix[0].length; c += 1) {
      if (rows.has(r) || cols.has(c)) matrix[r][c] = 0;
    }
  }
  return matrix;
}`),
  code("word-search", "Word search", "returns true when word can be traced through 4-connected cells of board without reusing a cell; an empty word returns true and an empty board returns false.", "wordSearch",
    [c([[["A", "B"], ["C", "D"]], "AB"], true), c([[["A", "B"], ["C", "D"]], "ABC"], false), c([[], "A"], false)],
    `function wordSearch(board, word) {
  if (!word) return true;
  if (!board.length || !board[0].length) return false;
  const rows = board.length, cols = board[0].length;
  const walk = (r, c, k) => {
    if (k === word.length) return true;
    if (r < 0 || c < 0 || r >= rows || c >= cols || board[r][c] !== word[k]) return false;
    const ch = board[r][c];
    board[r][c] = "#";
    const found = walk(r + 1, c, k + 1) || walk(r - 1, c, k + 1)
      || walk(r, c + 1, k + 1) || walk(r, c - 1, k + 1);
    board[r][c] = ch;
    return found;
  };
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) if (walk(r, c, 0)) return true;
  return false;
}`),
  code("word-exists", "Word exists", "returns true when word is a 4-connected path in board; an empty word returns true.", "wordExists",
    [c([[["A"]], "A"], true), c([[["A", "B"], ["C", "D"]], "AD"], false), c([[["A", "B"], ["C", "D"]], "ABD"], true)],
    `function wordExists(board, word) {
  if (!word) return true;
  if (!board.length || !board[0].length) return false;
  const rows = board.length, cols = board[0].length;
  const walk = (r, c, k) => {
    if (k === word.length) return true;
    if (r < 0 || c < 0 || r >= rows || c >= cols || board[r][c] !== word[k]) return false;
    const ch = board[r][c];
    board[r][c] = "#";
    const found = walk(r + 1, c, k + 1) || walk(r - 1, c, k + 1)
      || walk(r, c + 1, k + 1) || walk(r, c - 1, k + 1);
    board[r][c] = ch;
    return found;
  };
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) if (walk(r, c, 0)) return true;
  return false;
}`),
  code("provinces", "Provinces", "returns the number of connected components in an isConnected adjacency matrix; an empty matrix returns 0.", "findProvinces",
    [c([[[1, 1, 0], [1, 1, 0], [0, 0, 1]]], 2), c([[]], 0), c([[[1]]], 1)],
    `function findProvinces(isConnected) {
  if (!isConnected.length) return 0;
  const seen = new Set();
  const walk = (i) => {
    if (seen.has(i)) return;
    seen.add(i);
    for (let j = 0; j < isConnected.length; j += 1) {
      if (isConnected[i][j] === 1) walk(j);
    }
  };
  let count = 0;
  for (let i = 0; i < isConnected.length; i += 1) {
    if (!seen.has(i)) { count += 1; walk(i); }
  }
  return count;
}`),
  code("province-count", "Province count", "returns the connected-component count of the adjacency matrix.", "provinceCount",
    [c([[[1, 0], [0, 1]]], 2), c([[[1, 1], [1, 1]]], 1), c([[[1, 0, 0], [0, 1, 0], [0, 0, 1]]], 3)],
    `function provinceCount(isConnected) {
  if (!isConnected.length) return 0;
  const seen = new Set();
  const walk = (i) => {
    if (seen.has(i)) return;
    seen.add(i);
    for (let j = 0; j < isConnected.length; j += 1) {
      if (isConnected[i][j] === 1) walk(j);
    }
  };
  let count = 0;
  for (let i = 0; i < isConnected.length; i += 1) {
    if (!seen.has(i)) { count += 1; walk(i); }
  }
  return count;
}`),
  code("course-schedule", "Course schedule", "returns true when all numCourses can be finished from the [course, prerequisite] pairs; an empty prerequisite list is finishable.", "canFinish",
    [c([2, [[1, 0]]], true), c([2, [[1, 0], [0, 1]]], false), c([1, []], true)],
    `function canFinish(numCourses, prerequisites) {
  const graph = Array.from({ length: numCourses }, () => []);
  const indegree = Array(numCourses).fill(0);
  for (const [course, need] of prerequisites) {
    graph[need].push(course);
    indegree[course] += 1;
  }
  const queue = [];
  for (let i = 0; i < numCourses; i += 1) if (indegree[i] === 0) queue.push(i);
  let done = 0;
  while (queue.length) {
    const node = queue.shift();
    done += 1;
    for (const next of graph[node]) {
      indegree[next] -= 1;
      if (indegree[next] === 0) queue.push(next);
    }
  }
  return done === numCourses;
}`),
  code("finish-courses", "Finish courses", "returns true when no prerequisite cycle blocks the courses.", "finishCourses",
    [c([3, [[1, 0], [2, 1]]], true), c([3, [[1, 0], [2, 1], [0, 2]]], false), c([2, []], true)],
    `function finishCourses(numCourses, prerequisites) {
  const graph = Array.from({ length: numCourses }, () => []);
  const indegree = Array(numCourses).fill(0);
  for (const [course, need] of prerequisites) {
    graph[need].push(course);
    indegree[course] += 1;
  }
  const queue = [];
  for (let i = 0; i < numCourses; i += 1) if (indegree[i] === 0) queue.push(i);
  let done = 0;
  while (queue.length) {
    const node = queue.shift();
    done += 1;
    for (const next of graph[node]) {
      indegree[next] -= 1;
      if (indegree[next] === 0) queue.push(next);
    }
  }
  return done === numCourses;
}`),
  code("product-except-self", "Product except self", "returns an array where each value is the product of every other number in nums; an empty array returns an empty array.", "productExceptSelf",
    [c([[1, 2, 3, 4]], [24, 12, 8, 6]), c([[]], []), c([[1]], [1])],
    `function productExceptSelf(nums) {
  const out = Array(nums.length).fill(1);
  let prefix = 1;
  for (let i = 0; i < nums.length; i += 1) { out[i] = prefix; prefix *= nums[i]; }
  let suffix = 1;
  for (let i = nums.length - 1; i >= 0; i -= 1) { out[i] *= suffix; suffix *= nums[i]; }
  return out;
}`),
  code("product-except", "Product except", "returns each index's product of all other values; empty returns empty.", "productExcept",
    [c([[2, 3]], [3, 2]), c([[0, 1, 2]], [2, 0, 0]), c([[1, 0]], [0, 1])],
    `function productExcept(nums) {
  const out = Array(nums.length).fill(1);
  let prefix = 1;
  for (let i = 0; i < nums.length; i += 1) { out[i] = prefix; prefix *= nums[i]; }
  let suffix = 1;
  for (let i = nums.length - 1; i >= 0; i -= 1) { out[i] *= suffix; suffix *= nums[i]; }
  return out;
}`),
  code("move-zeroes", "Move zeroes", "moves every 0 to the end while keeping the order of the non-zero values; an empty array returns an empty array.", "moveZeroes",
    [c([[0, 1, 0, 3, 12]], [1, 3, 12, 0, 0]), c([[]], []), c([[0]], [0])],
    `function moveZeroes(nums) {
  const out = nums.filter((value) => value !== 0);
  while (out.length < nums.length) out.push(0);
  return out;
}`),
  code("move-zeros", "Move zeros", "moves zeros to the end preserving the order of non-zeros.", "moveZeros",
    [c([[1]], [1]), c([[0, 0, 1]], [1, 0, 0]), c([[1, 0, 1]], [1, 1, 0])],
    `function moveZeros(nums) {
  const out = nums.filter((value) => value !== 0);
  while (out.length < nums.length) out.push(0);
  return out;
}`),
  code("majority-element", "Majority element", "returns the value that appears more than half the time in nums; an empty array returns null.", "majorityElement",
    [c([[3, 2, 3]], 3), c([[2, 2, 1, 1, 1, 2, 2]], 2), c([[]], null)],
    `function majorityElement(nums) {
  let best = null, count = 0;
  for (const value of nums) {
    if (count === 0) best = value;
    count += value === best ? 1 : -1;
  }
  return nums.length ? best : null;
}`),
  code("majority-value", "Majority value", "returns the majority value or null for an empty array.", "majorityValue",
    [c([[1]], 1), c([[1, 1, 2]], 1), c([[4, 4, 4, 5]], 4)],
    `function majorityValue(nums) {
  let best = null, count = 0;
  for (const value of nums) {
    if (count === 0) best = value;
    count += value === best ? 1 : -1;
  }
  return nums.length ? best : null;
}`),
];
