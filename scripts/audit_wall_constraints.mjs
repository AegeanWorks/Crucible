// A wall whose prompts state an output constraint ("Reply with code only") but
// whose checks only execute code cannot score that constraint: an adapter that
// satisfies it earns nothing (ADR-097). This reports, per wall, how many items
// enforce a format constraint versus merely executing the reply.
//
// Read-only. Exit 0 = every constraint stated by the wall is enforced by at
// least one item; 1 = an unenforced constraint; 2 = misuse.
// Usage: node scripts/audit_wall_constraints.mjs [--wall v15] [--json]
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ARGS = process.argv.slice(2);
const value = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : null;
};
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node scripts/audit_wall_constraints.mjs [--wall v15] [--json]\n");
  process.exit(0);
}
const unknown = ARGS.find((a, i) => a !== "--json" && a !== "--wall" && ARGS[i - 1] !== "--wall");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/audit_wall_constraints.mjs [--wall v15] [--json]\n`);
  process.exit(2);
}
const wall = value("--wall") ?? "v15";
if (!/^v\d+$/.test(wall)) {
  process.stderr.write(`Why: --wall must look like v15.\n`);
  process.exit(2);
}

const mod = await import(pathToFileURL(path.join(ROOT, "eval", `${wall}-code-items.mjs`)).href);
const items = mod[`${wall.toUpperCase()}_CODE_ITEMS`];
if (!Array.isArray(items)) {
  process.stderr.write(`Why: ${wall}-code-items.mjs does not export ${wall.toUpperCase()}_CODE_ITEMS.\n`);
  process.exit(2);
}

// Constraints a prompt can state, and the check type that would enforce each.
const CONSTRAINTS = [
  { id: "code-only", prompt: /reply with code only/i, enforcedBy: "regex",
    why: "the prompt forbids prose/fences, so a text check must inspect the reply" },
  { id: "no-explanation", prompt: /do not explain/i, enforcedBy: "regex",
    why: "the prompt forbids explanation, so a text check must inspect the reply" },
];

const perItem = items.map((item) => {
  const types = new Set(item.checks.map((check) => check.type));
  const stated = CONSTRAINTS.filter((c) => c.prompt.test(item.prompt)).map((c) => c.id);
  const enforces = CONSTRAINTS.filter((c) => c.prompt.test(item.prompt) && types.has(c.enforcedBy)).map((c) => c.id);
  return { id: item.id, checkTypes: [...types], stated, enforces };
});

const statedOverall = [...new Set(perItem.flatMap((entry) => entry.stated))];
const enforcedOverall = [...new Set(perItem.flatMap((entry) => entry.enforces))];
const unenforced = statedOverall.filter((id) => !enforcedOverall.includes(id));
const formatItems = perItem.filter((entry) => entry.checkTypes.some((type) => type !== "jsTests")).length;

const summary = {
  wall,
  items: items.length,
  checkTypes: [...new Set(perItem.flatMap((entry) => entry.checkTypes))].sort(),
  formatSensitiveItems: formatItems,
  statedConstraints: statedOverall,
  enforcedConstraints: enforcedOverall,
  unenforced,
  verdict: unenforced.length === 0
    ? "every stated output constraint is enforced by at least one item"
    : `unmeasured constraint(s): ${unenforced.join(", ")} - ${formatItems}/${items.length} items inspect format`,
};

if (ARGS.includes("--json")) {
  process.stdout.write(`${JSON.stringify({ ...summary, perItem }, null, 2)}\n`);
} else {
  process.stdout.write(`wall ${wall}: ${items.length} items, check types ${summary.checkTypes.join("+")}\n`);
  process.stdout.write(`format-sensitive items: ${formatItems}/${items.length}\n`);
  process.stdout.write(`constraints stated: ${statedOverall.join(", ") || "(none)"}\n`);
  process.stdout.write(`constraints enforced: ${enforcedOverall.join(", ") || "(none)"}\n`);
  for (const constraint of CONSTRAINTS.filter((c) => unenforced.includes(c.id))) {
    process.stdout.write(`  ${constraint.id}: ${constraint.why}\n`);
  }
  process.stdout.write(`\n${summary.verdict}\n`);
}
process.exit(unenforced.length === 0 ? 0 : 1);
