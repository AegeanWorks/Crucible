// The preflight exists so a memory window is not wasted discovering a missing
// prerequisite hours into training. These tests pin its contract, not the host's
// current state: the gates must be present and ordered, a spent tag must be
// refused, and misuse must exit 2.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (args) => spawnSync(process.execPath, ["scripts/preflight_arms.mjs", ...args], {
  cwd: ROOT, encoding: "utf8", timeout: 300000, windowsHide: true,
});

test("preflight rejects unknown flags and reports Why/Fix", () => {
  const r = run(["--bogus"]);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /Why:/);
  assert.match(r.stderr, /Fix:/);
});

test("preflight covers every precondition the deferred arms depend on", () => {
  const r = run(["--json"]);
  assert.ok([0, 1].includes(r.status), r.stderr);
  const summary = JSON.parse(r.stdout);
  assert.deepEqual(summary.checks.map((entry) => entry.name), [
    "memory", "corpus", "hf-snapshot", "training-stack",
    "merge-tool", "gguf-converter", "disk", "tag-namespace",
    "selection-split", "v16-wall",
  ]);
  // Every command in the plan must be one the repository actually owns.
  assert.equal(summary.plan.length, 11);
  for (const step of summary.plan) {
    assert.match(step, /train\/sft\.py|train\/merge_adapter\.py|convert_hf_to_gguf\.py|eval\/score_v16\.mjs|eval\/regrade_saved\.mjs|eval\/score_gguf_file\.mjs|scripts\/audit_selection_split\.mjs/);
  }
  // Whether it is ready depends on host memory, but a blocked run must say why.
  if (!summary.ready) assert.ok(summary.blocked.length > 0);
});

test("preflight refuses a tag whose holdout namespace is already spent", () => {
  // base-f16 is a real, spent v15 tag from the run-15 base arms.
  const r = run(["--tag", "base-f16", "--json"]);
  const summary = JSON.parse(r.stdout);
  const tagCheck = summary.checks.find((entry) => entry.name === "tag-namespace");
  assert.equal(tagCheck.ok, false, "a spent tag must be refused before training starts");
  assert.match(tagCheck.detail, /already used/);
});
