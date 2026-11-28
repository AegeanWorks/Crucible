// Compare what an adapter changed: output *format* versus *capability*.
// Run-15 moved 0/20 -> 20/20 bare replies while item scores netted zero, which
// reads as "the adapter did nothing" unless format is measured separately
// (ADR-096). This reports both axes from saved generations and scores.
//
// Read-only. Exit 0 = report produced; 2 = misuse.
// Usage: node scripts/transfer_report.mjs
//          --base-gens runs/gens/v15-base-q8.json --cand-gens runs/gens/v15-run15a-q8.json
//          [--json]
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ARGS = process.argv.slice(2);
const value = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : null;
};
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node scripts/transfer_report.mjs --base-gens <a.json> --cand-gens <b.json> [--json]\n");
  process.exit(0);
}
const VALUED = new Set(["--base-gens", "--cand-gens"]);
const unknown = ARGS.find((a, i) => a !== "--json" && !VALUED.has(a) && !VALUED.has(ARGS[i - 1]));
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/transfer_report.mjs --base-gens <a.json> --cand-gens <b.json> [--json]\n`);
  process.exit(2);
}
const baseRel = value("--base-gens");
const candRel = value("--cand-gens");
if (!baseRel || !candRel) {
  process.stderr.write("Why: both --base-gens and --cand-gens are required.\n");
  process.exit(2);
}

const load = (rel) => {
  const abs = path.resolve(ROOT, rel);
  if (!abs.startsWith(ROOT)) {
    process.stderr.write(`Why: path must stay inside the project (got ${rel}).\n`);
    process.exit(2);
  }
  try {
    return JSON.parse(readFileSync(abs, "utf8"));
  } catch {
    process.stderr.write(`Why: cannot read ${rel}. Fix: pass an existing runs/gens/*.json.\n`);
    process.exit(2);
  }
};

const base = load(baseRel).gens;
const cand = load(candRel).gens;
const byId = new Map(cand.map((g) => [g.id, g]));
const shared = base.filter((g) => byId.has(g.id));
if (!shared.length) {
  process.stderr.write("Why: the two generation sets share no item IDs.\n");
  process.exit(2);
}

const FENCE = /```/;
const BARE_START = /^\s*(?:function|const|let|var|class|def|async)\b/;

const baseFenced = shared.filter((g) => FENCE.test(g.text)).length;
const candFenced = shared.filter((g) => FENCE.test(byId.get(g.id).text)).length;
const formatFlips = shared.filter((g) => FENCE.test(g.text) !== FENCE.test(byId.get(g.id).text)).length;

let baseItems = 0, candItems = 0, baseChecks = 0, candChecks = 0, baseTotal = 0, candTotal = 0;
const changed = [];
for (const g of shared) {
  const c = byId.get(g.id);
  baseItems += g.passed === g.total ? 1 : 0;
  candItems += c.passed === c.total ? 1 : 0;
  baseChecks += g.passed;
  candChecks += c.passed;
  baseTotal += g.total;
  candTotal += c.total;
  if (g.passed !== c.passed || g.total !== c.total) {
    changed.push({ id: g.id, base: `${g.passed}/${g.total}`, cand: `${c.passed}/${c.total}` });
  }
}

const summary = {
  items: shared.length,
  format: {
    baseFenced,
    candFenced,
    flips: formatFlips,
    changed: formatFlips > 0,
  },
  capability: {
    baseItems,
    candItems,
    itemDelta: candItems - baseItems,
    baseChecks: `${baseChecks}/${baseTotal}`,
    candChecks: `${candChecks}/${candTotal}`,
    checkDelta: candChecks - baseChecks,
    changedItems: changed,
    changed: changed.length > 0,
  },
  verdict: formatFlips > 0 && changed.length === 0
    ? "format transfer only: every reply changed shape, no item moved"
    : formatFlips === 0 && changed.length === 0
      ? "no measurable change on either axis"
      : formatFlips > 0
        ? "both axes moved: format and item results changed"
        : "capability moved with no format change",
};

if (ARGS.includes("--json")) {
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
} else {
  process.stdout.write(`items compared: ${summary.items}\n`);
  process.stdout.write(`format   : fenced replies ${baseFenced}/${summary.items} -> ${candFenced}/${summary.items}`
    + ` (${formatFlips} flipped)\n`);
  process.stdout.write(`capability: items ${baseItems} -> ${candItems} (${summary.capability.itemDelta >= 0 ? "+" : ""}${summary.capability.itemDelta}),`
    + ` checks ${summary.capability.baseChecks} -> ${summary.capability.candChecks}\n`);
  if (changed.length) {
    process.stdout.write(`changed: ${changed.map((entry) => `${entry.id} ${entry.base}->${entry.cand}`).join(", ")}\n`);
  }
  process.stdout.write(`\n${summary.verdict}\n`);
}
process.exit(0);
