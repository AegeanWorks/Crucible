// Report a wall's discriminating structure from saved scores: items every arm
// passes (ceiling), items no arm passes (floor), and items that ever flip
// (usable). A bar larger than the usable surface cannot be cleared no matter
// what the candidate does - run-15's +4-of-20 demanded a 100% sweep of only four
// movable items (ADR-095).
//
// Read-only. Exit 0 = usable surface strictly exceeds the requested bar;
// 1 = the bar is unreachable or the inputs are unusable; 2 = misuse.
// Usage: node scripts/wall_structure.mjs --scores runs/score-v15-base-f16.json,runs/score-v15-base-q8.json
//          [--bar 4] [--json]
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
  process.stdout.write("Usage: node scripts/wall_structure.mjs --scores <a.json,b.json> [--bar 4] [--json]\n");
  process.exit(0);
}
const VALUED = new Set(["--scores", "--bar"]);
const unknown = ARGS.find((a, i) => a !== "--json" && !VALUED.has(a) && !VALUED.has(ARGS[i - 1]));
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/wall_structure.mjs --scores <a.json,b.json> [--bar 4] [--json]\n`);
  process.exit(2);
}
const scoresArg = value("--scores");
if (!scoresArg) {
  process.stderr.write("Why: --scores is required. Fix: pass two or more saved score JSON paths, comma-separated.\n");
  process.exit(2);
}
const bar = Number(value("--bar") ?? 0);
if (!Number.isInteger(bar) || bar < 0) {
  process.stderr.write("Why: --bar must be a non-negative integer.\n");
  process.exit(2);
}

const files = scoresArg.split(",").map((s) => s.trim()).filter(Boolean);
if (files.length < 2) {
  process.stderr.write("Why: a structure report needs at least two arms. Fix: --scores a.json,b.json\n");
  process.exit(2);
}

const loaded = [];
for (const rel of files) {
  const abs = path.resolve(ROOT, rel);
  if (!abs.startsWith(ROOT)) {
    process.stderr.write(`Why: score path must stay inside the project (got ${rel}).\n`);
    process.exit(2);
  }
  let score;
  try {
    score = JSON.parse(readFileSync(abs, "utf8"));
  } catch {
    process.stderr.write(`Why: cannot read ${rel}.\nFix: pass an existing runs/score-*.json.\n`);
    process.exit(1);
  }
  if (!score.outcomes || typeof score.outcomes !== "object") {
    process.stderr.write(`Why: ${rel} has no per-item outcomes.\n`);
    process.exit(1);
  }
  loaded.push({ file: rel, score });
}

const ids = [...new Set(loaded.flatMap(({ score }) => Object.keys(score.outcomes)))].sort();
const rows = ids.map((id) => {
  const cell = loaded.map(({ score }) => ({
    passed: score.outcomes[id] === true,
    checks: score.outcomeChecks?.[id] ?? (score.outcomes[id] === true ? "1/1" : "0/1"),
  }));
  const passes = cell.filter((entry) => entry.passed).length;
  const kind = passes === cell.length ? "ceiling" : passes === 0 ? "floor" : "usable";
  return { id, kind, passes, arms: cell.length, checks: cell.map((entry) => entry.checks) };
});

const ceiling = rows.filter((row) => row.kind === "ceiling");
const floor = rows.filter((row) => row.kind === "floor");
const usable = rows.filter((row) => row.kind === "usable");
const summary = {
  arms: loaded.map((entry) => entry.file),
  items: rows.length,
  ceiling: { count: ceiling.length, ids: ceiling.map((row) => row.id) },
  floor: { count: floor.length, ids: floor.map((row) => row.id) },
  usable: { count: usable.length, ids: usable.map((row) => row.id) },
  usableShare: rows.length ? Number((usable.length / rows.length).toFixed(3)) : 0,
  bar,
  barReachable: bar > 0 ? usable.length >= bar : true,
  barRequiresFullSweep: bar > 0 && usable.length > 0 ? bar >= usable.length : false,
  barShareOfUsable: bar > 0 && usable.length ? Number((bar / usable.length).toFixed(3)) : null,
  verdict: bar === 0
    ? `${usable.length} of ${rows.length} items can move between arms`
    : usable.length < bar
      ? `a +${bar} bar is unreachable: only ${usable.length} item(s) can move`
      : bar === usable.length
        ? `a +${bar} bar requires a full sweep of all ${usable.length} movable items - no headroom`
        : `a +${bar} bar needs ${bar}/${usable.length} of the movable items`,
};

if (ARGS.includes("--json")) {
  process.stdout.write(`${JSON.stringify({ ...summary, rows }, null, 2)}\n`);
} else {
  for (const group of [["ceiling", ceiling], ["usable", usable], ["floor", floor]]) {
    const [name, list] = group;
    process.stdout.write(`${name.padEnd(8)} ${String(list.length).padStart(2)}  `
      + `${list.map((row) => `${row.id}[${row.checks.join(" ")}]`).join(" ")}\n`);
  }
  process.stdout.write(`\n${summary.verdict}\n`);
}
process.exit(bar === 0 || usable.length > bar ? 0 : 1);
