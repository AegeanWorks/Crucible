import test from "node:test";
import assert from "node:assert/strict";

import { qualityStats } from "../eval/hf_stats.mjs";

test("quality per second and per GB normalize by measured throughput and size", () => {
  const q = qualityStats({ rate: 25, tokPerSec: 50, modelGB: 0.5 });
  assert.deepEqual(q, { qualityPerSec: 0.5, qualityPerGB: 50 });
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
