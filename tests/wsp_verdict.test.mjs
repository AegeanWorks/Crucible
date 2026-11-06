import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verdict } from "../eval/wsp_verdict.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

function thresholds() {
  const yaml = readFileSync(path.join(ROOT, "configs", "wsp.yaml"), "utf8");
  const num = (k) => Number(yaml.match(new RegExp(`${k}:\\s*([0-9.]+)`))[1]);
  return { vsBasePp: num("vs_base_pp"), vsBestRandomPp: num("vs_best_random_pp"), sanityDropPp: num("sanity_drop_pp") };
}

test("wsp verdict: thresholds match committed config", () => {
  const t = thresholds();
  assert.deepEqual(t, { vsBasePp: 10, vsBestRandomPp: 5, sanityDropPp: 2 });
});

test("wsp verdict: recorded pilot is NOISE, not a win", () => {
  const t = thresholds();
  const v = verdict({ baseLoop: 60.0, editLoop: 56.7, randLoops: [66.7, 63.3, 63.3], exactBase: 0, exactEdit: 0, sanityDrop: 0 }, t);
  assert.equal(v.status, "NOISE");
});

test("wsp verdict: late revision is NOISE (clean direction, below bars)", () => {
  const t = thresholds();
  const v = verdict({ baseLoop: 60.0, editLoop: 53.3, randLoops: [56.7], exactBase: 0, exactEdit: 0, sanityDrop: 0 }, t);
  assert.equal(v.status, "NOISE");
  assert.ok(v.reasons.join(" ").includes("vs-base"));
});

test("wsp verdict: pair-507-100 replicates direction, still NOISE", () => {
  const t = thresholds();
  const v = verdict({ baseLoop: 60.0, editLoop: 53.3, randLoops: [63.3, 53.3], exactBase: 0, exactEdit: 0, sanityDrop: 0 }, t);
  assert.equal(v.status, "NOISE");
});

test("wsp verdict: boost-507 vs two randoms is NOISE (second random 53.3%)", () => {
  const t = thresholds();
  const v = verdict({ baseLoop: 60.0, editLoop: 50.0, randLoops: [63.3, 53.3], exactBase: 0, exactEdit: 0, sanityDrop: 0 }, t);
  assert.equal(v.status, "NOISE");
  assert.ok(v.reasons.join(" ").includes("vs-best-random"));
});

test("wsp verdict: real win passes", () => {
  const t = thresholds();
  const v = verdict({ baseLoop: 60.0, editLoop: 45.0, randLoops: [58.0, 61.0, 59.0], exactBase: 0, exactEdit: 3.3, sanityDrop: 0 }, t);
  assert.equal(v.status, "WIN");
});

test("wsp verdict: matched-random gain without base cut is NOISE", () => {
  const t = thresholds();
  const v = verdict({ baseLoop: 60.0, editLoop: 56.7, randLoops: [63.3], exactBase: 0, exactEdit: 0, sanityDrop: 0 }, t);
  assert.equal(v.status, "NOISE");
});

test("wsp verdict: correctness regression is REJECT", () => {
  const t = thresholds();
  const v = verdict({ baseLoop: 60.0, editLoop: 40.0, randLoops: [60.0], exactBase: 10, exactEdit: 8, sanityDrop: 0 }, t);
  assert.equal(v.status, "REJECT");
});

test("wsp verdict: sanity break is DAMAGE even with loop cut", () => {
  const t = thresholds();
  const v = verdict({ baseLoop: 60.0, editLoop: 40.0, randLoops: [60.0], exactBase: 0, exactEdit: 0, sanityDrop: 5 }, t);
  assert.equal(v.status, "DAMAGE");
});
