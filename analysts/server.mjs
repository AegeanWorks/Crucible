// Analyst API: read-only history, train-split eval submission, proposal queue.
// Sealed by construction: train IDs come from data/train.manifest.json; any ID
// outside it (holdout, long-context, unknown) is 403 + audit. No holdout route
// exists here; holdout scoring is eval/score_holdout.sh (human CLI only).
// Auth: Bearer CRUCIBLE_TOKEN. Approval env var must be set; it has no default.
// Budget caps enforced per configs/budget.yaml.
import { createHash } from "node:crypto";
import { readFile, appendFile, mkdir, readdir } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const sha = (t) => createHash("sha256").update(t).digest("hex");

/** Approval must be explicit in the environment; an unset value never matches. */
export function approverMatches(header, expected) {
  return typeof expected === "string" && expected.length > 0 && header === expected;
}

/** Read-only train history. Holdout and generated-text files are never listed. */
export async function listTrainRuns(root = ROOT) {
  let names = [];
  try {
    names = await readdir(path.join(root, "runs"));
  } catch {
    return [];
  }
  const keep = /^(train-.+|sft-.+|smoke)\.json$/;
  const out = [];
  for (const name of names.sort()) {
    if (!keep.test(name) || /holdout/i.test(name)) continue;
    try {
      const report = JSON.parse(await readFile(path.join(root, "runs", name), "utf8"));
      out.push({
        run: report.run ?? name.replace(/\.json$/, ""),
        steps: report.steps ?? null,
        seed: report.seed ?? null,
        model: report.model ?? null,
        base_revision: report.base_revision ?? null,
        corpus: report.corpus ?? null,
        first_loss: report.first_loss ?? null,
        last_loss: report.last_loss ?? null,
        moved: report.moved ?? null,
        simulator: report.simulator ?? null,
        adapter_sha: report.adapter_sha ?? null,
        sha256: report.sha256 ?? null,
      });
    } catch {
      out.push({ run: name.replace(/\.json$/, ""), error: "unreadable" });
    }
  }
  return out;
}

/** A checkpoint id is a plain filename segment; path traversal is refused. */
export function safeCheckpointId(id) {
  return typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) && !id.includes("..");
}

let manifest = null;
try {
  // Active split is v2 after run-4 was invalidated (ADR-044). The v1 manifest
  // stays on disk for history but must never be the analyst allowlist again.
  manifest = JSON.parse(await readFile(path.join(ROOT, "data", "train2.manifest.json"), "utf8"));
} catch {
  try {
    manifest = { trainIds: {} }; // v1 allowlist retired; fail closed (ADR-044)
  } catch {
    manifest = { trainIds: {} };
  }
}
const TRAIN = new Set(Object.values(manifest.trainIds ?? {}).flat());
const proposals = [];
let autoApprovedToday = 0;
let autoDay = new Date().toISOString().slice(0, 10);
let evalCount = 0;
const EVAL_CAP = 200;
const AUTO_CAP = 2;

const audit = async (entry) => {
  await mkdir(ROOT, { recursive: true });
  await appendFile(
    path.join(ROOT, "payload_log.jsonl"),
    `${JSON.stringify({ ts: new Date().toISOString(), ...entry })}\n`,
    "utf8",
  );
};

const send = (res, code, obj) => {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(`${JSON.stringify(obj)}\n`);
};

const authed = (req) => {
  const want = process.env.CRUCIBLE_TOKEN ?? "";
  if (!want) return false;
  return req.headers.authorization === `Bearer ${want}`;
};

export function checkTrainOnly(ids) {
  if (!Array.isArray(ids)) return [ids];
  return ids.filter((id) => !TRAIN.has(id));
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  if (!authed(req)) return send(res, 401, { error: "unauthorized" });
  if (req.method === "GET" && url.pathname === "/runs") {
    await audit({ route: "runs", kind: "metrics" });
    return send(res, 200, { runs: await listTrainRuns(), trainCounts: Object.fromEntries(Object.entries(manifest.trainIds ?? {}).map(([k, v]) => [k, v.length])) });
  }
  const ckMatch = /^\/checkpoints\/([^/]+)\/metrics$/.exec(url.pathname);
  if (req.method === "GET" && ckMatch) {
    let id; try { id = decodeURIComponent(ckMatch[1]); } catch { await audit({ route: "checkpoint-metrics", kind: "denied", reason: "malformed-encoding" }); return send(res, 404, { error: "malformed checkpoint path" }); }
    if (!safeCheckpointId(id) || /holdout/i.test(id)) {
      await audit({ route: "checkpoint-metrics", kind: "denied", reason: "malformed-id" });
      return send(res, 404, { error: "malformed checkpoint path" });
    }
    let metrics = null;
    try {
      metrics = JSON.parse(await readFile(path.join(ROOT, "runs", `${id}.json`), "utf8"));
    } catch {
      metrics = null;
    }
    await audit({ route: "checkpoint-metrics", kind: "metrics", checkpointId: id });
    return send(res, 200, { checkpoint: id, metrics, note: "pair with train-task delta, resource bill, diff/probe/ablate triple" });
  }
  if (req.method === "GET" && url.pathname.startsWith("/checkpoints/")) {
    await audit({ route: "checkpoint-metrics", kind: "denied", reason: "malformed-path" });
    return send(res, 404, { error: "malformed checkpoint path" });
  }
  if (req.method === "POST" && url.pathname === "/evals/train") {
    let body = "";
    for await (const c of req) body += c;
    let parsed;
    try {
      parsed = JSON.parse(body || "{}");
    } catch {
      await audit({ route: "evals/train", kind: "denied", reason: "invalid-json" });
      return send(res, 400, { error: "invalid JSON" });
    }
    const { checkpointId, taskIds } = parsed;
    if (typeof checkpointId !== "string" || checkpointId.length === 0) {
      await audit({ route: "evals/train", kind: "denied", reason: "missing-checkpointId" });
      return send(res, 400, { error: "checkpointId must be a non-empty string" });
    }
    if (!Array.isArray(taskIds)) {
      await audit({ route: "evals/train", kind: "denied", checkpointId, reason: "non-array-taskIds" });
      return send(res, 400, { error: "taskIds must be an array" });
    }
    const ids = [...new Set(taskIds)];
    if (ids.some((id) => typeof id !== "string")) {
      await audit({ route: "evals/train", kind: "denied", checkpointId, reason: "non-string-taskId" });
      return send(res, 400, { error: "taskIds must be strings" });
    }
    const bad = checkTrainOnly(ids);
    if (bad.length) {
      await audit({ route: "evals/train", kind: "denied", checkpointId, bad });
      return send(res, 403, { error: "holdout or unknown IDs rejected", bad });
    }
    if (ids.length === 0) {
      await audit({ route: "evals/train", kind: "denied", checkpointId, reason: "empty-taskIds" });
      return send(res, 400, { error: "taskIds must be non-empty" });
    }
    evalCount += 1;
    if (evalCount > EVAL_CAP) {
      await audit({ route: "evals/train", kind: "denied", checkpointId, reason: "budget-exhausted" });
      return send(res, 429, { error: "eval budget exhausted" });
    }
    await audit({ route: "evals/train", kind: "transcripts-train-only", checkpointId, n: ids.length });
    return send(res, 200, { queued: true, checkpointId, n: ids.length });
  }
  if (req.method === "GET" && url.pathname === "/proposals") {
    const rawLimit = url.searchParams.get("limit");
    if (rawLimit !== null && !/^\d+$/.test(rawLimit)) {
      await audit({ route: "proposals", kind: "denied", reason: "bad-limit" });
      return send(res, 400, { error: "limit must be a non-negative integer" });
    }
    await audit({ route: "proposals", kind: "metrics" });
    const list = rawLimit === null ? proposals.slice() : proposals.slice(0, Number(rawLimit));
    return send(res, 200, { proposals: list });
  }
  if (req.method === "POST" && url.pathname === "/proposals") {
    let body = "";
    for await (const c of req) body += c;
    let p;
    try {
      p = JSON.parse(body || "{}");
    } catch {
      await audit({ route: "proposals", kind: "denied", reason: "invalid-json" });
      return send(res, 400, { error: "invalid JSON" });
    }
    if (p === null || typeof p !== "object" || Array.isArray(p) || (p.type !== undefined && (typeof p.type !== "string" || p.type.length === 0))) {
      await audit({ route: "proposals", kind: "denied", reason: "bad-proposal-type" });
      return send(res, 400, { error: "type must be a non-empty string" });
    }
    if (p.type === "train-launch") {
      if (!approverMatches(req.headers["x-approver"], process.env.CRUCIBLE_APPROVER)) {
        await audit({ route: "proposals", kind: "denied", type: "train-launch" });
        return send(res, 403, { error: "train launches need human approver" });
      }
      proposals.push({ ...p, status: "approved-human" });
      await audit({ route: "proposals", kind: "proposal", type: "train-launch", status: "approved-human" });
      return send(res, 200, { status: "approved-human" });
    }
    if (process.env.CRUCIBLE_APPROVER && req.headers["x-approver"] !== undefined) {
      // A supplied approver header on a non-launch proposal is still checked,
      // so a wrong header cannot be silently ignored.
      if (!approverMatches(req.headers["x-approver"], process.env.CRUCIBLE_APPROVER)) {
        await audit({ route: "proposals", kind: "denied", type: "approver-mismatch" });
        return send(res, 403, { error: "approver header does not match" });
      }
    }
    const day = new Date().toISOString().slice(0, 10);
    if (day !== autoDay) {
      autoDay = day;
      autoApprovedToday = 0;
    }
    if (autoApprovedToday >= AUTO_CAP) {
      proposals.push({ ...p, status: "queued" });
      await audit({ route: "proposals", kind: "proposal", type: p.type ?? "analysis", status: "queued" });
      return send(res, 200, { status: "queued" });
    }
    autoApprovedToday += 1;
    proposals.push({ ...p, status: "auto-approved" });
    await audit({ route: "proposals", kind: "proposal", type: p.type ?? "analysis", status: "auto-approved" });
    return send(res, 200, { status: "auto-approved" });
  }
  await audit({ route: "unknown", kind: "denied", method: req.method, path: url.pathname });
  return send(res, 404, { error: "not found" });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(3931, () => process.stdout.write("[analysts] listening :3931 train-only\n"));
}
