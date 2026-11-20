// The speculation benchmark is a serving-path tool, not part of any exam. These
// tests pin only its contract, so it cannot be mistaken for a scorer or silently
// start decoding wall items.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = "scripts/bench_speculation.mjs";

test("the speculation benchmark rejects unknown flags and bad draft sizes", () => {
  const bogus = spawnSync(process.execPath, [SCRIPT, "--bogus"], { cwd: ROOT, encoding: "utf8", timeout: 60000 });
  assert.equal(bogus.status, 2, bogus.stdout + bogus.stderr);
  assert.match(bogus.stderr, /Why:/);
  const badDraft = spawnSync(process.execPath, [SCRIPT, "--max-draft", "abc"], { cwd: ROOT, encoding: "utf8", timeout: 60000 });
  assert.equal(badDraft.status, 2, badDraft.stdout + badDraft.stderr);
});

test("the benchmark decodes train-split prompts only and never a wall", async () => {
  const src = await readFile(path.join(ROOT, SCRIPT), "utf8");
  assert.match(src, /train2\.manifest\.json/);
  assert.ok(!/v15-code-items|holdout/i.test(src), "the benchmark must not reach a holdout or wall item set");
  assert.match(src, /run\(\{ draftMax: 0 \}\)/);
});
