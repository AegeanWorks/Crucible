// Serving-path benchmark: speculative decoding with a draft model.
//
// The pinned ModelDuck engine has no draft support, so this measures the lever
// standalone (same node-llama-cpp build the engine uses) rather than changing
// the frozen grader. Train split only - no wall item is decoded here.
//
// Greedy sampling (temperature 0) plus verification makes speculation lossless:
// the target model accepts only tokens it would have produced itself, so the
// text must be byte-identical to the no-draft arm. This script asserts that,
// which is what would let a future engine adopt drafts without invalidating a
// score.
//
// Usage: node scripts/bench_speculation.mjs [--items 6] [--max-draft 8,16] [--context 2048]
import path from "node:path";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "./duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const MODELS = path.join(process.env.USERPROFILE ?? process.env.HOME ?? "", ".modelduck", "models");
const TARGET = "qwen2.5-coder-1.5b-instruct-Q8_0.gguf";
const DRAFT = "qwen2.5-coder-0.5b-Q8_0.gguf";

const ARGS = process.argv.slice(2);
const value = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : null;
};
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node scripts/bench_speculation.mjs [--items 6] [--max-draft 8,16] [--context 2048] [--out <file>]\n");
  process.exit(0);
}
const VALUED = new Set(["--items", "--max-draft", "--context", "--out"]);
const unknown = ARGS.find((a, i) => !VALUED.has(a) && !VALUED.has(ARGS[i - 1]));
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/bench_speculation.mjs [--items 6] [--max-draft 8,16] [--context 2048]\n`);
  process.exit(2);
}
const ITEMS = Number(value("--items") ?? 6);
const CONTEXT = Number(value("--context") ?? 2048);
const DRAFTS = String(value("--max-draft") ?? "8,16").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
if (!DRAFTS.length) {
  process.stderr.write("Why: --max-draft needs at least one positive integer (e.g. 8,16).\n");
  process.exit(2);
}

const { getLlama } = await import(pathToFileURL(path.join(DUCK, "node_modules", "node-llama-cpp", "dist", "index.js")).href);
const suite = await import(duck("benchmarks/suite.mjs"));
const train = JSON.parse(await readFile(path.join(ROOT, "data", "train2.manifest.json"), "utf8"));
const splitPrompts = Object.values(train.trainIds).flat();
const byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));
const prompts = splitPrompts.map((id) => byId.get(id)).filter(Boolean).slice(0, ITEMS);
if (prompts.length < ITEMS) {
  process.stderr.write(`Why: only ${prompts.length} of ${ITEMS} train2 prompts resolved in the pinned suite.\n`);
  process.exit(2);
}

const llama = await getLlama();
const loadModel = async (file, label) => {
  const started = Date.now();
  const model = await llama.loadModel({ modelPath: path.join(MODELS, file), gpuLayers: 0 });
  process.stdout.write(`[load] ${label} ${file} ${(Date.now() - started) / 1000}s\n`);
  return model;
};
const targetModel = await loadModel(TARGET, "target");
const draftModel = await loadModel(DRAFT, "draft");
// Every arm creates and releases its own contexts: a sequence stays reserved
// until its context is disposed, and the draft sequence is not freed by
// predictor.dispose(), so the draft context is per-arm as well.

async function run({ draftMax = 0 }) {
  const { DraftSequenceTokenPredictor, LlamaChatSession } = await import(
    pathToFileURL(path.join(DUCK, "node_modules", "node-llama-cpp", "dist", "index.js")).href
  );
  const targetContext = await targetModel.createContext({ contextSize: CONTEXT, sequences: 1, threads: 8, batchSize: 512 });
  const draftContext = draftMax
    ? await draftModel.createContext({ contextSize: CONTEXT, sequences: 1, threads: 8, batchSize: 512 })
    : null;
  const predictor = draftMax
    ? new DraftSequenceTokenPredictor(draftContext.getSequence(), { maxTokens: draftMax, minTokens: 0 })
    : undefined;
  const sequence = targetContext.getSequence(predictor ? { tokenPredictor: predictor } : undefined);
  const session = new LlamaChatSession({ contextSequence: sequence, systemPrompt: suite.SYSTEM_PROMPT });
  const out = [];
  try {
    for (const prompt of prompts) {
      const started = Date.now();
      const text = await session.prompt(prompt.prompt, {
        temperature: 0,
        topP: 1,
        topK: 40,
        minP: 0.05,
        repeatPenalty: { penalty: 1 },
        seed: 42,
        maxTokens: prompt.maxTokens,
      });
      const ms = Math.max(1, Date.now() - started);
      session.resetChatHistory();
      out.push({ id: prompt.id, text, ms });
    }
  } finally {
    session.dispose?.();
    predictor?.dispose?.();
    await targetContext.dispose();
    await draftContext?.dispose();
  }
  return out;
}

const arms = [{ name: "no-draft", rows: await run({ draftMax: 0 }) }];
for (const draftMax of DRAFTS) {
  arms.push({ name: `draft${draftMax}`, rows: await run({ draftMax }) });
}

const baseline = arms[0];
const results = arms.map((arm) => {
  const identical = arm.rows.filter((row, i) => row.text === baseline.rows[i].text).length;
  const totalMs = arm.rows.reduce((sum, row) => sum + row.ms, 0);
  return {
    arm: arm.name,
    items: arm.rows.length,
    identicalToBaseline: identical,
    totalMs,
    msPerItem: Math.round(totalMs / arm.rows.length),
    speedup: Number((baseline.rows.reduce((s, r) => s + r.ms, 0) / totalMs).toFixed(3)),
    changed: arm.rows.filter((row, i) => row.text !== baseline.rows[i].text).map((row) => row.id),
  };
});

const summary = {
  target: TARGET,
  draft: DRAFT,
  contextSize: CONTEXT,
  threads: 8,
  items: prompts.map((p) => p.id),
  arms: results,
  verdict: results.every((arm) => arm.identicalToBaseline === arm.items)
    ? "lossless: every arm reproduced the baseline text exactly"
    : "LOSSY: an arm changed the generated text",
};
const outPath = value("--out") ? path.resolve(ROOT, value("--out")) : null;
if (outPath) {
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
}
process.stdout.write(`${JSON.stringify(summary.arms, null, 2)}\n${summary.verdict}\n`);

await targetModel.dispose();
await draftModel.dispose();
await llama.dispose();
