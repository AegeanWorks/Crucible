import test from "node:test";
import assert from "node:assert/strict";

import { qualityStats } from "../eval/hf_stats.mjs";

test("quality per second is quality fraction times throughput, per GB is rate over size", () => {
  const q = qualityStats({ rate: 25, tokPerSec: 50, modelGB: 0.5 });
  assert.deepEqual(q, { qualityPerSec: 12.5, qualityPerGB: 50 });
});

test("faster throughput must raise quality per second, not lower it", () => {
  const slow = qualityStats({ rate: 60, tokPerSec: 20, modelGB: 1 });
  const fast = qualityStats({ rate: 60, tokPerSec: 40, modelGB: 1 });
  assert.ok(fast.qualityPerSec > slow.qualityPerSec,
    `expected faster throughput to score higher: ${fast.qualityPerSec} vs ${slow.qualityPerSec}`);
  assert.equal(fast.qualityPerSec, slow.qualityPerSec * 2);
});

test("missing or zero measurements give null, never Infinity or NaN", () => {
  assert.deepEqual(qualityStats({ rate: 10, tokPerSec: 0, modelGB: 0 }), {
    qualityPerSec: null,
    qualityPerGB: null,
  });
  assert.deepEqual(qualityStats({ rate: NaN, tokPerSec: 10, modelGB: 1 }), {
    qualityPerSec: null,
    qualityPerGB: null,
  });
});
