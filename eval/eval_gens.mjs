// Grade HF generations with the suite's own checks (ModelDuck is the exam).
// Usage: node eval/eval_gens.mjs --tag <gens-tag>
// Reads runs/gens/<tag>.json, evaluates each text with evaluateResponse,
// prints item rate + per-task rates. Writes runs/gens/<tag>.score.json.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";
import { qualityStats } from "./hf_stats.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, l) => (a.startsWith("--") ? [a.slice(2), l[i + 1]?.startsWith("--") ? true : l[i + 1]] : [])).filter((x) => x.length),
);
const tag = args.tag;
const blindAudit = Object.hasOwn(args, "blind-audit");
if (!tag || tag === true) {
  console.error("Why: missing --tag. Fix: node eval/eval_gens.mjs --tag <gens-tag>");
  process.exit(2);
}
let gens;
try {
  gens = JSON.parse(await readFile(path.join(ROOT, "runs", "gens", `${tag}.json`), "utf8"));
} catch (e) {
  console.error(`Why: gens file missing/unreadable for tag ${tag}. Fix: run the generator for --tag ${tag} first (see train/gen_hf.py).`);
  process.exit(2);
}
const suite = await import(duck("benchmarks/suite.mjs"));
const byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));
const { evaluateResponse } = suite;

const perTask = {};
const rubric = {};
const blind = [];
let passed = 0;
for (const g of gens.gens) {
  const prompt = byId.get(g.id);
  if (!prompt) throw new Error(`unknown prompt ${g.id}`);
  const ev = await evaluateResponse(prompt, g.text);
  const ok = ev.passed === ev.total;
  passed += ok ? 1 : 0;
  const t = prompt.category;
  perTask[t] ??= { passed: 0, total: 0 };
  perTask[t].passed += ok ? 1 : 0;
  perTask[t].total += 1;
  // D&A rubric (IDEA-1481 criterion half): per-check-type pass rates.
  for (const c of ev.checks ?? []) {
    rubric[c.type] ??= { passed: 0, total: 0 };
    rubric[c.type].passed += c.passed ? 1 : 0;
    rubric[c.type].total += 1;
  }
  // Blind describer (IDEA-1481 split half): assessor sees structure, never text.
  blind.push({ id: g.id, category: prompt.category,
    checkTypes: (prompt.checks ?? []).map((c) => c.type), verdict: ok ? "pass" : "fail" });
}
const total = gens.gens.length;
const checkPassed = Object.values(rubric).reduce((s, c) => s + (c.passed ?? 0), 0);
const checkTotal = Object.values(rubric).reduce((s, c) => s + (c.total ?? 0), 0);
const rate = total ? Number(((passed / total) * 100).toFixed(1)) : 0;
const stats = gens.stats ?? null;
const efficiency = qualityStats({
  rate,
  tokPerSec: stats?.tok_s,
  modelGB: stats?.model_gb,
});
const out = { tag, model: gens.model, split: gens.split, seed: gens.seed,
  passed, total, rate, perTask, rubric,
  checkPassed, checkTotal,
  checkRate: checkTotal ? Number(((checkPassed / checkTotal) * 100).toFixed(1)) : 0,
  ...(stats ? { stats, ...efficiency } : {}) };
await writeFile(path.join(ROOT, "runs", "gens", `${tag}.score.json`), `${JSON.stringify(out, null, 2)}\n`, "utf8");
if (blindAudit) {
  await writeFile(path.join(ROOT, "runs", "gens", `${tag}.blind.json`), `${JSON.stringify({ tag, items: blind }, null, 2)}\n`, "utf8");
}
process.stdout.write(`${JSON.stringify(out)}\n`);
