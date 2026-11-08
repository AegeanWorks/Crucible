import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("GGUF scorer is human-gated for holdout and records hashes", async () => {
  const src = await readFile(path.join(ROOT, "eval", "score_gguf_file.mjs"), "utf8");
  assert.match(src, /HOLDOUT_APPROVER/);
  assert.match(src, /fileSha256/);
  assert.match(src, /holdout_audit\.jsonl/);
  assert.match(src, /qualityPerGB/);
  assert.match(src, /contextSize/);
});

test("GGUF scorer --help exits 0 without touching runs", () => {
  const r = spawnSync("node", ["eval/score_gguf_file.mjs", "--help"], { cwd: ROOT, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Usage:/);
});
