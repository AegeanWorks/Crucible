import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";
import { evaluateReference } from "./support/reference.mjs";

import { WSP6_A_ITEMS, WSP6_B_ITEMS } from "../eval/wsp6-items.mjs";
import { WSP5_A_ITEMS, WSP5_B_ITEMS } from "../eval/wsp5-items.mjs";
import { WSP5B_A_ITEMS, WSP5B_B_ITEMS } from "../eval/wsp5b-items.mjs";
import { WSP5C_A_ITEMS, WSP5C_B_ITEMS } from "../eval/wsp5c-items.mjs";
import { V7_CODE_ITEMS } from "../eval/v7-code-items.mjs";
import { V8_CODE_ITEMS } from "../eval/v8-code-items.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DUCK = duckRoot();
const sha = (data) => createHash("sha256").update(data).digest("hex");
const norm = (text) => (text || "").toLowerCase().replace(/\s+/g, " ").trim();
const readJson = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));
const num = (fraction) => Number(String(fraction).split("/")[0]);

test("WSP6 has two 60-item tests, unique against prior tests, and all references pass", async () => {
  const suite = await import(pathToFileURL(path.join(DUCK, "benchmarks", "suite.mjs")).href);
  const old = [...WSP5_A_ITEMS, ...WSP5_B_ITEMS, ...WSP5B_A_ITEMS, ...WSP5B_B_ITEMS, ...WSP5C_A_ITEMS, ...WSP5C_B_ITEMS];
  const forbiddenIds = new Set([
    ...suite.PROMPTS.map((p) => p.id),
    ...V7_CODE_ITEMS.map((i) => i.id),
    ...V8_CODE_ITEMS.map((i) => i.id),
    ...old.map((i) => i.id),
  ]);
  const forbiddenPrompts = new Set([
    ...suite.PROMPTS.map((p) => norm(p.prompt)),
    ...V7_CODE_ITEMS.map((i) => norm(i.prompt)),
    ...V8_CODE_ITEMS.map((i) => norm(i.prompt)),
    ...old.map((i) => norm(i.prompt)),
  ]);
  for (const [label, items] of [["A", WSP6_A_ITEMS], ["B", WSP6_B_ITEMS]]) {
    assert.equal(items.length, 60, label);
    assert.equal(new Set(items.map((i) => i.id)).size, 60, label);
    assert.equal(new Set(items.map((i) => norm(i.prompt))).size, 60, label);
    for (const item of items) {
      assert.ok(item.id.startsWith(`wsp6-${label.toLowerCase()}-`));
      assert.ok(!forbiddenIds.has(item.id), item.id);
      assert.ok(!forbiddenPrompts.has(norm(item.prompt)), item.id);
      const ev = await evaluateReference(suite, item, item.ref);
      assert.equal(ev.passed, ev.total, `${item.id}: ${ev.passed}/${ev.total}`);
    }
  }
});

test("WSP6 manifests and pin match the live items", async () => {
  const pin = await readJson("data/wsp6.pin.json");
  const a = await readJson("data/wsp6-a.manifest.json");
  const b = await readJson("data/wsp6-b.manifest.json");
  assert.equal(a.count, 60);
  assert.equal(b.count, 60);
  assert.equal(a.itemsHash, sha(JSON.stringify(WSP6_A_ITEMS.map(({ ref, ...rest }) => rest))));
  assert.equal(b.itemsHash, sha(JSON.stringify(WSP6_B_ITEMS.map(({ ref, ...rest }) => rest))));
  assert.equal(pin.aManifestSha256, sha(await readFile(path.join(ROOT, "data", "wsp6-a.manifest.json"))));
  assert.equal(pin.bManifestSha256, sha(await readFile(path.join(ROOT, "data", "wsp6-b.manifest.json"))));
  assert.equal(pin.aItemsHash, a.itemsHash);
  assert.equal(pin.bItemsHash, b.itemsHash);
});

test("WSP6 template confirmation records the pre-registered result", async () => {
  const m = await readJson("data/wsp6-template.manifest.json");
  assert.match(m.preRegisteredBar, /\+6/);
  assert.match(m.verdict, /(PASS|FAIL)/);
  assert.ok(m.scores.base.a.endsWith("/60") && m.scores.template.a.endsWith("/60"));
  const better = num(m.scores.template.a) - num(m.scores.base.a);
  const bRegression = num(m.scores.template.b) < num(m.scores.base.b);
  assert.equal(better >= 6 && !bRegression, m.verdict.startsWith("PASS"));
  assert.equal(m.tests.aManifestSha256, (await readJson("data/wsp6.pin.json")).aManifestSha256);
  assert.equal(m.tests.bManifestSha256, (await readJson("data/wsp6.pin.json")).bManifestSha256);
});

test("WSP6 saved-text regrader never loads a model or decodes", async () => {
  const source = await readFile(path.join(ROOT, "scripts", "regrade_wsp6.mjs"), "utf8");
  assert.match(source, /evaluateResponse/);
  assert.match(source, /verifyPin/);
  assert.ok(!source.includes("LlamaEngine"));
  assert.ok(!source.includes("engine.chat"));
  assert.ok(!source.includes("model.generate"));
});
