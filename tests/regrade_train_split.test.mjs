// Train-split and selection scores must be regradable too. They use suite task
// IDs (`javascript`, `css`, ...), while a wall pin names only the wall's own
// items, so the regrader has to fall back to the pinned suite. Without this the
// run-15 selection and the clean-split baseline could not be audited even after
// their texts were saved (ADR-092).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GENS = path.join(ROOT, "runs", "gens", "det-probe-a.json");
const SCORE = path.join(ROOT, "runs", "score-det-probe-a.json");

test("the regrader falls back to the pinned suite for non-wall IDs", async () => {
  const src = readFileSync(path.join(ROOT, "eval", "regrade_saved.mjs"), "utf8");
  assert.match(src, /byId\.get\(g\.id\) \?\? suiteById\.get\(g\.id\)/,
    "a wall-only lookup would refuse train-split IDs");
  assert.match(src, /const suiteById = new Map\(suite\.PROMPTS\.map/);
});

test("a saved train-split score regrades to exact agreement", (t) => {
  if (!existsSync(GENS) || !existsSync(SCORE)) {
    t.skip("determinism-probe artifacts are gitignored run output");
    return;
  }
  const r = spawnSync(process.execPath, [
    "eval/regrade_saved.mjs",
    "--tag", "det-a-test",
    "--gens", "runs/gens/det-probe-a.json",
    "--score", "runs/score-det-probe-a.json",
    "--pin", "data/grader.pin15.json",
  ], { cwd: ROOT, encoding: "utf8", timeout: 300000, windowsHide: true });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const out = JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
  assert.equal(out.split, "train2");
  assert.equal(out.agreementRate, 100);
  assert.equal(out.regradedPassed, out.recordedPassed);
  assert.equal(out.checkTotal > 0, true);
});
