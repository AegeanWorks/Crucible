import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";
import { evaluateReference } from "./support/reference.mjs";

import { V13_CODE_ITEMS } from "../eval/v13-code-items.mjs";
import { V3_CODE_ITEMS } from "../eval/v3-code-items.mjs";
import { V4_CODE_ITEMS } from "../eval/v4-code-items.mjs";
import { V5_CODE_ITEMS } from "../eval/v5-code-items.mjs";
import { V6_CODE_ITEMS } from "../eval/v6-code-items.mjs";
import { V7_CODE_ITEMS } from "../eval/v7-code-items.mjs";
import { V8_CODE_ITEMS } from "../eval/v8-code-items.mjs";
import { V9_CODE_ITEMS } from "../eval/v9-code-items.mjs";
import { V10_CODE_ITEMS } from "../eval/v10-code-items.mjs";
import { V11_CODE_ITEMS } from "../eval/v11-code-items.mjs";
import { V12_CODE_ITEMS } from "../eval/v12-code-items.mjs";
import { WSP5_A_ITEMS, WSP5_B_ITEMS } from "../eval/wsp5-items.mjs";
import { WSP5B_A_ITEMS, WSP5B_B_ITEMS } from "../eval/wsp5b-items.mjs";
import { WSP5C_A_ITEMS, WSP5C_B_ITEMS } from "../eval/wsp5c-items.mjs";
import { WSP6_A_ITEMS, WSP6_B_ITEMS } from "../eval/wsp6-items.mjs";
import { WSP7_A_ITEMS, WSP7_B_ITEMS } from "../eval/wsp7-items.mjs";
import { WSP8_A_ITEMS, WSP8_B_ITEMS } from "../eval/wsp8-items.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DUCK = duckRoot();
const sha = (data) => createHash("sha256").update(data).digest("hex");
const norm = (text) => (text || "").toLowerCase().replace(/\s+/g, " ").trim();
const readJson = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));

test("v13 has 20 fresh out-of-family items and every reference passes", async () => {
  const suite = await import(pathToFileURL(path.join(DUCK, "benchmarks", "suite.mjs")).href);
  const prior = [
    ...V3_CODE_ITEMS, ...V4_CODE_ITEMS, ...V5_CODE_ITEMS, ...V6_CODE_ITEMS,
    ...V7_CODE_ITEMS, ...V8_CODE_ITEMS, ...V9_CODE_ITEMS, ...V10_CODE_ITEMS, ...V11_CODE_ITEMS, ...V12_CODE_ITEMS,
    ...WSP5_A_ITEMS, ...WSP5_B_ITEMS, ...WSP5B_A_ITEMS, ...WSP5B_B_ITEMS,
    ...WSP5C_A_ITEMS, ...WSP5C_B_ITEMS, ...WSP6_A_ITEMS, ...WSP6_B_ITEMS,
    ...WSP7_A_ITEMS, ...WSP7_B_ITEMS, ...WSP8_A_ITEMS, ...WSP8_B_ITEMS,
  ];
  const forbiddenIds = new Set([
    ...suite.PROMPTS.map((p) => p.id),
    ...prior.map((i) => i.id),
  ]);
  const forbiddenPrompts = new Set([
    ...suite.PROMPTS.map((p) => norm(p.prompt)),
    ...prior.map((i) => norm(i.prompt)),
  ]);
  assert.equal(V13_CODE_ITEMS.length, 20);
  assert.equal(new Set(V13_CODE_ITEMS.map((i) => i.id)).size, 20);
  assert.equal(new Set(V13_CODE_ITEMS.map((i) => norm(i.prompt))).size, 20);
  for (const item of V13_CODE_ITEMS) {
    assert.ok(item.id.startsWith("v13-"));
    assert.ok(!forbiddenIds.has(item.id), item.id);
    assert.ok(!forbiddenPrompts.has(norm(item.prompt)), item.id);
    const ev = await evaluateReference(suite, item, item.ref);
    assert.equal(ev.passed, ev.total, `${item.id}: ${ev.passed}/${ev.total}`);
  }
});

test("v13 frozen items match the manifest and pin", async () => {
  const manifest = await readJson("data/v13-code.manifest.json");
  const pin = await readJson("data/grader.pin13.json");
  const ids = V13_CODE_ITEMS.map((item) => item.id);
  assert.equal(manifest.count, 20);
  assert.deepEqual(manifest.items.map((item) => item.id), ids);
  const normalized = V13_CODE_ITEMS.map(({ ref, ...rest }) => rest);
  assert.equal(sha(JSON.stringify(normalized)), pin.itemsHash);
  assert.equal(manifest.itemsHash, pin.itemsHash);
  assert.equal(pin.v13TestHash, pin.itemsHash);
  assert.equal(pin.v13CodeManifestSha256, sha(await readFile(path.join(ROOT, "data", "v13-code.manifest.json"))));
  assert.equal(pin.splitVersion, "crucible-code-v13");
});

test("v13 scorer is human-gated, one-shot, and pinned", async () => {
  const source = await readFile(path.join(ROOT, "eval", "score_v13.mjs"), "utf8");
  assert.match(source, /HOLDOUT_APPROVER/);
  assert.match(source, /v13_audit\.jsonl/);
  assert.match(source, /data", "grader\.pin13\.json"/);
  assert.match(source, /V13_CODE_ITEMS/);
  assert.ok(!source.includes("holdout2"));
});

test("regrade_saved knows the v13 split", async () => {
  const source = await readFile(path.join(ROOT, "eval", "regrade_saved.mjs"), "utf8");
  assert.match(source, /crucible-code-v13/);
  assert.match(source, /v13-code-items\.mjs/);
});
