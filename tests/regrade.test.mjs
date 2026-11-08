import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("saved-text regrader has a no-write help contract", () => {
  const r = spawnSync("node", ["eval/regrade_saved.mjs", "--help"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Usage:/);
});

test("saved-text regrader never loads a model or decodes", async () => {
  const src = await readFile(path.join(ROOT, "eval", "regrade_saved.mjs"), "utf8");
  assert.match(src, /evaluateResponse/);
  assert.match(src, /verifyPin/);
  assert.ok(!src.includes("LlamaEngine"));
  assert.ok(!src.includes("model.generate"));
  assert.ok(!src.includes("engine.chat"));
});
