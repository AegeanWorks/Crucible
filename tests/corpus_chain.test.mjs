// The README's corpus chain is the only documented way to regenerate the
// gitignored run output that the `--check` modes need. A cold rebuild from that
// exact order reproduced all twelve files byte-for-byte (ADR-087), so the order
// is a verified fact, not a suggestion - keep it that way.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHAIN = [
  "train/rebuild_corpus.mjs",
  "train/restore_refs.mjs",
  "train/gen_skill_corpus.mjs",
  "train/gen_retention_corpus.mjs",
  "train/assemble_run8.mjs",
  "train/gen_run10_broad.mjs",
  "train/gen_run13_dp.mjs",
  "train/gen_run14_dp2.mjs",
];

test("the README documents the corpus chain in dependency order", () => {
  const readme = readFileSync(path.join(ROOT, "README.md"), "utf8");
  const start = readme.indexOf("node train/rebuild_corpus.mjs");
  assert.ok(start > 0, "README must document the corpus chain");
  const documented = readme.slice(start).split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("node train/"))
    .map((line) => line.split(/\s+/)[1])
    .slice(0, CHAIN.length);
  assert.deepEqual(documented, CHAIN);
});

test("every script in the chain exists and rejects unknown flags", () => {
  const missing = CHAIN.filter((rel) => !existsSync(path.join(ROOT, rel)));
  assert.deepEqual(missing, []);
  const noStrict = [];
  for (const rel of CHAIN) {
    const src = readFileSync(path.join(ROOT, rel), "utf8");
    if (!/unknown flag/i.test(src)) noStrict.push(rel);
  }
  assert.deepEqual(noStrict, [], "a chain step without strict flags could rewrite a tracked manifest past a typo");
});

test("each chain step's recorded identity is named in the README", () => {
  const readme = readFileSync(path.join(ROOT, "README.md"), "utf8");
  for (const sha of ["c794136f", "09b27ee9", "966b2a84", "5413d466", "bb3d383a", "4e3e357b"]) {
    assert.ok(readme.includes(sha), `README must name the ${sha} identity its chain reproduces`);
  }
});
