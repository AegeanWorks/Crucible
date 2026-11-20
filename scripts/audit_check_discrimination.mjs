// How much of a wall's check total is discriminating? A `jsTests` case compares
// the returned value to `expect`, so a constant implementation passes exactly
// those cases whose `expect` deep-equals that constant: `return false` banks
// every `expect: false` case, `return 0` every `expect: 0` case. Run-15's
// sudoku-ok has one true and two false cases, so every arm banked 2/3 while the
// item failed (ADR-098/099).
//
// This is a static computation over the item definitions - no model, no child
// processes - and it agrees exactly with the dynamic probe it replaced (18/60).
//
// Read-only. Exit 0 = no free checks; 1 = free checks found; 2 = misuse.
// Usage: node scripts/audit_check_discrimination.mjs [--wall v15] [--json]
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ARGS = process.argv.slice(2);
const value = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : null;
};
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node scripts/audit_check_discrimination.mjs [--wall v15] [--json]\n");
  process.exit(0);
}
const unknown = ARGS.find((a, i) => a !== "--json" && a !== "--wall" && ARGS[i - 1] !== "--wall");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/audit_check_discrimination.mjs [--wall v15] [--json]\n`);
  process.exit(2);
}
const wall = value("--wall") ?? "v15";
if (!/^v\d+$/.test(wall)) {
  process.stderr.write("Why: --wall must look like v15.\n");
  process.exit(2);
}

// Constants a lazy implementation could return, named for the report.
const CONSTANTS = [
  ["true", true],
  ["false", false],
  ["0", 0],
  ["[]", []],
  ['""', ""],
  ["null", null],
  ["undefined", undefined],
];

const same = (left, right) => {
  if (left === right) return true;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, i) => same(item, right[i]));
  }
  if (left && right && typeof left === "object" && typeof right === "object") {
    const lk = Object.keys(left);
    const rk = Object.keys(right);
    return lk.length === rk.length && lk.every((key) => same(left[key], right[key]));
  }
  return false;
};

// Wall item modules are plain data; importing through a file URL keeps the
// pinned-tree resolution identical to the rest of the tooling.
const mod = await import(pathToFileURL(path.join(ROOT, "eval", `${wall}-code-items.mjs`)).href);
const items = mod[`${wall.toUpperCase()}_CODE_ITEMS`];
if (!Array.isArray(items)) {
  process.stderr.write(`Why: ${wall}-code-items.mjs does not export ${wall.toUpperCase()}_CODE_ITEMS.\n`);
  process.exit(2);
}

const perItem = items.map((item) => {
  const jsChecks = item.checks.filter((check) => check.type === "jsTests");
  if (!jsChecks.length) {
    // Nothing executes, so no constant can bank a case; count the text checks
    // as discriminating, one each.
    const count = item.checks.length;
    return { id: item.id, checks: count, freeChecks: 0, discriminating: count, free: [], skipped: false };
  }
  // A text check (regex) cannot be satisfied by a constant return, so it is
  // discriminating by construction; only jsTests cases can be free.
  const cases = jsChecks[0].cases;
  const textChecks = item.checks.length - jsChecks.length;
  const free = [];
  for (let ci = 0; ci < cases.length; ci += 1) {
    const wonBy = CONSTANTS.filter(([, constant]) => same(constant, cases[ci].expect)).map(([name]) => name);
    if (wonBy.length) {
      free.push({
        case: ci,
        expect: JSON.stringify(cases[ci].expect ?? null).slice(0, 24),
        wonBy,
      });
    }
  }
  return {
    id: item.id,
    checks: cases.length + textChecks,
    freeChecks: free.length,
    discriminating: cases.length - free.length + textChecks,
    free,
    skipped: false,
  };
});

const counted = perItem.filter((entry) => !entry.skipped);
const checkTotal = counted.reduce((sum, entry) => sum + entry.checks, 0);
const freeTotal = counted.reduce((sum, entry) => sum + entry.freeChecks, 0);
const freeItems = perItem.filter((entry) => entry.freeChecks > 0);

const summary = {
  wall,
  items: items.length,
  countedItems: counted.length,
  checks: checkTotal,
  freeChecks: freeTotal,
  discriminatingChecks: checkTotal - freeTotal,
  freeShare: checkTotal ? Number((freeTotal / checkTotal).toFixed(3)) : 0,
  itemsWithFreeChecks: freeItems.length,
  weakest: [...freeItems]
    .sort((left, right) => right.freeChecks - left.freeChecks)
    .map((entry) => ({
      id: entry.id,
      free: `${entry.freeChecks}/${entry.checks}`,
      wonBy: [...new Set(entry.free.flatMap((f) => f.wonBy))],
    })),
  verdict: freeTotal === 0
    ? "every check rejects a constant implementation"
    : `${freeTotal}/${checkTotal} checks (${Math.round((100 * freeTotal) / checkTotal)}%) are free: a constant implementation passes them`,
};

if (ARGS.includes("--json")) {
  process.stdout.write(`${JSON.stringify({ ...summary, perItem }, null, 2)}\n`);
} else {
  for (const entry of perItem) {
    const flag = entry.skipped ? "skip" : entry.freeChecks ? "FREE" : "ok";
    process.stdout.write(`${flag.padEnd(4)} ${entry.id.padEnd(28)} ${entry.discriminating}/${entry.checks} discriminating`
      + `${entry.freeChecks ? ` (free: ${entry.free.map((f) => `#${f.case} via ${f.wonBy.join("/")}`).join(", ")})` : ""}\n`);
  }
  process.stdout.write(`\n${summary.verdict}\n`);
}
process.exit(freeTotal === 0 ? 0 : 1);
