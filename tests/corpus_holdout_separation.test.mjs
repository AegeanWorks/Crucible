// The corpus the trainer actually reads must never contain a sealed holdout ID.
// The existing disjointness test checks data/corpus.manifest.json (the 76 teacher
// IDs); this one checks the real combined files, including every synthetic row,
// because those are what sft.py trains on. A leak here would invalidate every
// wall result produced by the resulting model.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (rel) => JSON.parse(readFileSync(path.join(ROOT, rel), "utf8"));
const CORPUS_FILES = [
  "runs/corpus/run8.combined.json",
  "runs/corpus/run10.combined.json",
  "runs/corpus/run13.combined.json",
  "runs/corpus/run14.combined.json",
];

test("no combined corpus row carries a sealed holdout ID", (t) => {
  const present = CORPUS_FILES.filter((rel) => existsSync(path.join(ROOT, rel)));
  if (!present.length) {
    t.skip("combined corpora are gitignored run output");
    return;
  }
  const v1 = readJson(".sealed/holdout.ids.json");
  const v2 = readJson(".sealed/holdout2.ids.json");
  const sealed = new Set([
    ...Object.values(v1.holdoutIds).flat(),
    ...Object.values(v2.holdoutIds).flat(),
  ]);
  assert.ok(sealed.size > 0, "the sealed holds must not be empty");
  const leaks = [];
  for (const rel of present) {
    for (const row of readJson(rel)) {
      if (sealed.has(row.id)) leaks.push(`${rel}:${row.id}`);
    }
  }
  assert.deepEqual(leaks, [], "a corpus row must never be a holdout item");
});

test("the teacher manifest IDs are disjoint from both sealed holds", (t) => {
  if (!existsSync(path.join(ROOT, ".sealed", "holdout2.ids.json"))) {
    t.skip("sealed holds are gitignored");
    return;
  }
  const corpus = readJson("data/corpus.manifest.json");
  const v1 = readJson(".sealed/holdout.ids.json");
  const v2 = readJson(".sealed/holdout2.ids.json");
  const sealed = new Set([
    ...Object.values(v1.holdoutIds).flat(),
    ...Object.values(v2.holdoutIds).flat(),
  ]);
  const overlap = corpus.ids.filter((id) => sealed.has(id));
  assert.deepEqual(overlap, []);
});
