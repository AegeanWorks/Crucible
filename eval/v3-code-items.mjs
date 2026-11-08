// Fresh v3 code holdout items. These are new tasks over the same pinned
// ModelDuck codebases; none of the entry names or test cases are suite v17
// items. Every item carries a reference solution that the freeze script must
// prove against the suite's own evaluateResponse before the seal is written.
import { LEDGER, ORDERS, MARKDOWN } from "../../modelduck/benchmarks/repo-items-v11.mjs";

const SHOP = [
  ["src/money.js", String.raw`function toCents(amount) {
  return Math.round(amount * 100);
}

function formatCents(cents) {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return sign + "$" + Math.floor(abs / 100) + "." + String(abs % 100).padStart(2, "0");
}`],
  ["src/catalog.js", String.raw`var CATALOG = {
  apple: { name: "Apple", price: 0.5, taxable: false },
  soap: { name: "Soap", price: 2.25, taxable: true },
  lamp: { name: "Lamp", price: 19.99, taxable: true },
};

function findProduct(sku) {
  const product = CATALOG[sku];
  if (!product) throw new Error("unknown sku " + sku);
  return product;
}`],
  ["src/tax.js", String.raw`var TAX_RATE = 0.08;

function taxCents(cents, taxable) {
  return taxable ? Math.round(cents * TAX_RATE) : 0;
}`],
  ["src/cart.js", String.raw`function lineCents(line) {
  return toCents(findProduct(line.sku).price) * line.qty;
}

function cartSubtotalCents(lines) {
  return lines.reduce((sum, line) => sum + lineCents(line), 0);
}`],
];

const SEARCH = [
  ["src/text.js", String.raw`function normalize(text) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function tokenize(text) {
  return normalize(text).split(/[^a-z0-9]+/).filter(Boolean);
}`],
  ["src/stopwords.js", String.raw`var STOPWORDS = new Set(["a", "an", "the", "of", "and", "to", "in"]);

function isStopword(word) {
  return STOPWORDS.has(word);
}`],
  ["src/index.js", String.raw`function buildIndex(docs) {
  const index = new Map();
  for (const doc of docs) {
    for (const word of new Set(tokenize(doc.text))) {
      if (isStopword(word)) continue;
      if (!index.has(word)) index.set(word, []);
      index.get(word).push(doc.id);
    }
  }
  return index;
}`],
  ["src/config.js", String.raw`var DEFAULTS = { pageSize: 20, highlight: true };

function withDefaults(options) {
  return Object.assign({}, DEFAULTS, options);
}`],
];

const CALENDAR = [
  ["src/time.js", String.raw`function parseTime(text) {
  const [hours, minutes] = text.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(minutes) {
  const hours = Math.floor(minutes / 60) % 24;
  return String(hours).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}`],
  ["src/slots.js", String.raw`function overlaps(a, b) {
  return a.start < b.end && b.start < a.end;
}

function toSlot(meeting) {
  const start = parseTime(meeting.at);
  return { start, end: start + meeting.minutes };
}`],
  ["src/calendar.js", String.raw`function conflicts(meetings) {
  const slots = meetings.map(toSlot);
  const found = [];
  for (let i = 0; i < slots.length; i += 1) {
    for (let j = i + 1; j < slots.length; j += 1) {
      if (overlaps(slots[i], slots[j])) found.push([meetings[i].title, meetings[j].title]);
    }
  }
  return found;
}`],
  ["src/colors.js", String.raw`var PALETTE = ["#1f77b4", "#ff7f0e", "#2ca02c"];

function colorFor(index) {
  return PALETTE[index % PALETTE.length];
}`],
];

const PLANNER = [
  ["src/dates.js", String.raw`function parseDay(text) {
  const parts = text.split("-").map(Number);
  return Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000;
}

function formatDay(dayNumber) {
  return new Date(dayNumber * 86400000).toISOString().slice(0, 10);
}`],
  ["src/store.js", String.raw`function newStore() {
  return { tasks: [], nextId: 1 };
}

function addTask(store, title, due, estimate) {
  const task = { id: store.nextId, title: title, due: parseDay(due), estimate: estimate, done: false, tags: [] };
  store.nextId += 1;
  store.tasks.push(task);
  return task;
}

function findTask(store, id) {
  const task = store.tasks.find((item) => item.id === id);
  if (!task) throw new Error("no task " + id);
  return task;
}`],
  ["src/tags.js", String.raw`function normalizeTag(tag) {
  return tag.trim().toLowerCase();
}

function tagTask(task, tag) {
  const clean = normalizeTag(tag);
  if (!task.tags.includes(clean)) task.tags.push(clean);
  return task;
}

function withTag(store, tag) {
  const clean = normalizeTag(tag);
  return store.tasks.filter((task) => task.tags.includes(clean));
}`],
  ["src/schedule.js", String.raw`function overdue(store, today) {
  const day = parseDay(today);
  return store.tasks.filter((task) => !task.done && task.due < day);
}

function dueWithin(store, today, days) {
  const day = parseDay(today);
  return store.tasks.filter((task) => !task.done && task.due >= day && task.due - day <= days);
}`],
  ["src/progress.js", String.raw`function complete(store, id) {
  findTask(store, id).done = true;
}

function remainingHours(store) {
  return store.tasks.filter((task) => !task.done).reduce((sum, task) => sum + task.estimate, 0);
}`],
  ["src/summary.js", String.raw`function summaryLine(task) {
  return "#" + task.id + " " + task.title + " (due " + formatDay(task.due) + (task.done ? ", done" : "") + ")";
}

function summary(store) {
  return store.tasks.map(summaryLine).join("\n");
}`],
  ["src/theme.js", String.raw`var COLORS = { done: "green", overdue: "red", open: "grey" };

function colorOf(state) {
  return COLORS[state] || "grey";
}`],
];

const source = (files) => files.map(([, code]) => code).join("\n\n");
const shown = (files) => files.map(([name, code]) => `// file: ${name}\n${code}`).join("\n\n");
const c = (args, expect) => ({ args, expect });
const item = (id, label, files, task, entry, cases, ref, harness = null) => ({
  id: `v3-${id}`,
  label,
  category: "code-v3",
  prompt: `Here is a JavaScript codebase.\n\n${shown(files)}\n\n${task}\n` +
    `Reply with code only: the function ${entry}, using the existing helpers. ` +
    "The other files are already loaded, so do not repeat them.",
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases, setup: source(files), ...(harness ? { harness } : {}) }],
  ref,
});

const plannerHarness = (call) => `function scenario(ops) {
  var store = newStore();
  for (var i = 0; i < ops.adds.length; i += 1) addTask.apply(null, [store].concat(ops.adds[i]));
  for (var j = 0; j < (ops.done || []).length; j += 1) findTask(store, ops.done[j]).done = true;
  for (var k = 0; k < (ops.tags || []).length; k += 1) tagTask(findTask(store, ops.tags[k][0]), ops.tags[k][1]);
  return ${call};
}`;

const ledgerHarness = (call) => `function scenario(owners) {
  var book = newBook();
  for (var i = 0; i < owners.length; i += 1) openAccount(book, owners[i][0], owners[i][1]);
  return ${call};
}`;

export const V3_CODE_ITEMS = [
  item("shop-discount", "Discounted cart subtotal", SHOP,
    "Add discountedSubtotal(lines, percent) that returns cartSubtotalCents(lines) reduced by percent percent, rounded to the nearest cent.",
    "discountedSubtotal",
    [c([[{ sku: "apple", qty: 4 }, { sku: "soap", qty: 2 }], 10], 585),
     c([[{ sku: "lamp", qty: 1 }], 0], 1999), c([[], 50], 0)],
    `function discountedSubtotal(lines, percent) {
  return Math.round(cartSubtotalCents(lines) * (1 - percent / 100));
}`),
  item("shop-expensive", "Most expensive line", SHOP,
    "Add mostExpensiveSku(lines) that returns the sku with the largest lineCents value; on a tie, return the first line's sku.",
    "mostExpensiveSku",
    [c([[{ sku: "apple", qty: 4 }, { sku: "soap", qty: 2 }]], "soap"),
     c([[{ sku: "lamp", qty: 1 }]], "lamp"),
     c([[{ sku: "apple", qty: 1 }, { sku: "soap", qty: 1 }]], "soap")],
    `function mostExpensiveSku(lines) {
  return lines.reduce((best, line) => lineCents(line) > lineCents(best) ? line : best).sku;
}`),
  item("shop-count", "Total item count", SHOP,
    "Add totalItems(lines) that returns the sum of every line's qty.",
    "totalItems",
    [c([[{ sku: "apple", qty: 4 }, { sku: "soap", qty: 2 }]], 6), c([[]], 0),
     c([[{ sku: "lamp", qty: 3 }]], 3)],
    `function totalItems(lines) {
  return lines.reduce((sum, line) => sum + line.qty, 0);
}`),

  item("search-all", "All-terms search", SEARCH,
    "Add searchAll(docs, query) that returns the ids of docs containing every non-stopword token of query, in doc order.",
    "searchAll",
    [c([[{ id: 1, text: "the duck swims" }, { id: 2, text: "duck flies" }, { id: 3, text: "the pond" }], "duck swims"], [1]),
     c([[{ id: 1, text: "the duck swims" }, { id: 2, text: "duck flies" }], "the duck"], [1, 2]),
     c([[{ id: 1, text: "duck" }, { id: 2, text: "pond" }], "duck pond"], [])],
    `function searchAll(docs, query) {
  const terms = tokenize(query).filter((word) => !isStopword(word));
  return docs.filter((doc) => {
    const words = new Set(tokenize(doc.text));
    return terms.every((term) => words.has(term));
  }).map((doc) => doc.id);
}`),
  item("search-any", "Any-term search", SEARCH,
    "Add searchAny(docs, query) that returns the ids of docs containing at least one non-stopword token of query, in doc order.",
    "searchAny",
    [c([[{ id: 1, text: "the duck swims" }, { id: 2, text: "duck flies" }, { id: 3, text: "the pond" }], "duck pond"], [1, 2, 3]),
     c([[{ id: 1, text: "duck" }, { id: 2, text: "flies" }], "flies"], [2]),
     c([[{ id: 1, text: "duck" }], "the"], [])],
    `function searchAny(docs, query) {
  const terms = tokenize(query).filter((word) => !isStopword(word));
  return docs.filter((doc) => {
    const words = new Set(tokenize(doc.text));
    return terms.some((term) => words.has(term));
  }).map((doc) => doc.id);
}`),
  item("search-unique", "Unique vocabulary", SEARCH,
    "Add uniqueTerms(docs) that returns how many distinct non-stopword terms occur across all docs.",
    "uniqueTerms",
    [c([[{ id: 1, text: "the duck swims" }, { id: 2, text: "duck flies" }, { id: 3, text: "the pond" }]], 4),
     c([[]], 0), c([[{ id: 1, text: "a a a" }]], 0)],
    `function uniqueTerms(docs) {
  const terms = new Set();
  for (const doc of docs) for (const word of tokenize(doc.text)) if (!isStopword(word)) terms.add(word);
  return terms.size;
}`),
  item("search-top", "Best matching doc", SEARCH,
    "Add topDoc(docs, query) that returns the id of the doc with the most matching non-stopword query terms; ties go to the first doc; no match returns null.",
    "topDoc",
    [c([[{ id: 1, text: "duck swims" }, { id: 2, text: "duck flies" }, { id: 3, text: "pond" }], "duck pond"], 1),
     c([[{ id: 1, text: "duck" }, { id: 2, text: "flies" }], "flies"], 2),
     c([[{ id: 1, text: "duck" }], "the"], null)],
    `function topDoc(docs, query) {
  const terms = tokenize(query).filter((word) => !isStopword(word));
  let best = null;
  let bestScore = 0;
  for (const doc of docs) {
    const words = new Set(tokenize(doc.text));
    const score = terms.filter((term) => words.has(term)).length;
    if (score > bestScore) { best = doc.id; bestScore = score; }
  }
  return best;
}`),

  item("cal-total", "Total meeting minutes", CALENDAR,
    "Add totalMeetingMinutes(meetings) that returns the sum of every meeting's minutes.",
    "totalMeetingMinutes",
    [c([[{ title: "standup", at: "09:00", minutes: 30 }, { title: "review", at: "10:00", minutes: 60 }]], 90),
     c([[]], 0), c([[{ title: "x", at: "12:00", minutes: 15 }]], 15)],
    `function totalMeetingMinutes(meetings) {
  return meetings.reduce((sum, meeting) => sum + meeting.minutes, 0);
}`),
  item("cal-free", "Free minutes in a window", CALENDAR,
    "Add freeMinutes(meetings, start, end) that returns the minutes between start and end not used by meetings, never below zero.",
    "freeMinutes",
    [c([[{ title: "standup", at: "09:00", minutes: 30 }, { title: "review", at: "10:00", minutes: 60 }], "09:00", "11:00"], 30),
     c([[{ title: "review", at: "10:00", minutes: 60 }], "10:00", "11:00"], 0),
     c([[{ title: "long", at: "09:00", minutes: 120 }], "09:00", "09:30"], 0)],
    `function freeMinutes(meetings, start, end) {
  const used = meetings.reduce((sum, meeting) => sum + meeting.minutes, 0);
  return Math.max(0, parseTime(end) - parseTime(start) - used);
}`),
  item("cal-at", "Meetings at a time", CALENDAR,
    "Add meetingTitlesAt(meetings, at) that returns the titles of meetings whose interval contains the time, in meeting order.",
    "meetingTitlesAt",
    [c([[{ title: "standup", at: "09:00", minutes: 30 }, { title: "review", at: "10:00", minutes: 60 }], "09:15"], ["standup"]),
     c([[{ title: "standup", at: "09:00", minutes: 30 }, { title: "review", at: "10:00", minutes: 60 }], "10:30"], ["review"]),
     c([[{ title: "standup", at: "09:00", minutes: 30 }], "12:00"], [])],
    `function meetingTitlesAt(meetings, at) {
  const t = parseTime(at);
  return meetings.filter((meeting) => {
    const start = parseTime(meeting.at);
    return start <= t && t < start + meeting.minutes;
  }).map((meeting) => meeting.title);
}`),

  item("plan-done", "Done task titles", PLANNER,
    "Add doneTasks(store) that returns the titles of all done tasks in store order.",
    "scenario",
    [c([{ adds: [["Ship", "2026-03-05", 4], ["Test", "2026-03-06", 2]], done: [1] }], ["Ship"]),
     c([{ adds: [["A", "2026-03-01", 1]], done: [1] }], ["A"]),
     c([{ adds: [["A", "2026-03-01", 1]] }], [])],
    `function doneTasks(store) {
  return store.tasks.filter((task) => task.done).map((task) => task.title);
}`, plannerHarness("doneTasks(store)")),
  item("plan-tag", "Remaining hours by tag", PLANNER,
    "Add remainingByTag(store, tag) that returns the sum of estimates of unfinished tasks carrying the normalized tag.",
    "scenario",
    [c([{ adds: [["Ship", "2026-03-05", 4], ["Test", "2026-03-06", 2]], tags: [[1, "Work"], [2, "work"]], done: [1] }, "work"], 2),
     c([{ adds: [["A", "2026-03-01", 3]], tags: [[1, "home"]] }, "home"], 3),
     c([{ adds: [["A", "2026-03-01", 3]], tags: [[1, "home"]] }, "work"], 0)],
    `function remainingByTag(store, tag) {
  const clean = normalizeTag(tag);
  return store.tasks.filter((task) => !task.done && task.tags.includes(clean)).reduce((sum, task) => sum + task.estimate, 0);
}`, `function scenario(ops, tag) {
  var store = newStore();
  for (var i = 0; i < ops.adds.length; i += 1) addTask.apply(null, [store].concat(ops.adds[i]));
  for (var j = 0; j < (ops.done || []).length; j += 1) findTask(store, ops.done[j]).done = true;
  for (var k = 0; k < (ops.tags || []).length; k += 1) tagTask(findTask(store, ops.tags[k][0]), ops.tags[k][1]);
  return remainingByTag(store, tag);
}`),
  item("plan-due", "Tasks due on a day", PLANNER,
    "Add tasksDueOn(store, day) that returns the titles of tasks whose due day equals the parsed YYYY-MM-DD day, in store order.",
    "scenario",
    [c([{ adds: [["Ship", "2026-03-05", 4], ["Test", "2026-03-05", 2], ["Later", "2026-03-06", 1]] }, "2026-03-05"], ["Ship", "Test"]),
     c([{ adds: [["A", "2026-03-01", 1]] }, "2026-03-02"], []),
     c([{ adds: [] }, "2026-03-01"], [])],
    `function tasksDueOn(store, day) {
  const target = parseDay(day);
  return store.tasks.filter((task) => task.due === target).map((task) => task.title);
}`, `function scenario(ops, day) {
  var store = newStore();
  for (var i = 0; i < ops.adds.length; i += 1) addTask.apply(null, [store].concat(ops.adds[i]));
  return tasksDueOn(store, day);
}`),
  item("plan-next", "Next unfinished task", PLANNER,
    "Add nextTask(store) that returns the title of the unfinished task with the smallest due day, ties in store order, or null when none.",
    "scenario",
    [c([{ adds: [["Late", "2026-03-08", 1], ["Early", "2026-03-02", 2], ["Done", "2026-03-01", 1]], done: [3] }], "Early"),
     c([{ adds: [["A", "2026-03-01", 1]], done: [1] }], null),
     c([{ adds: [] }], null)],
    `function nextTask(store) {
  const open = store.tasks.filter((task) => !task.done);
  if (!open.length) return null;
  return open.reduce((best, task) => task.due < best.due ? task : best).title;
}`, plannerHarness("nextTask(store)")),

  item("ledger-total", "Total ledger balance", LEDGER,
    "Add totalBalance(book) that returns the sum of every account balance in book as a normal number, using fromMinor.",
    "scenario",
    [c([[[ "Ana", 100 ], [ "Ben", 50 ]]], 150),
     c([[]], 0), c([[[ "Ana", 12.34 ]]], 12.34)],
    `function totalBalance(book) {
  return Object.values(book.accounts).reduce((sum, account) => sum + fromMinor(account.balance), 0);
}`, ledgerHarness("totalBalance(book)")),
  item("ledger-deposit", "Deposit to an account", LEDGER,
    "Add deposit(book, owner, amount) that adds amount to the owner's balance and returns the new balance as a normal number.",
    "scenario",
    [c([[[ "Ana", 100 ]], "Ana", 25], 125),
     c([[[ "Ana", 0 ]], "Ana", 0.5], 0.5),
     c([[[ "Ana", 10 ], [ "Ben", 5 ]], "Ben", 1], 6)],
    `function deposit(book, owner, amount) {
  const account = getAccount(book, owner);
  account.balance += toMinor(amount);
  return fromMinor(account.balance);
}`, `function scenario(owners, owner, amount) {
  var book = newBook();
  for (var i = 0; i < owners.length; i += 1) openAccount(book, owners[i][0], owners[i][1]);
  return deposit(book, owner, amount);
}`),
  item("ledger-below", "Owners below a balance", LEDGER,
    "Add ownersBelow(book, amount) that returns the owners whose balance is strictly below amount, in account insertion order.",
    "scenario",
    [c([[[ "Ana", 100 ], [ "Ben", 50 ], [ "Cid", 10 ]], 60], ["Ben", "Cid"]),
     c([[[ "Ana", 5 ]], 5], []),
     c([[], 10], [])],
    `function ownersBelow(book, amount) {
  const limit = toMinor(amount);
  return Object.keys(book.accounts).filter((owner) => book.accounts[owner].balance < limit);
}`, `function scenario(owners, amount) {
  var book = newBook();
  for (var i = 0; i < owners.length; i += 1) openAccount(book, owners[i][0], owners[i][1]);
  return ownersBelow(book, amount);
}`),

  item("order-total", "Order total with code", ORDERS,
    "Add orderTotal(lines, code) that returns itemsTotal(lines) after discountRate(code), rounded to cents as a number.",
    "orderTotal",
    [c([[{ sku: "mug", qty: 2 }, { sku: "tea", qty: 1 }], "WELCOME10"], 18.9),
     c([[{ sku: "mug", qty: 2 }], "HALF"], 8),
     c([[{ sku: "mug", qty: 1 }], ""], 8)],
    `function orderTotal(lines, code) {
  return Math.round(itemsTotal(lines) * (1 - discountRate(code)) * 100) / 100;
}`),
  item("order-shipping", "Shipping for an order", ORDERS,
    "Add shippingFor(lines) that returns shippingCost(orderWeightKg(lines)).",
    "shippingFor",
    [c([[{ sku: "mug", qty: 2 }]], 4),
     c([[{ sku: "kettle", qty: 1 }]], 9),
     c([[{ sku: "kettle", qty: 5 }]], 19)],
    `function shippingFor(lines) {
  return shippingCost(orderWeightKg(lines));
}`),

  item("md-headings", "Count Markdown headings", MARKDOWN,
    "Add countHeadings(text) that returns how many lines are Markdown headings (one to six # characters followed by a space).",
    "countHeadings",
    [c(["# One\ntext\n## Two\n### Three"], 3), c([""], 0), c(["#No space\n#### Four"], 1)],
    `function countHeadings(text) {
  return text.split("\\n").filter((line) => headingLevel(line) > 0).length;
}`),
];
