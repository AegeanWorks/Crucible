// Item-bootstrap variance for a saved holdout score. No decode, no model.
// Usage: node eval/variance_report.mjs --score runs/score-v7-<tag>.json --tag <tag>
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const args = Object.fromEntries(process.argv.slice(2).map((a, i, l) => (
  a.startsWith("--") ? [a.slice(2), l[i + 1]?.startsWith("--") ? true : l[i + 1]] : []
)).filter((x) => x.length));
if (process.argv.includes("--help") || process.argv.includes("-h")) {
  process.stdout.write("Usage: node eval/variance_report.mjs --score <score.json> --tag <tag>\n");
  process.exit(0);
}
const scorePath = args.score, tag = args.tag;
if (!scorePath || scorePath === true || !tag || tag === true) {
  console.error("Why: --score and --tag are required.");
  process.exit(2);
}
const score = JSON.parse(await readFile(path.resolve(ROOT, scorePath), "utf8"));
const ids = Object.keys(score.outcomes ?? {});
if (!ids.length) {
  console.error("Why: score has no per-item outcomes.");
  process.exit(2);
}
const outcomes = ids.map((id) => Boolean(score.outcomes[id]));
const toks = ids.map((id) => score.tokById?.[id] || score.medianTokS || 0);
const pct = (arr, p) => {
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor((p / 100) * s.length)))];
};
const wilson = (k, n) => {
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Number(((c - h) * 100).toFixed(1)), Number(((c + h) * 100).toFixed(1))];
};
let seed = 20261114;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const rate = [], qs = [], qg = [];
for (let b = 0; b < 2000; b += 1) {
  const idx = Array.from({ length: ids.length }, () => Math.floor(rnd() * ids.length));
  const correct = idx.filter((i) => outcomes[i]).length / ids.length;
  const tt = idx.map((i) => toks[i]).sort((a, b) => a - b);
  const med = tt[Math.floor(tt.length / 2)] || score.medianTokS;
  rate.push(correct * 100);
  qs.push(med ? (correct * 100) / med : 0);
  qg.push(score.memGB ? (correct * 100) / score.memGB : 0);
}
const out = {
  schema: 1, tag,
  items: ids.length,
  observed: { passed: score.passed, rate: score.rate, qualityPerSec: score.qualityPerSec, qualityPerGB: score.qualityPerGB, medianTokS: score.medianTokS },
  ci: {
    rate: { wilson95: wilson(score.passed, ids.length), bootstrap95: [Number(pct(rate, 2.5).toFixed(1)), Number(pct(rate, 97.5).toFixed(1))] },
    qualityPerSec: [Number(pct(qs, 2.5).toFixed(3)), Number(pct(qs, 97.5).toFixed(3))],
    qualityPerGB: [Number(pct(qg, 2.5).toFixed(2)), Number(pct(qg, 97.5).toFixed(2))],
  },
  method: "2000 item-bootstrap resamples; per-item throughput when saved, otherwise fixed median; seed 20261114",
};
await writeFile(path.join(ROOT, "runs", `variance-${tag}.json`), `${JSON.stringify(out, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(out)}\n`);
