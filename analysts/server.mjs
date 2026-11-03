// Analyst API: read-only history, train-split eval submission, proposal queue.
// Sealed by construction: train IDs come from data/train.manifest.json; any ID
// outside it (holdout, long-context, unknown) is 403 + audit. No holdout route
// exists here; holdout scoring is eval/score_holdout.sh (human CLI only).
// Auth: Bearer CRUCIBLE_TOKEN. Budget caps enforced per configs/budget.yaml.
import { createHash } from "node:crypto";
import { readFile, appendFile, mkdir } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const sha = (t) => createHash("sha256").update(t).digest("hex");

let manifest = null;
try {
  manifest = JSON.parse(await readFile(path.join(ROOT, "data", "train.manifest.json"), "utf8"));
} catch {
  manifest = { trainIds: {} };
}
const TRAIN = new Set(Object.values(manifest.trainIds ?? {}).flat());
const proposals = [];
let autoApprovedToday = 0;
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
    return send(res, 200, { runs: [], trainCounts: Object.fromEntries(Object.entries(manifest.trainIds ?? {}).map(([k, v]) => [k, v.length])) });
  }
  if (req.method === "GET" && url.pathname.startsWith("/checkpoints/") && url.pathname.endsWith("/metrics")) {
    await audit({ route: "checkpoint-metrics", kind: "metrics" });
    return send(res, 200, { checkpoint: url.pathname.split("/")[2], metrics: null, note: "pair with train-task delta, resource bill, diff/probe/ablate triple" });
  }
  if (req.method === "POST" && url.pathname === "/evals/train") {
    let body = "";
    for await (const c of req) body += c;
    let parsed;
    try {
      parsed = JSON.parse(body || "{}");
    } catch {
      return send(res, 400, { error: "invalid JSON" });
    }
    const { checkpointId, taskIds } = parsed;
    if (!Array.isArray(taskIds)) {
      return send(res, 400, { error: "taskIds must be an array" });
    }
    const bad = checkTrainOnly(taskIds ?? []);
    if (bad.length) {
      await audit({ route: "evals/train", kind: "denied", checkpointId, bad });
      return send(res, 403, { error: "holdout or unknown IDs rejected", bad });
    }
    if (taskIds.length === 0) {
      return send(res, 400, { error: "taskIds must be non-empty" });
    }
    evalCount += 1;
    if (evalCount > EVAL_CAP) return send(res, 429, { error: "eval budget exhausted" });
    await audit({ route: "evals/train", kind: "transcripts-train-only", checkpointId, n: taskIds.length });
    return send(res, 200, { queued: true, checkpointId, n: taskIds.length });
  }
  if (req.method === "GET" && url.pathname === "/proposals") return send(res, 200, { proposals });
  if (req.method === "POST" && url.pathname === "/proposals") {
    let body = "";
    for await (const c of req) body += c;
    let p;
    try {
      p = JSON.parse(body || "{}");
    } catch {
      return send(res, 400, { error: "invalid JSON" });
    }
    if (p.type === "train-launch") {
      if (req.headers["x-approver"] !== (process.env.CRUCIBLE_APPROVER ?? "HUMAN")) {
        await audit({ route: "proposals", kind: "denied", type: "train-launch" });
        return send(res, 403, { error: "train launches need human approver" });
      }
      proposals.push({ ...p, status: "approved-human" });
      await audit({ route: "proposals", kind: "proposal", type: "train-launch", status: "approved-human" });
      return send(res, 200, { status: "approved-human" });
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
  return send(res, 404, { error: "not found" });
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(3931, () => process.stdout.write("[analysts] listening :3931 train-only\n"));
}
