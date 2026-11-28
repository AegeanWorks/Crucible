import test from "node:test";
import assert from "node:assert/strict";

import { evaluateReference, timedOut } from "./support/reference.mjs";

const ref = "function f() { return 1; }";
const item = { checks: [{ type: "jsTests", entry: "f", cases: [{ args: [], expect: 1 }] }] };

test("a failing reference passes on the first attempt is returned as-is", async () => {
  const suite = { evaluateResponse: async () => ({ passed: 1, total: 1, checks: [{ passed: true }] }) };
  const ev = await evaluateReference(suite, item, ref);
  assert.deepEqual({ passed: ev.passed, total: ev.total, attempts: ev.attempts }, { passed: 1, total: 1, attempts: 1 });
});

test("a wrong answer is never retried even when it fails every case", async () => {
  let calls = 0;
  const suite = {
    evaluateResponse: async () => {
      calls += 1;
      return { passed: 0, total: 1, checks: [{ passed: false, detail: "f(): expected 1, got 2" }] };
    },
  };
  const ev = await evaluateReference(suite, item, ref);
  assert.equal(ev.attempts, 1);
  assert.equal(calls, 1);
  assert.equal(ev.passed, 0);
});

test("a harness timeout is retried until it passes", async () => {
  let calls = 0;
  const suite = {
    evaluateResponse: async () => {
      calls += 1;
      if (calls < 2) return { passed: 0, total: 1, checks: [{ passed: false, detail: "f(): timed out" }] };
      return { passed: 1, total: 1, checks: [{ passed: true }] };
    },
  };
  const ev = await evaluateReference(suite, item, ref);
  assert.equal(ev.passed, 1);
  assert.equal(ev.attempts, 2);
  assert.equal(calls, 2);
});

test("persistent timeouts stop after the attempt cap and keep the failure", async () => {
  let calls = 0;
  const suite = {
    evaluateResponse: async () => {
      calls += 1;
      return { passed: 0, total: 1, checks: [{ passed: false, detail: "f(): timed out" }] };
    },
  };
  const ev = await evaluateReference(suite, item, ref, { attempts: 3 });
  assert.equal(calls, 3);
  assert.equal(ev.attempts, 3);
  assert.equal(ev.passed, 0);
});

test("timedOut ignores failures whose detail is a real verdict", () => {
  assert.equal(timedOut({ checks: [{ passed: false, detail: "f(): expected 1, got 2" }] }), false);
  assert.equal(timedOut({ checks: [{ passed: false, detail: "f(): timed out" }] }), true);
  assert.equal(timedOut({ checks: [{ passed: false, detail: "did not run (syntax or runtime error)" }] }), false);
  assert.equal(timedOut(null), false);
});
