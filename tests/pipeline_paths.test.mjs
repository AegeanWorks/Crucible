// The merge step writes checkpoints/<out>/, so every documented conversion must
// hand the converter that path. A smoke run of the chain caught the mismatch
// (ADR-086); these assertions keep it from coming back.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("preflight hands the converter checkpoints/<out> for both quantizations", async () => {
  const src = await readFile(path.join(ROOT, "scripts", "preflight_arms.mjs"), "utf8");
  const conversions = src.split("\n").filter((line) => line.includes("${converter}") && line.includes("--outfile"));
  assert.equal(conversions.length, 2, "expected an F16 and a Q8_0 conversion");
  for (const line of conversions) {
    assert.match(line, /checkpoints\/train-\$\{TAG\}<best>-merged/, line.trim().slice(0, 80));
  }
});

test("README names the merged path the converter actually needs", async () => {
  const readme = await readFile(path.join(ROOT, "README.md"), "utf8");
  assert.match(readme, /merge writes checkpoints\/<out>\//);
  assert.match(readme, /convert_hf_to_gguf\.py checkpoints\/train-run5a-merged/);
});

test("merge_adapter documents its checkpoints/ output convention in code", async () => {
  const src = await readFile(path.join(ROOT, "train", "merge_adapter.py"), "utf8");
  assert.match(src, /Writes checkpoints\/<out>\//);
  assert.match(src, /out = os\.path\.join\(root, "checkpoints", a\.out\)/);
});
