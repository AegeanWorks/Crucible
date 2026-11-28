import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";
import { evaluateReference } from "./support/reference.mjs";
import { V5_CODE_ITEMS } from "../eval/v5-code-items.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DUCK = duckRoot();

test("v5 has 20 unique, non-suite items and all references pass", async () => {
  const suite = await import(pathToFileURL(path.join(DUCK, "benchmarks", "suite.mjs")).href);
  const suiteIds = new Set(suite.PROMPTS.map((p) => p.id));
  assert.equal(V5_CODE_ITEMS.length, 20);
  assert.equal(new Set(V5_CODE_ITEMS.map((i) => i.id)).size, 20);
  for (const item of V5_CODE_ITEMS) {
    assert.ok(!suiteIds.has(item.id));
    const ev = await evaluateReference(suite, item, item.ref);
    assert.equal(ev.passed, ev.total, `${item.id}: ${ev.passed}/${ev.total}`);
  }
});

test("v5 pin5 pins the live manifest and item hash", async () => {
  const pin = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin5.json"), "utf8"));
  const manifestText = await readFile(path.join(ROOT, "data", "v5-code.manifest.json"), "utf8");
  const sha = (x) => createHash("sha256").update(x).digest("hex");
  assert.equal(pin.pinName, "crucible-grader-v5");
  assert.equal(pin.v5CodeManifestSha256, sha(manifestText));
  assert.equal(pin.v5TestHash, sha(JSON.stringify(V5_CODE_ITEMS.map(({ ref, ...rest }) => rest))));
});
