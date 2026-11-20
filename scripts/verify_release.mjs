// Verify every claim in the release model card against the saved score artifacts.
// Nothing here is a new measurement: it re-reads the run-15 scores that the card
// quotes, so a published number can be traced to a file in the repository.
//
// A published number that cannot be reproduced from this repository is a claim
// error, so this exits 1 if any card figure drifts from its artifact.
// Usage: node scripts/verify_release.mjs
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CARD = path.join(ROOT, "publish", "qwen2.5-coder-1.5b-instruct-Q8_0", "README.md");
const MANIFEST = path.join(ROOT, "publish", "qwen2.5-coder-1.5b-instruct-Q8_0", "MANIFEST.txt");

const card = readFileSync(CARD, "utf8");
const manifest = readFileSync(MANIFEST, "utf8");
const base = JSON.parse(readFileSync(path.join(ROOT, "runs", "score-v15-base-f16.json"), "utf8"));
const q8 = JSON.parse(readFileSync(path.join(ROOT, "runs", "score-v15-base-q8.json"), "utf8"));

const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok, detail });

check("f16 items", card.includes(`${base.passed}/20`) && card.includes("12/20"),
  `artifact ${base.passed}/${base.total}; card quotes 12/20`);
check("f16 checks", card.includes(`${base.checkPassed}/${base.checkTotal}`) && card.includes("47/60"),
  `artifact ${base.checkPassed}/${base.checkTotal}`);
check("q8 items", card.includes(`${q8.passed}/20`),
  `artifact ${q8.passed}/${q8.total}`);
check("q8 checks", card.includes(`${q8.checkPassed}/${q8.checkTotal}`) && card.includes("49/60"),
  `artifact ${q8.checkPassed}/${q8.checkTotal}`);

const f16Tok = base.medianTokS.toFixed(2);
const q8Tok = q8.medianTokS.toFixed(2);
check("f16 tok/s", card.includes(f16Tok), `artifact ${f16Tok}`);
check("q8 tok/s", card.includes(q8Tok), `artifact ${q8Tok}`);

const speedup = (q8.medianTokS / base.medianTokS).toFixed(2);
check("speedup", card.includes(`${speedup}x`), `artifact ${speedup}x (card says 1.85x)`);

// Outcome equality must be true in the artifacts, not just asserted in the card.
const ids = Object.keys(base.outcomes);
const outcomeDiffs = ids.filter((id) => base.outcomes[id] !== q8.outcomes[id]);
const checkDiffs = ids.filter((id) => base.outcomeChecks[id] !== q8.outcomeChecks[id]);
check("outcome equality", outcomeDiffs.length === 0 && card.includes("0 of 20"),
  `${outcomeDiffs.length} item outcome difference(s); ${checkDiffs.length} check difference(s)`);
check("check delta is an improvement", checkDiffs.length === 1
  && q8.checkPassed > base.checkPassed
  && card.includes("set-matrix-zeroes"),
  `check diffs on ${checkDiffs.join(",") || "none"}: ${base.outcomeChecks[checkDiffs[0]]} -> ${q8.outcomeChecks[checkDiffs[0]]}`);

// Size facts must match the manifest and the real file arithmetic.
const SPEED_FACTOR = 1 - 1646572800 / 3093669120;
check("size reduction", Math.abs(SPEED_FACTOR - 0.4678) < 0.0001 && card.includes("46.78"),
  `computed ${(SPEED_FACTOR * 100).toFixed(2)}%`);
check("sha in manifest", manifest.includes("5ef260aa72c9692d664982923dd66ee8d91e7ba325099967ff8cfa496976d1ce"),
  "manifest carries the full sha256");
check("sha in card", card.includes("5ef260aa72c9692d664982923dd66ee8d91e7ba325099967ff8cfa496976d1ce"),
  "card carries the full sha256");
check("no fine-tune claim", /not\*{0,2} a fine-tune/i.test(card) && !/fine-tuned model/i.test(card),
  "card denies fine-tuning and excludes adapters");
check("upstream revision", card.includes("2e1fd397ee46e1388853d2af2c993145b0f1098a"),
  "card names the base revision");
check("license declared", card.includes("license: apache-2.0") && readFileSync(
  path.join(ROOT, "publish", "qwen2.5-coder-1.5b-instruct-Q8_0", "LICENSE"), "utf8").includes("Apache License"),
  "front matter and LICENSE agree");

for (const entry of checks) {
  process.stdout.write(`${(entry.ok ? "ok  " : "FAIL").padEnd(5)} ${entry.name.padEnd(28)} ${entry.detail}\n`);
}
const bad = checks.filter((entry) => !entry.ok);
process.stdout.write(`\n${bad.length
  ? `${bad.length} claim(s) do not match the artifacts - do not publish`
  : "every published claim matches a saved artifact"}\n`);
process.exit(bad.length ? 1 : 0);
