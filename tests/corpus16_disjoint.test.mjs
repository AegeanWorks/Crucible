// A capability corpus may teach the same skills as a wall, but it must not share
// the wall's items, entry names, prompts, or reference code - otherwise the run
// measures memorization again (the run-15 failure, ADR-088). This pins the
// disjointness measured for the run-16 corpus.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CORPUS = path.join(ROOT, "runs", "corpus", "run16.combined.json");
const norm = (text) => String(text || "").toLowerCase().replace(/\s+/g, " ").trim();

test("the run-16 corpus shares no id, entry, prompt or code with wall v16", async (t) => {
  if (!existsSync(CORPUS)) {
    t.skip("run-16 corpus is gitignored run output");
    return;
  }
  const corpus = JSON.parse(readFileSync(CORPUS, "utf8"));
  const items = (await import(pathToFileURL(path.join(ROOT, "eval", "v16-code-items.mjs")).href)).V16_CODE_ITEMS;
  const suite = await import(pathToFileURL(path.join(ROOT, ".grader", "modelduck-v17", "benchmarks", "suite.mjs")).href);

  const wallIds = new Set(items.map((item) => item.id));
  const wallEntries = new Set(items.map((item) => item.checks.find((c) => c.type === "jsTests").entry));
  const wallPrompts = new Set(items.map((item) => norm(item.prompt)));
  const suitePrompts = new Set(suite.PROMPTS.map((prompt) => norm(prompt.prompt)));
  const wallCode = new Set(items.map((item) => item.ref.replace(/\s+/g, " ")));

  assert.deepEqual(corpus.filter((row) => wallIds.has(row.id)).map((row) => row.id), []);
  assert.equal(corpus.filter((row) => wallEntries.has(row.checks[0].entry)).length, 0,
    "a shared entry name lets the model see the wall's own function");
  assert.deepEqual(corpus.filter((row) => wallPrompts.has(norm(row.prompt)) || suitePrompts.has(norm(row.prompt))).map((row) => row.id), []);
  assert.deepEqual(corpus.filter((row) => wallCode.has(row.text.replace(/\s+/g, " "))).map((row) => row.id), []);
});

test("the run-16 corpus passes the degenerate gate", () => {
  if (!existsSync(CORPUS)) return;
  const r = spawnSync(process.execPath, [
    "scripts/audit_wall_mutants.mjs", "--corpus", "runs/corpus/run16.combined.json", "--degenerate-only",
  ], { cwd: ROOT, encoding: "utf8", timeout: 300000, windowsHide: true });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /0 row\(s\) have a single expectation class/);
});
