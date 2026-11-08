import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { approverMatches, safeCheckpointId } from "../analysts/server.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const LOG = path.join(ROOT, "payload_log.jsonl");
const BASE = "http://127.0.0.1:3931";
const TOKEN = "guards-test-token";

let server;
let logBackup = null;

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/runs`, { headers: { authorization: `Bearer ${TOKEN}` } });
      if (r.status === 200) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("test server did not start");
}

before(async () => {
  try {
    logBackup = await readFile(LOG, "utf8");
  } catch {
    logBackup = null;
  }
  server = spawn("node", ["analysts/server.mjs"], { cwd: ROOT, env: { ...process.env, CRUCIBLE_TOKEN: TOKEN }, stdio: "pipe" });
  await waitForServer();
});

after(async () => {
  server?.kill();
  if (logBackup === null) {
    await unlink(LOG).catch(() => {});
  } else {
    await writeFile(LOG, logBackup, "utf8");
  }
});

const auth = { authorization: `Bearer ${TOKEN}` };
const post = (p, body, headers = {}) =>
  fetch(`${BASE}${p}`, { method: "POST", headers: { ...auth, "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });

test("401 without token on every route", async () => {
  for (const [m, p] of [["GET", "/runs"], ["GET", "/proposals"], ["POST", "/evals/train"], ["POST", "/proposals"]]) {
    const r = await fetch(`${BASE}${p}`, { method: m, body: m === "POST" ? "{}" : undefined });
    assert.equal(r.status, 401, `${m} ${p}`);
  }
});

test("400 on invalid JSON with denied audit", async () => {
  const r = await post("/evals/train", "{bad");
  assert.equal(r.status, 400);
  const r2 = await post("/proposals", "{bad");
  assert.equal(r2.status, 400);
});

test("400 on missing checkpointId", async () => {
  const r = await post("/evals/train", { taskIds: ["code-palindrome"] });
  assert.equal(r.status, 400);
  assert.match(await r.text(), /checkpointId/);
});

test("400 on non-string taskIds elements", async () => {
  const r = await post("/evals/train", { checkpointId: "c", taskIds: ["code-palindrome", 123] });
  assert.equal(r.status, 400);
});

test("400 on empty taskIds", async () => {
  const r = await post("/evals/train", { checkpointId: "c", taskIds: [] });
  assert.equal(r.status, 400);
});

test("duplicate taskIds are deduped in n", async () => {
  const r = await post("/evals/train", { checkpointId: "c", taskIds: ["code-palindrome", "code-palindrome"] });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).n, 1);
});

test("403 on holdout IDs", async () => {
  const r = await post("/evals/train", { checkpointId: "c", taskIds: ["recall-long-4k"] });
  assert.equal(r.status, 403);
  const v9 = await post("/evals/train", { checkpointId: "c", taskIds: ["v9-merge-intervals"] });
  assert.equal(v9.status, 403, "v9 holdout IDs are outside the train allowlist");
});

test("approval fails closed when the environment value is unset", async () => {
  assert.equal(approverMatches("HUMAN", undefined), false);
  assert.equal(approverMatches("HUMAN", ""), false);
  assert.equal(approverMatches("HUMAN", "HUMAN"), true);
  const r = await post("/proposals", { type: "train-launch" }, { "x-approver": "HUMAN" });
  assert.equal(r.status, 403, "no CRUCIBLE_APPROVER means no launch");
});

test("checkpoint metrics read train-only reports and reject traversal", async () => {
  assert.equal(safeCheckpointId("../x"), false);
  assert.equal(safeCheckpointId("..%2Fx"), false);
  assert.equal(safeCheckpointId("train-run2"), true);
  const p = path.join(ROOT, "runs", "zz-test-checkpoint.json");
  await writeFile(p, JSON.stringify({ run: "zz-test-checkpoint", seed: 1, first_loss: 1, last_loss: 0.5 }), "utf8");
  try {
    const ok = await fetch(`${BASE}/checkpoints/zz-test-checkpoint/metrics`, { headers: auth });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).metrics.seed, 1);
  } finally {
    await unlink(p).catch(() => {});
  }
  const bad = await fetch(`${BASE}/checkpoints/..%2e/metrics`, { headers: auth });
  assert.equal(bad.status, 404);
});

test("read-only history excludes holdout files", async () => {
  const p = path.join(ROOT, "runs", "score-zz-holdout.json");
  await writeFile(p, JSON.stringify({ split: "holdout", rate: 99 }), "utf8");
  try {
    const r = await fetch(`${BASE}/runs`, { headers: auth });
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.ok(Array.isArray(body.runs));
    assert.ok(!body.runs.some((row) => String(row.run).includes("holdout")));
  } finally {
    await unlink(p).catch(() => {});
  }
});

test("malformed checkpoint path is 404", async () => {
  const r1 = await fetch(`${BASE}/checkpoints//metrics`, { headers: auth });
  assert.equal(r1.status, 404);
  const r2 = await fetch(`${BASE}/checkpoints/a/b/metrics`, { headers: auth });
  assert.equal(r2.status, 404);
  const r3 = await fetch(`${BASE}/checkpoints/x/metrics`, { headers: auth });
  assert.equal(r3.status, 200);
  assert.equal((await r3.json()).checkpoint, "x");
});

test("unknown route is 404", async () => {
  const r = await fetch(`${BASE}/nope`, { headers: auth });
  assert.equal(r.status, 404);
});

test("proposals: bad type rejected, default preserved, limit honored", async () => {
  const bad = await post("/proposals", { type: 123 });
  assert.equal(bad.status, 400);
  const empty = await post("/proposals", { type: "" });
  assert.equal(empty.status, 400);
  for (const t of ["a", "b", "c"]) {
    const r = await post("/proposals", { type: t });
    assert.equal(r.status, 200);
  }
  const all = await (await fetch(`${BASE}/proposals`, { headers: auth })).json();
  assert.ok(all.proposals.length >= 3);
  const lim = await (await fetch(`${BASE}/proposals?limit=2`, { headers: auth })).json();
  assert.equal(lim.proposals.length, 2);
  const badLim = await fetch(`${BASE}/proposals?limit=xyz`, { headers: auth });
  assert.equal(badLim.status, 400);
});

test("429 after budget exhaustion with denied audit", async () => {
  let last;
  for (let i = 0; i < 250; i++) {
    last = await post("/evals/train", { checkpointId: "cap", taskIds: ["code-palindrome"] });
    if (last.status === 429) break;
    assert.equal(last.status, 200);
  }
  assert.equal(last.status, 429);
});
