import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCORE = path.join(ROOT, "runs", "score-v15-base-q8.json");
const GENS = path.join(ROOT, "runs", "gens", "v15-base-q8.json");

function fixture(t) {
  // The saved v15 artifacts are gitignored run output; without them the
  // coverage rule cannot be exercised, so the test reports as skipped.
  let score, gens;
  try {
    score = JSON.parse(readFileSync(SCORE, "utf8"));
    gens = JSON.parse(readFileSync(GENS, "utf8"));
  } catch {
    t.skip("saved v15 run artifacts are absent (gitignored)");
    return null;
  }
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-regrade-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "gens"), { recursive: true });
  writeFileSync(path.join(dir, "score.json"), JSON.stringify(score), "utf8");
  return { dir, score, gens };
}

const regrade = (dir, gensName) => spawnSync(process.execPath, [
  "eval/regrade_saved.mjs",
  "--tag", `coverage-${gensName}`,
  "--gens", path.join(dir, "gens", `${gensName}.json`),
  "--score", path.join(dir, "score.json"),
  "--pin", "data/grader.pin15.json",
], { cwd: ROOT, encoding: "utf8", timeout: 120000, windowsHide: true });

test("a truncated saved-text set is refused instead of reporting agreement", (t) => {
  const f = fixture(t);
  if (!f) return;
  const truncated = { ...f.gens, gens: f.gens.gens.slice(0, Math.max(1, f.gens.gens.length - 8)) };
  writeFileSync(path.join(f.dir, "gens", "trunc.json"), JSON.stringify(truncated), "utf8");
  const r = regrade(f.dir, "trunc");
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /do not cover the scored items/);
  assert.match(r.stderr, /missing /);
});

test("a duplicated saved-text file is refused instead of reporting agreement", (t) => {
  const f = fixture(t);
  if (!f) return;
  const dup = { ...f.gens, gens: [...f.gens.gens.slice(0, -1), f.gens.gens[0]] };
  writeFileSync(path.join(f.dir, "gens", "dup.json"), JSON.stringify(dup), "utf8");
  const r = regrade(f.dir, "dup");
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /do not cover the scored items/);
});

test("the full saved-text set still regrades to exact agreement", (t) => {
  const f = fixture(t);
  if (!f) return;
  writeFileSync(path.join(f.dir, "gens", "full.json"), JSON.stringify(f.gens), "utf8");
  const r = regrade(f.dir, "full");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
  assert.equal(out.items, f.gens.gens.length);
  assert.equal(out.mismatches.length, 0);
  assert.equal(out.regradedPassed, f.score.passed);
  assert.equal(out.checkTotal, f.score.checkTotal);
});
