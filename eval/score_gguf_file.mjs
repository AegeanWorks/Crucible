// Score a GGUF file with ModelDuck's own engine and suite. This is the
// serving-shaped path for both base and candidate; the file must live in the
// ModelDuck models directory so the registry can resolve it.
// Usage: node eval/score_gguf_file.mjs --file <name.gguf> --split <train|holdout|train2|holdout2> --tag <tag> [--ids a,b] [--corpus] [--limit N] [--context 8192] [--force-load]
// Holdout/holdout2 require HOLDOUT_APPROVER=human and are one-shot per tag.
// train2/holdout2 are the active v2 split after run-4 was invalidated (ADR-044).
// --force-load bypasses the 75%-of-free-memory refusal on a busy host; it is
// explicit, printed, and never used for a holdout pass by default.
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const shaFile = (file) => new Promise((resolve, reject) => {
  const hash = createHash("sha256");
  createReadStream(file)
    .on("data", (chunk) => hash.update(chunk))
    .on("end", () => resolve(hash.digest("hex")))
    .on("error", reject);
});

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, l) => (a.startsWith("--") ? [a.slice(2), l[i + 1]?.startsWith("--") ? true : l[i + 1]] : [])).filter((x) => x.length),
);
if (process.argv.includes("--help") || process.argv.includes("-h")) {
  process.stdout.write("Usage: node eval/score_gguf_file.mjs --file <name.gguf> --split <train|holdout|train2|holdout2> --tag <tag> [--ids a,b] [--corpus] [--limit N] [--context 8192] [--threads 8] [--force-load]\n");
  process.exit(0);
}
const file = args.file;
const split = args.split ?? "train";
const tag = args.tag;
const limit = Number(args.limit ?? 6);
const contextSize = Number(args.context ?? 8192);
const threads = Number(args.threads ?? 8);
if (!Number.isInteger(threads) || threads < 1 || threads > 64) {
  console.error("Why: --threads must be an integer between 1 and 64.");
  console.error("Fix: pass --threads <n>, or omit it for the default 8.");
  process.exit(2);
}
if (!file || file === true || !tag || tag === true) {
  console.error("Why: --file and --tag are required. Fix: node eval/score_gguf_file.mjs --file <name.gguf> --tag <tag>");
  process.exit(2);
}
if (!["train", "holdout", "train2", "holdout2"].includes(split)) {
  console.error("Why: --split must be train, holdout, train2 or holdout2.");
  process.exit(2);
}
const isHoldout = split === "holdout" || split === "holdout2";
if (isHoldout && process.env.HOLDOUT_APPROVER !== "human") {
  console.error("Why: holdout scoring needs a human approver. Fix: HOLDOUT_APPROVER=human ...");
  process.exit(2);
}
if (isHoldout && Object.hasOwn(args, "force-load")) {
  console.error("Why: --force-load is refused on a holdout split; a swapping one-shot pass is not a valid score.");
  console.error("Fix: wait for free memory (a normal load needs ~3.3 GB headroom) and score without --force-load.");
  process.exit(2);
}
if (isHoldout) {
  for (const p of [`runs/holdout${split === "holdout2" ? "2" : ""}-${tag}.json`, `runs/score-${tag}.json`]) {
    try {
      await readFile(path.join(ROOT, p));
      console.error(`Why: holdout already scored for ${tag} (${p}); repeats invalidate the run.`);
      process.exit(1);
    } catch {}
  }
}

const trainFile = split === "train2" || split === "holdout2" ? "train2.manifest.json" : "train.manifest.json";
const manifest = JSON.parse(await readFile(path.join(ROOT, "data", trainFile), "utf8"));
const sealFile = split === "holdout2" ? "holdout2.ids.json" : "holdout.ids.json";
const idMap = isHoldout
  ? JSON.parse(await readFile(path.join(ROOT, ".sealed", sealFile), "utf8")).holdoutIds
  : manifest.trainIds;
let ids;
if (Object.hasOwn(args, "corpus")) {
  const corpus = JSON.parse(await readFile(path.join(ROOT, "data", "corpus.manifest.json"), "utf8"));
  ids = corpus.ids;
  const allowed = new Set(Object.values(idMap).flat());
  const bad = ids.filter((id) => !allowed.has(id));
  if (bad.length) {
    console.error(`Why: corpus contains non-train IDs: ${bad.slice(0, 5).join(", ")}.`);
    process.exit(2);
  }
} else if (args.ids && args.ids !== true) {
  ids = String(args.ids).split(",").map((x) => x.trim()).filter(Boolean);
  const allowed = new Set(Object.values(idMap).flat());
  const bad = ids.filter((id) => !allowed.has(id));
  if (bad.length) {
    console.error(`Why: IDs outside the ${split} split: ${bad.join(", ")}.`);
    process.exit(2);
  }
} else {
  ids = Object.entries(idMap).flatMap(([, list]) => list.slice(0, isHoldout ? 999 : limit));
}
if (!ids.length) {
  console.error("Why: no IDs selected.");
  process.exit(2);
}

const { resolvePaths } = await import(duck("src/config.js"));
const { createModelRegistry } = await import(duck("src/model-registry.js"));
const { LlamaEngine } = await import(duck("src/engine.js"));
const suite = await import(duck("benchmarks/suite.mjs"));
const { SYSTEM_PROMPT, evaluateResponse } = suite;
const byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));
const { medianSorted } = await import(pathToFileURL(path.join(HERE, "stats.mjs")).href);

const wanted = path.basename(file).toLowerCase();
const registry = createModelRegistry({ modelsDir: resolvePaths({}).models });
await registry.scan();
const hit = registry.listPublic().find((m) => String(m.fileName ?? m.file ?? "").toLowerCase() === wanted);
if (!hit) {
  console.error(`Why: GGUF file not found in the ModelDuck registry: ${file}.`);
  console.error("Fix: place it in ~/.modelduck/models and re-run.");
  process.exit(2);
}
const entry = registry.findById(hit.id);
const filePath = path.join(resolvePaths({}).models, entry.fileName ?? entry.file);
const fileSha = await shaFile(filePath);

const engine = new LlamaEngine({ registry });
const forceLoad = Object.hasOwn(args, "force-load");
if (forceLoad) {
  process.stderr.write("[score] --force-load: bypassing the memory-fit refusal; the OS may start swapping\n");
}
const t0 = Date.now();
const perTask = {};
const allTok = [];
// Always keep the generated text: it is a few KB, gitignored, and it is the
// only way a later regrade_saved can re-verify this score (ADR-091).
const saveGens = true;
const gens = [];
const outcomes = {};
const outcomeChecks = {};
let passed = 0, checkPassed = 0, checkTotal = 0, total = 0;
try {
  await engine.load({ modelId: entry.id, contextSize, threads, batchSize: 512, force: forceLoad });
  for (const [task, list] of Object.entries(idMap)) {
    const slice = split === "holdout" ? list : ids.filter((id) => list.includes(id));
    let tp = 0, tt = 0, tc = 0, tcheck = 0;
    for (const id of slice) {
      const prompt = byId.get(id);
      if (!prompt) continue;
      const r = await engine.chat({
        conversationId: `crucible-gguf-${entry.id}-${id}`,
        messages: [{ role: "user", content: prompt.prompt }],
        systemPrompt: SYSTEM_PROMPT,
        settings: { temperature: 0, topP: 1, topK: 40, minP: 0.05, repeatPenalty: 1,
                    maxTokens: prompt.maxTokens, seed: 42, contextSize, threads, kvCache: "f16" },
        onToken: () => {},
      });
      engine.dropSession(`crucible-gguf-${entry.id}-${id}`);
      const ev = await evaluateResponse(prompt, r.text);
      outcomes[id] = ev.passed === ev.total;
      outcomeChecks[id] = `${ev.passed}/${ev.total}`;
      if (saveGens) gens.push({ id, text: r.text, passed: ev.passed, total: ev.total });
      if (ev.passed === ev.total) tp += 1;
      tc += ev.passed;
      tcheck += ev.total;
      tt += 1;
      allTok.push(r.stats?.tokensPerSecond ?? 0);
    }
    if (tt) {
      perTask[task] = { passed: tp, total: tt, rate: Number(((tp / tt) * 100).toFixed(1)),
                        checkPassed: tc, checkTotal: tcheck,
                        checkRate: Number(((tc / tcheck) * 100).toFixed(1)) };
      passed += tp; total += tt; checkPassed += tc; checkTotal += tcheck;
    }
  }
} finally {
  await engine.dispose().catch(() => {});
}
allTok.sort((a, b) => a - b);
const medianTokS = medianSorted(allTok);
const memGB = entry.size ? Number((entry.size / 1024 ** 3).toFixed(3)) : null;
const rate = total ? Number(((passed / total) * 100).toFixed(1)) : 0;
const out = {
  schema: 1, tag, split, splitVersion: manifest.splitVersion ?? "crucible-split-v1",
  file: entry.fileName ?? entry.file, fileSha256: fileSha,
  passed, total, rate, outcomes, outcomeChecks,
  checkPassed, checkTotal, checkRate: checkTotal ? Number(((checkPassed / checkTotal) * 100).toFixed(1)) : 0,
  perTask, memGB, medianTokS, contextSize, threads, ms: Date.now() - t0, forcedLoad: forceLoad,
  qualityPerSec: medianTokS ? Number(((rate / 100) * medianTokS).toFixed(3)) : null,
  qualityPerGB: memGB ? Number((rate / memGB).toFixed(2)) : null,
  suiteVersion: manifest.suiteVersion, taskHash: manifest.taskHash, testHash: manifest.testHash,
  graderPin: split.endsWith("2") ? "crucible-grader-v2" : "crucible-grader-v1",
};
await mkdir(path.join(ROOT, "runs"), { recursive: true });
await writeFile(path.join(ROOT, "runs", `score-${tag}.json`), `${JSON.stringify(out, null, 2)}\n`, "utf8");
if (saveGens && gens.length) {
  await mkdir(path.join(ROOT, "runs", "gens"), { recursive: true });
  await writeFile(path.join(ROOT, "runs", "gens", `${tag}.json`),
    `${JSON.stringify({ model: out.file, split, seed: 42, gens }, null, 2)}\n`, "utf8");
}
if (isHoldout) {
  const suffix = split === "holdout2" ? "2" : "";
  const summary = { ...out, scoredAt: new Date().toISOString(),
                    gitRev: process.env.GIT_REV ?? null };
  await writeFile(path.join(ROOT, "runs", `holdout${suffix}-${tag}.json`), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  await appendFile(path.join(ROOT, "runs", `holdout${suffix}_audit.jsonl`),
    `${JSON.stringify({ tag, file: out.file, fileSha256: fileSha, items: total,
                        rate, scoredAt: summary.scoredAt })}\n`, "utf8");
}
process.stdout.write(`${JSON.stringify({ tag, split, file: out.file, passed: `${passed}/${total}`,
  rate, checkRate: out.checkRate, medianTokS, memGB, qualityPerSec: out.qualityPerSec,
  qualityPerGB: out.qualityPerGB })}\n`);
