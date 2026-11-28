// Two assumptions underpin every item-level claim here: a score can be
// re-verified from saved text, and greedy decoding is reproducible. Both were
// untested until ADR-091 measured them, so both are pinned now.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("the train-split scorer always saves its generations", async () => {
  const src = readFileSync(path.join(ROOT, "eval", "score_gguf_file.mjs"), "utf8");
  assert.match(src, /const saveGens = true;/, "generation capture must be unconditional");
  assert.ok(!/Object\.hasOwn\(args, "save-gens"\)/.test(src),
    "a --save-gens opt-in would leave selection scores unverifiable");
});

test("two identical decodes of the same items produce byte-identical text", (t) => {
  const a = path.join(ROOT, "runs", "gens", "det-probe-a.json");
  const b = path.join(ROOT, "runs", "gens", "det-probe-b.json");
  if (!existsSync(a) || !existsSync(b)) {
    t.skip("determinism probe artifacts are gitignored run output");
    return;
  }
  const left = JSON.parse(readFileSync(a, "utf8"));
  const right = JSON.parse(readFileSync(b, "utf8"));
  assert.equal(left.gens.length, right.gens.length);
  assert.ok(left.gens.length > 0);
  for (let i = 0; i < left.gens.length; i += 1) {
    assert.equal(left.gens[i].id, right.gens[i].id);
    assert.equal(left.gens[i].text, right.gens[i].text,
      `greedy decode diverged on ${left.gens[i].id}: the wall relies on reproducibility`);
  }
});
