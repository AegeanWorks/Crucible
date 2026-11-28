// Resolve the ModelDuck grader tree. Every pin names its grader commit
// (`graderCommit`), so a materialized tree at `.grader/modelduck-<sha8>` is
// preferred over the moving sibling checkout: freeze checks and reference tests
// keep verifying the pinned exam rather than whatever ModelDuck HEAD is. The
// legacy `.grader/modelduck-v17` name still resolves, and CRUCIBLE_MODELDUCK
// overrides both for tests and alternate checkouts.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SUITE = path.join("benchmarks", "suite.mjs");
const LEGACY_DIR = path.join(".grader", "modelduck-v17");

function pinDirs(root) {
  let names = [];
  try {
    names = readdirSync(path.join(root, "data"));
  } catch {
    return [];
  }
  // Highest pin number first: the newest registered exam decides the tree.
  const pins = names
    .filter((name) => /^grader\.pin\d+\.json$/.test(name))
    .sort((left, right) => Number(right.match(/\d+/)[0]) - Number(left.match(/\d+/)[0]));
  const dirs = [];
  for (const name of pins) {
    try {
      const pin = JSON.parse(readFileSync(path.join(root, "data", name), "utf8"));
      const commit = String(pin.graderCommit ?? "");
      if (!/^[0-9a-f]{8,40}$/i.test(commit)) continue;
      const dir = path.join(root, ".grader", `modelduck-${commit.slice(0, 8).toLowerCase()}`);
      if (!dirs.includes(dir)) dirs.push(dir);
    } catch {
      // A malformed pin must not hide a later, valid one.
    }
  }
  return dirs;
}

export function resolveDuckRoot({ root, env = process.env } = {}) {
  const base = path.resolve(root);
  const override = env.CRUCIBLE_MODELDUCK;
  if (override) return path.resolve(override);
  for (const dir of pinDirs(base)) {
    if (existsSync(path.join(dir, SUITE))) return dir;
  }
  const legacy = path.join(base, LEGACY_DIR);
  if (existsSync(path.join(legacy, SUITE))) return legacy;
  return path.resolve(base, "..", "modelduck");
}

let cached = null;

export function duckRoot() {
  const override = process.env.CRUCIBLE_MODELDUCK;
  if (override) return path.resolve(override);
  if (cached === null) cached = resolveDuckRoot({ root: ROOT });
  return cached;
}
