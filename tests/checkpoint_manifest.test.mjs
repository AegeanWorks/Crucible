import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("checkpoint report declares every reproducibility field", async () => {
  const src = await readFile(path.join(ROOT, "train", "sft.py"), "utf8");
  for (const field of [
    "base_revision", "corpus", "corpus_manifest_sha", "config_sha",
    "grader_pin_sha", "chat_template_sha", "adapter_sha", "roundtrip",
    "seed", "suiteVersion", "taskHash", "testHash", "epochs", "micro",
    "batches_per_epoch", "losses", "fixed_first_loss", "fixed_last_loss",
  ]) {
    assert.ok(src.includes(`"${field}"`), `missing report field ${field}`);
  }
});

test("holdout scorer is human-gated, one-shot, and audited", async () => {
  const src = await readFile(path.join(ROOT, "eval", "score_holdout.sh"), "utf8");
  assert.match(src, /HOLDOUT_APPROVER/);
  assert.match(src, /holdout_audit\.jsonl/);
  assert.match(src, /already scored|audit already records/);
  assert.match(src, /gen_hf\.py[\s\S]*--split holdout/);
});

test("sft corpus gate refuses unfrozen data and non-train IDs", async () => {
  const src = await readFile(path.join(ROOT, "train", "sft.py"), "utf8");
  assert.match(src, /corpus\.manifest\.json/);
  assert.match(src, /non-train ID in corpus/);
  assert.match(src, /corpus manifest does not match/);
});

test("gen_hf holdout path requires the human approver", async () => {
  const src = await readFile(path.join(ROOT, "train", "gen_hf.py"), "utf8");
  assert.match(src, /HOLDOUT_APPROVER/);
  assert.match(src, /holdout generation needs a human approver/);
});
