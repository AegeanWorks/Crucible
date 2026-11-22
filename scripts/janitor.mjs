// Exact-13-gram train janitor with cached overlap lookups (IDEA-1575, JS layer).
// Audits frozen train prompts against sealed holdout prompts for shared 13-grams.
// Privacy: reads .sealed locally like freeze --check; output names TRAIN IDs and
// gram hashes only, never holdout text. Ratchet: per-train-ID shared-gram counts
// are pinned in data/gram_baseline.json; --check fails when any train ID exceeds
// its baseline (legacy templated overlap is tolerated, increases are not).
// The C++ fast path is deferred; the lookup cache (one Map build, O(1) per gram)
// is the same algorithm the native port will follow.
// Usage:
//   node scripts/janitor.mjs --check [--baseline data/gram_baseline.json]
//   CRUCIBLE_ALLOW_BASELINE=human node scripts/janitor.mjs --write-baseline
// Test overrides (fixtures only, never sealed):
//   --prompts-json <id->prompt> --train-ids-json <task->ids> --holdout-ids-json <task->ids>
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "./duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

const N = 13;
const sha12 = (t) => createHash("sha256").update(t).digest("hex").slice(0, 12);
const tok = (s) => String(s ?? "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
function grams(toks, n) {
  const s = new Set();
  for (let i = 0; i + n <= toks.length; i++) s.add(toks.slice(i, i + n).join(" "));
  return s;
}

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write(
    "Usage: node scripts/janitor.mjs --check [--baseline <file>] [--max-new <n>]\n" +
    "       CRUCIBLE_ALLOW_BASELINE=human node scripts/janitor.mjs --write-baseline [--baseline <file>]\n",
  );
  process.exit(2);
}
const flag = (name, def = null) => {
  const i = argv.findIndex((a) => a === name);
  if (i < 0) return def;
  const v = argv[i + 1];
  if (!v || v.startsWith("--")) return def === null ? null : def;
  return v;
};
const mode = argv.includes("--check") ? "check" : argv.includes("--write-baseline") ? "write" : null;
const unknown = argv.find((a) => a.startsWith("--") && !["--check", "--write-baseline", "--baseline", "--max-new", "--prompts-json", "--train-ids-json", "--holdout-ids-json", "--embeddings-json", "--cosine-threshold"].includes(a));
if (!mode || unknown) {
  const msg = !mode ? "need --check or --write-baseline" : `unknown flag ${unknown}`;
  process.stderr.write(`Why: ${msg}. Fix: node scripts/janitor.mjs --check\n`);
  process.exit(2);
}
const baselinePath = path.resolve(ROOT, flag("--baseline", "data/gram_baseline.json"));
const maxNew = Number(flag("--max-new", "0"));
if (!Number.isInteger(maxNew) || maxNew < 0) {
  process.stderr.write("Why: --max-new must be a non-negative integer. Fix: omit it (default 0).\n");
  process.exit(2);
}
if (mode === "write" && process.env.CRUCIBLE_ALLOW_BASELINE !== "human") {
  process.stderr.write("Why: baseline rewrite needs a human approver. Fix: CRUCIBLE_ALLOW_BASELINE=human node scripts/janitor.mjs --write-baseline\n");
  process.exit(2);
}

async function loadPrompts() {
  const override = flag("--prompts-json", null);
  if (override) return JSON.parse(await readFile(path.resolve(ROOT, override), "utf8"));
  const suite = await import(pathToFileURL(path.join(duckRoot(), "benchmarks", "suite.mjs")).href);
  return Object.fromEntries(suite.PROMPTS.map((p) => [p.id, p.prompt]));
}
async function loadIds(kind) {
  const override = flag(kind === "train" ? "--train-ids-json" : "--holdout-ids-json", null);
  if (override) {
    const raw = JSON.parse(await readFile(path.resolve(ROOT, override), "utf8"));
    return raw.trainIds ?? raw.holdoutIds ?? raw;
  }
  if (kind === "train") return JSON.parse(await readFile(path.join(ROOT, "data", "train.manifest.json"), "utf8")).trainIds;
  return JSON.parse(await readFile(path.join(ROOT, ".sealed", "holdout.ids.json"), "utf8")).holdoutIds;
}

const prompts = await loadPrompts();
const trainIds = await loadIds("train");
const holdoutIds = await loadIds("holdout");
// Cached overlap lookups: one pass over holdout grams, O(1) per train gram.
const holdGrams = new Map();
for (const ids of Object.values(holdoutIds)) {
  for (const id of ids ?? []) {
    const t = prompts[id];
    if (typeof t !== "string") continue;
    for (const g of grams(tok(t), N)) {
      if (!holdGrams.has(g)) holdGrams.set(g, 0);
      holdGrams.set(g, holdGrams.get(g) + 1);
    }
  }
}
const shared = {};
for (const ids of Object.values(trainIds)) {
  for (const id of ids ?? []) {
    const t = prompts[id];
    if (typeof t !== "string") continue;
    let n = 0;
    const seen = new Set();
    for (const g of grams(tok(t), N)) {
      if (holdGrams.has(g) && !seen.has(g)) {
        seen.add(g);
        n++;
      }
    }
    shared[id] = n;
  }
}

// Optional embedding layer (IDEA-1563 exact-plus-embedding): JSON {id: [floats]}.
// Flags train IDs whose max cosine to any holdout embedding exceeds the threshold.
let embedHits = {};
const embPath = flag("--embeddings-json", null);
if (embPath) {
  const threshold = Number(flag("--cosine-threshold", "0.98"));
  if (!(threshold > 0 && threshold <= 1)) {
    process.stderr.write("Why: --cosine-threshold must be in (0, 1]. Fix: omit it (default 0.98).\n");
    process.exit(2);
  }
  const emb = JSON.parse(await readFile(path.resolve(ROOT, embPath), "utf8"));
  const cos = (a, b) => {
    let d = 0, na = 0, nb = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      d += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    return na && nb ? d / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  };
  const holdVecs = [];
  for (const ids of Object.values(holdoutIds)) for (const id of ids ?? []) if (Array.isArray(emb[id])) holdVecs.push(emb[id]);
  for (const ids of Object.values(trainIds)) {
    for (const id of ids ?? []) {
      if (!Array.isArray(emb[id])) continue;
      let best = 0;
      for (const h of holdVecs) best = Math.max(best, cos(emb[id], h));
      if (best >= threshold) embedHits[id] = Number(best.toFixed(4));
    }
  }
}

if (mode === "write") {
  const baseline = { schema: 1, n: N, note: "Per-train-ID shared-13-gram counts tolerated at pin time; --check fails on increases. Regenerate only with CRUCIBLE_ALLOW_BASELINE=human.", shared, embedHits };
  await mkdir(path.dirname(baselinePath), { recursive: true });
  await writeFile(baselinePath, `${JSON.stringify(baseline, null, 2)}\n`, "utf8");
  process.stdout.write(`[janitor] baseline wrote ${Object.keys(shared).length} train IDs to ${path.relative(ROOT, baselinePath)}\n`);
  process.exit(0);
}

let baseline = { shared: {} };
try {
  baseline = JSON.parse(await readFile(baselinePath, "utf8"));
} catch {
  process.stderr.write(`Why: baseline missing at ${path.relative(ROOT, baselinePath)}. Fix: CRUCIBLE_ALLOW_BASELINE=human node scripts/janitor.mjs --write-baseline\n`);
  process.exit(1);
}
const regress = [];
for (const [id, n] of Object.entries(shared)) {
  const pinned = baseline.shared?.[id];
  if (pinned === undefined) {
    if (n > maxNew) regress.push({ id, shared: n, pinned: null });
  } else if (n > pinned) {
    regress.push({ id, shared: n, pinned });
  }
}
const pinnedEmbeds = Object.keys(baseline.embedHits ?? {});
if (pinnedEmbeds.length && !embPath) {
  process.stderr.write(`Why: baseline pins ${pinnedEmbeds.length} embedding cosine(s) but this check supplied no --embeddings-json; the ratchet cannot be verified.\n`);
  process.stderr.write("Fix: pass --embeddings-json <file> with the same vectors used at pin time.\n");
  process.exit(1);
}
const embedIds = new Set([...pinnedEmbeds, ...Object.keys(embedHits)]);
const embedRegress = [...embedIds].filter((id) => {
  const now = embedHits[id];
  return now !== undefined && (baseline.embedHits?.[id] ?? -1) < now;
});
if (!regress.length && !embedRegress.length) {
  process.stdout.write(`[janitor] ok ${Object.keys(shared).length} train IDs within baseline (holdout grams indexed: ${holdGrams.size})\n`);
  process.exit(0);
}
for (const r of regress.slice(0, 20)) process.stderr.write(`[janitor] REGRESS train ${r.id} shared-13g ${r.pinned ?? "new"} -> ${r.shared} (id sha ${sha12(r.id)})\n`);
for (const id of embedRegress.slice(0, 20)) process.stderr.write(`[janitor] REGRESS train ${id} embedding cosine ${embedHits[id]}\n`);
process.stderr.write(`Why: train/holdout n-gram overlap grew past the pinned baseline (${regress.length} gram, ${embedRegress.length} embedding). Fix: remove the overlapping train rows, or re-pin once with CRUCIBLE_ALLOW_BASELINE=human.\n`);
process.exit(1);
