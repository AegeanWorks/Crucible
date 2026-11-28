// One pre-freeze gate for a wall, running the three static audits that this
// project's review established as acceptance criteria:
//
//   1. mutation survival   - would a wrong implementation still pass? (ADR-081)
//   2. constraint coverage - is every output constraint the prompt states actually
//                            checked? (ADR-097)
//   3. free checks         - how many checks does a constant implementation bank? (ADR-099)
//
// They were separate commands, which is exactly how a criterion gets skipped.
// Each must also be reviewed against a *measured* base before a bar is set, so
// this prints the usable surface when saved scores are supplied (ADR-095).
//
// Read-only: no model, no registered writes. Exit 0 = wall is freeze-ready;
// 1 = at least one criterion fails; 2 = misuse.
// Usage: node scripts/wall_gate.mjs [--wall v15] [--scores a.json,b.json,...] [--bar N] [--json]
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ARGS = process.argv.slice(2);
const value = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : null;
};
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node scripts/wall_gate.mjs [--wall v15] [--scores a.json,b.json] [--bar N] [--json]\n");
  process.exit(0);
}
const VALUED = new Set(["--wall", "--scores", "--bar"]);
const unknown = ARGS.find((a, i) => a !== "--json" && !VALUED.has(a) && !VALUED.has(ARGS[i - 1]));
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/wall_gate.mjs [--wall v15] [--scores a.json,b.json] [--bar N] [--json]\n`);
  process.exit(2);
}
const wall = value("--wall") ?? "v15";
if (!/^v\d+$/.test(wall)) {
  process.stderr.write("Why: --wall must look like v15.\n");
  process.exit(2);
}
const scoresArg = value("--scores");
const barValue = value("--bar");
if (barValue !== null && (!/^\d+$/.test(barValue) || Number(barValue) < 0)) {
  process.stderr.write("Why: --bar must be a non-negative integer.\n");
  process.exit(2);
}

const run = (script, args) => {
  const result = spawnSync(process.execPath, [path.join("scripts", script), ...args], {
    cwd: ROOT, encoding: "utf8", timeout: 600000, windowsHide: true,
  });
  let parsed = null;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    parsed = null;
  }
  return { status: result.status, json: parsed, stderr: String(result.stderr ?? "").trim() };
};

const checks = [];

// 1. Mutation survival.
{
  const r = run("audit_wall_mutants.mjs", ["--wall", wall, "--json"]);
  const survivors = r.json?.totalSurvivors ?? null;
  const weak = r.json?.weak?.length ?? null;
  checks.push({
    name: "mutants",
    passed: r.status === 0,
    detail: survivors === null
      ? `audit failed: ${r.stderr.split("\n").pop() || r.status}`
      : `${survivors} survivor(s) over ${r.json.mutantsApplied} mutants across ${r.json.items} items`
        + `${weak ? `; weak items: ${r.json.weak.map((entry) => entry.id).join(", ")}` : ""}`,
    fix: "make every mutant fail: a wrong implementation must not pass",
  });
}

// 2. Constraint coverage.
{
  const r = run("audit_wall_constraints.mjs", ["--wall", wall, "--json"]);
  const unenforced = r.json?.unenforced ?? null;
  checks.push({
    name: "constraints",
    passed: r.status === 0,
    detail: unenforced === null
      ? `audit failed: ${r.stderr.split("\n").pop() || r.status}`
      : `stated ${(r.json.statedConstraints ?? []).join(", ") || "(none)"}; enforced `
        + `${(r.json.enforcedConstraints ?? []).join(", ") || "(none)"}; `
        + `format-sensitive items ${r.json.formatSensitiveItems}/${r.json.items}`,
    fix: "add at least one item whose check inspects the constraint the prompt states",
  });
}

// 3. Free checks.
{
  const r = run("audit_check_discrimination.mjs", ["--wall", wall, "--json"]);
  const free = r.json?.freeChecks ?? null;
  checks.push({
    name: "free-checks",
    passed: r.status === 0,
    detail: free === null
      ? `audit failed: ${r.stderr.split("\n").pop() || r.status}`
      : `${free}/${r.json.checks} checks (${Math.round(100 * r.json.freeShare)}%) are banked by a constant`
        + `${r.json.itemsWithFreeChecks ? `; ${r.json.itemsWithFreeChecks} item(s) affected` : ""}`,
    fix: "each item needs at least one case per direction so no constant scores",
  });
}

// 4. Bar size against the measured surface, only when scores are provided.
if (scoresArg) {
  if (barValue === null) {
    process.stderr.write("Why: --scores needs --bar to be useful.\n");
    process.exit(2);
  }
  const r = run("wall_structure.mjs", ["--scores", scoresArg, "--bar", barValue, "--json"]);
  const usable = r.json?.usable?.count ?? null;
  checks.push({
    name: "bar-size",
    passed: r.status === 0,
    detail: usable === null
      ? `analysis failed: ${r.stderr.split("\n").pop() || r.status}`
      : `${r.json.verdict} (ceiling ${r.json.ceiling.count}, usable ${usable}, floor ${r.json.floor.count} of ${r.json.items})`,
    fix: "size the bar below the movable surface, or widen the wall",
  });
}

const ready = checks.every((entry) => entry.passed);
const failed = checks.filter((entry) => !entry.passed).map((entry) => entry.name);
const summary = { wall, ready, checks, failed };

if (ARGS.includes("--json")) {
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
} else {
  for (const entry of checks) {
    process.stdout.write(`${(entry.passed ? "ok  " : "FAIL").padEnd(5)} ${entry.name.padEnd(12)} ${entry.detail}\n`);
    if (!entry.passed) process.stdout.write(`      fix: ${entry.fix}\n`);
  }
  process.stdout.write(`\n${ready
    ? `wall ${wall} passes every pre-freeze criterion`
    : `wall ${wall} is NOT freeze-ready: ${failed.join(", ")}`}\n`);
}
process.exit(ready ? 0 : 1);
