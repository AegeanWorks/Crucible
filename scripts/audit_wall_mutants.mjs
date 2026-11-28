// Mutation audit for frozen checks: a check set is only evidence if it rejects
// plausible-but-wrong implementations. Mutants are applied to the ENTRY function
// only (its own top-level return statements and first top-level loop), because
// rewriting an arbitrary inner statement can produce a no-op or a
// truthiness-equivalent change (a helper returning [] instead of true) that
// looks like a surviving mutant but is not a behavioral difference.
//
// Two sources share the logic:
//   --wall v15          a frozen holdout wall (eval/<wall>-code-items.mjs)
//   --corpus <file>     a corpus file under runs/corpus/ (rows with prompt/text/
//                       checks), where weak checks admit wrong teacher output
//                       into training data.
//
// Read-only: loads no model, writes nothing. Exit 1 when any applied mutant
// escapes, so the audit can gate a *new* wall or a new corpus before freezing.
// --degenerate-only skips mutation entirely (no child processes): it flags rows
// whose cases all expect the same value, which is the cheap pre-freeze check.
// Usage: node scripts/audit_wall_mutants.mjs [--wall v15] [--corpus <file>] [--limit N] [--degenerate-only] [--json]
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "./duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;

const ARGS = process.argv.slice(2);
const flagValue = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : null;
};
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node scripts/audit_wall_mutants.mjs [--wall v15] [--corpus <file>] [--limit N] [--degenerate-only] [--json]\n");
  process.exit(0);
}
const VALUED = new Set(["--wall", "--corpus", "--limit"]);
const unknown = ARGS.find((a, i) => a !== "--json" && a !== "--degenerate-only" && !VALUED.has(a) && !VALUED.has(ARGS[i - 1]));
if (unknown) {
  process.stderr.write(`Why: bad argument ${unknown}. Fix: node scripts/audit_wall_mutants.mjs [--wall v15] [--corpus <file>] [--limit N] [--json]\n`);
  process.exit(2);
}
const asJson = ARGS.includes("--json");
const degenerateOnly = ARGS.includes("--degenerate-only");
const corpusArg = flagValue("--corpus");
const WALL = flagValue("--wall") ?? "v15";
const LIMIT = Number(flagValue("--limit") ?? 0);
if (!corpusArg && !/^v\d+$/.test(WALL)) {
  process.stderr.write(`Why: bad --wall ${WALL}. Fix: use a wall id like v15, or pass --corpus <file>.\n`);
  process.exit(2);
}
if (corpusArg && WALL !== "v15" && flagValue("--wall")) {
  process.stderr.write("Why: --wall and --corpus are alternatives; pass one.\n");
  process.exit(2);
}
if (LIMIT && (!Number.isInteger(LIMIT) || LIMIT < 1)) {
  process.stderr.write("Why: --limit must be a positive integer.\n");
  process.exit(2);
}

let items;
let source;
if (corpusArg) {
  const rel = corpusArg.replace(/\\/g, "/");
  if (!rel.startsWith("runs/corpus/") || rel.includes("..")) {
    process.stderr.write(`Why: --corpus must name a file under runs/corpus/ (got ${corpusArg}).\n`);
    process.stderr.write("Fix: --corpus runs/corpus/run13.combined.json\n");
    process.exit(2);
  }
  const raw = JSON.parse(await readFile(path.join(ROOT, rel), "utf8"));
  if (!Array.isArray(raw)) {
    process.stderr.write(`Why: ${rel} is not an array of rows.\n`);
    process.exit(2);
  }
  const runnable = raw.filter((row) => Array.isArray(row.checks)
    && row.checks.length === 1
    && row.checks[0].type === "jsTests"
    && typeof row.text === "string");
  items = LIMIT ? runnable.slice(0, LIMIT) : runnable;
  source = { kind: "corpus", file: rel, rows: raw.length, runnable: runnable.length };
} else {
  items = (await import(pathToFileURL(path.join(ROOT, "eval", `${WALL}-code-items.mjs`)).href))[`${WALL.toUpperCase()}_CODE_ITEMS`];
  source = { kind: "wall", wall: WALL };
}
if (!Array.isArray(items) || !items.length) {
  process.stderr.write(`Why: no runnable items for ${corpusArg ?? WALL}.\n`);
  process.exit(2);
}
const suite = await import(duck("benchmarks/suite.mjs"));

/**
 * Locate the entry function and return its body span plus the offsets of its
 * own top-level statements, so mutations never touch nested helpers.
 */
function entrySpan(text, entry) {
  const start = text.search(new RegExp(`function\\s+${entry}\\s*\\(`));
  if (start < 0) return null;
  const open = text.indexOf("{", start);
  if (open < 0) return null;
  let depth = 0;
  let close = -1;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === "{") depth += 1;
    else if (text[i] === "}") {
      depth -= 1;
      if (depth === 0) { close = i; break; }
    }
  }
  if (close < 0) return null;
  return { start, open, close };
}

/** Offsets of top-level return statements inside the entry body. */
function topLevelReturns(text, span) {
  const found = [];
  let depth = 0;
  for (let i = span.open; i < span.close; i += 1) {
    const ch = text[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") depth -= 1;
    else if (depth === 1 && text.startsWith("return", i) && /\W/.test(text[i - 1] ?? " ")) {
      const semi = text.indexOf(";", i);
      if (semi > 0 && semi < span.close) found.push({ from: i, to: semi + 1 });
    }
  }
  return found;
}

/** The first top-level `for (let x = N; x < bound; ...)` inside the entry body. */
function firstTopLevelLoop(text, span) {
  let depth = 0;
  for (let i = span.open; i < span.close; i += 1) {
    const ch = text[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") depth -= 1;
    else if (depth === 1 && text.startsWith("for", i)) {
      const match = /^for\s*\(\s*let\s+(\w+)\s*=\s*0\s*;\s*(\w+)\s*<\s*([^;]+);/.exec(text.slice(i));
      if (match) return { from: i, to: i + match[0].length, variable: match[1], bound: match[3].trim(), raw: match[0] };
    }
  }
  return null;
}

const sameCode = (a, b) => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

function mutantsFor(item) {
  const jsCheck = item.checks.find((check) => check.type === "jsTests");
  const span = jsCheck ? entrySpan(item.ref, jsCheck.entry) : null;
  if (!span) return [];
  const returns = topLevelReturns(item.ref, span);
  const loop = firstTopLevelLoop(item.ref, span);
  const out = [];
  const withReturn = (value, name, description) => {
    if (!returns.length) return;
    const last = returns[returns.length - 1];
    const mutated = `${item.ref.slice(0, last.from)}return ${value};${item.ref.slice(last.to)}`;
    out.push({ name, description, text: mutated });
  };
  withReturn("undefined", "final-return-undefined", "computes nothing and returns undefined");
  withReturn("null", "final-return-null", "returns null");
  withReturn("0", "final-return-zero", "returns 0 for every input");
  withReturn("[]", "final-return-empty-array", "returns an empty array");
  withReturn("true", "final-return-true", "returns true for every input");
  withReturn("false", "final-return-false", "returns false for every input");
  withReturn("board ?? matrix ?? nums ?? []", "final-return-input", "returns an input instead of computing");
  if (loop) {
    const replacement = `for (let ${loop.variable} = 0; ${loop.variable} < (${loop.bound}) - 1;`;
    const mutated = `${item.ref.slice(0, loop.from)}${replacement}${item.ref.slice(loop.to)}`;
    out.push({ name: "first-loop-off-by-one", description: `drops the last iteration of \`${loop.raw.replace(/\s+/g, " ")}\``, text: mutated });
  }
  // A mutant that changes nothing is not a test of the wall.
  return out.filter((mutant) => !sameCode(mutant.text, item.ref));
}

/**
 * A row whose cases all expect the same VALUE cannot discriminate: returning
 * that literal passes every case. Same type is not enough (two different arrays
 * are distinguishable), so the criterion is deep equality of the expectations.
 */
function degenerateClass(item) {
  const cases = item.checks?.[0]?.cases ?? [];
  if (cases.length < 2) return null;
  const keys = new Set(cases.map((c) => JSON.stringify(c.expect ?? null)));
  if (keys.size !== 1) return null;
  const [value] = keys;
  return value.length > 40 ? `${value.slice(0, 37)}...` : value;
}

const results = [];
for (const item of items) {
  // Walls carry `ref`; corpus rows carry the verified completion as `text`.
  const reference = item.ref ?? item.text;
  const baseline = degenerateOnly ? { passed: 1, total: 1 } : await suite.evaluateResponse(item, reference);
  const survivors = [];
  let caught = 0;
  const mutants = degenerateOnly || !reference ? [] : mutantsFor({ ...item, ref: reference });
  for (const mutant of mutants) {
    const ev = await suite.evaluateResponse(item, mutant.text);
    if (ev.passed === ev.total) survivors.push({ mutant: mutant.name, description: mutant.description });
    else caught += 1;
  }
  results.push({
    id: item.id,
    entry: (item.checks.find((check) => check.type === "jsTests") ?? item.checks[0]).entry,
    referencePasses: baseline.passed === baseline.total,
    degenerate: degenerateClass(item),
    applied: mutants.length,
    caught,
    survivors,
  });
}

const weak = degenerateOnly ? [] : results.filter((entry) => !entry.referencePasses || entry.survivors.length);
const degenerate = results.filter((entry) => entry.degenerate);
const summary = {
  ...source,
  items: results.length,
  mutantsApplied: results.reduce((sum, entry) => sum + entry.applied, 0),
  totalSurvivors: results.reduce((sum, entry) => sum + entry.survivors.length, 0),
  weak,
  degenerate: degenerate.map((entry) => ({ id: entry.id, expectClass: entry.degenerate })),
  verdict: weak.length === 0
    ? "every applied mutant was caught"
    : `${weak.length} item(s) admit a surviving mutant`,
};

if (asJson) process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
else {
  for (const entry of results) {
    const flag = entry.survivors.length ? "WEAK" : entry.degenerate ? "FLAT" : "ok";
    process.stdout.write(`${flag.padEnd(4)} ${entry.id.padEnd(28)} ${entry.caught}/${entry.applied} caught`
      + `${entry.degenerate ? `; every case expects ${entry.degenerate}` : ""}`
      + `${entry.survivors.length ? `; survived: ${entry.survivors.map((s) => s.mutant).join(", ")}` : ""}\n`);
  }
  process.stdout.write(`\n${summary.verdict}: ${summary.totalSurvivors} survivor(s) over ${summary.mutantsApplied} mutants`
    + `; ${degenerate.length} row(s) have a single expectation class\n`);
}
process.exit(summary.totalSurvivors || degenerate.length || (!degenerateOnly && !results.every((entry) => entry.referencePasses)) ? 1 : 0);
