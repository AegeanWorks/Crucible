// Apply the frozen run-16 bar to saved v16 wall passes. The bar is recorded in
// docs/run16-stage2-bar.md before any candidate exists: >= 13/20 items, >= 38/61
// checks, Q8 outcomes identical to the F16 sibling, and speed judged only across
// two repeats (ADR-107, ADR-091). This tool reads saved score JSONs; it never
// decodes, so it cannot spend a one-shot wall tag.
//
// Read-only. Exit 0 = ADOPT; 1 = REJECT, TRADEOFF, UNSTABLE, PENDING or
// INVALID; 2 = misuse.
// Usage: node scripts/run16_bar.mjs --f16 <a.json[,b.json]> --q8 <a.json[,b.json]>
//          [--regrade-f16 <a.json[,b.json]>] [--regrade-q8 <a.json[,b.json]>]
//          [--base-f16 runs/v16-base-f16.json] [--base-q8 runs/v16-base-q8.json] [--json]
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let FROZEN_IDS;
try {
  const manifest = JSON.parse(readFileSync(path.join(ROOT, "data", "v16-code.manifest.json"), "utf8"));
  FROZEN_IDS = new Set(manifest.items.map((item) => item.id));
} catch {
  process.stderr.write("Why: data/v16-code.manifest.json is missing or unreadable, so the frozen item set is unknown.\n");
  process.stderr.write("Fix: restore the frozen manifest; the bar cannot verify a wall it cannot name.\n");
  process.exit(1);
}

const USAGE = "Usage: node scripts/run16_bar.mjs --f16 <a.json[,b.json]> --q8 <a.json[,b.json]> "
  + "[--regrade-f16 <a.json[,b.json]>] [--regrade-q8 <a.json[,b.json]>] "
  + "[--base-f16 runs/v16-base-f16.json] [--base-q8 runs/v16-base-q8.json] [--json]";
const BAR = {
  version: "crucible-code-v16",
  graderPin: "crucible-grader-v16",
  items: 13,
  itemsOf: 20,
  checks: 38,
  checksOf: 61,
  speedPasses: 2,
  baseFiles: {
    "base F16 score": "2bdac53ab9a341dca8832a45580128553a0bcb7f3def2563adb15c94efc2b0e6",
    "base Q8 score": "5ef260aa72c9692d664982923dd66ee8d91e7ba325099967ff8cfa496976d1ce",
  },
};

const ARGS = process.argv.slice(2);
const value = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : null;
};
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write(`${USAGE}\n`);
  process.exit(0);
}
const VALUED = new Set(["--f16", "--q8", "--regrade-f16", "--regrade-q8", "--base-f16", "--base-q8"]);
const unknown = ARGS.find((a, i) => a !== "--json" && !VALUED.has(a) && !VALUED.has(ARGS[i - 1]));
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: ${USAGE}\n`);
  process.exit(2);
}
const list = (name, fallback = null) => {
  const raw = value(name) ?? fallback;
  if (raw === null) return null;
  return raw.split(",").map((entry) => entry.trim()).filter(Boolean);
};
const f16Files = list("--f16");
const q8Files = list("--q8");
const regradeF16Files = list("--regrade-f16") ?? [];
const regradeQ8Files = list("--regrade-q8") ?? [];
const baseF16File = value("--base-f16") ?? "runs/v16-base-f16.json";
const baseQ8File = value("--base-q8") ?? "runs/v16-base-q8.json";
if (!f16Files?.length || !q8Files?.length) {
  process.stderr.write(`Why: --f16 and --q8 each need at least one saved score. Fix: ${USAGE}\n`);
  process.exit(2);
}

const load = (rel, label) => {
  const abs = path.resolve(ROOT, rel);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) {
    process.stderr.write(`Why: ${label} path must stay inside the project (got ${rel}).\n`);
    process.exit(2);
  }
  let score;
  try {
    score = JSON.parse(readFileSync(abs, "utf8"));
  } catch {
    process.stderr.write(`Why: cannot read ${label} ${rel}. Fix: pass an existing saved v16 score JSON.\n`);
    process.exit(1);
  }
  const ids = Object.keys(score.outcomes ?? {});
  if (score.version !== BAR.version || score.total !== BAR.itemsOf || ids.length !== BAR.itemsOf) {
    process.stderr.write(`Why: ${rel} is not a complete ${BAR.version} wall pass `
      + `(version ${score.version}, ${score.total ?? "?"} items, ${ids.length} outcomes).\n`);
    process.stderr.write("Fix: score the frozen v16 wall with eval/score_v16.mjs; no other exam fits this bar.\n");
    process.exit(1);
  }
  const missing = [...FROZEN_IDS].filter((id) => !ids.includes(id));
  const extra = ids.filter((id) => !FROZEN_IDS.has(id));
  if (missing.length || extra.length) {
    process.stderr.write(`Why: ${rel} outcomes do not name the frozen v16 items `
      + `(missing ${missing.join(", ") || "none"}; unexpected ${extra.join(", ") || "none"}).\n`);
    process.stderr.write("Fix: a score is only v16 if its outcomes are exactly the 20 frozen ids; re-score it.\n");
    process.exit(1);
  }
  if (score.graderPin !== BAR.graderPin || score.splitVersion !== BAR.version) {
    process.stderr.write(`Why: ${rel} names grader ${score.graderPin ?? "?"} / split ${score.splitVersion ?? "?"}, `
      + `not ${BAR.graderPin} / ${BAR.version}.\n`);
    process.stderr.write("Fix: a score from another pin is a different exam; re-score under pin16.\n");
    process.exit(1);
  }
  if (!Number.isFinite(score.medianTokS) || score.medianTokS <= 0) {
    process.stderr.write(`Why: ${rel} has no usable medianTokS.\nFix: pass a v16 score written by eval/score_v16.mjs.\n`);
    process.exit(1);
  }
  if (!/^[0-9a-f]{64}$/i.test(String(score.fileSha256 ?? ""))) {
    process.stderr.write(`Why: ${rel} has no fileSha256, so it cannot prove which model it measured.\n`);
    process.stderr.write("Fix: pass a v16 score written by eval/score_v16.mjs.\n");
    process.exit(1);
  }
  const expectedBase = BAR.baseFiles[label];
  if (expectedBase && String(score.fileSha256).toLowerCase() !== expectedBase) {
    process.stderr.write(`Why: ${rel} is not the recorded ${label} file (expected ${expectedBase.slice(0, 8)}..., `
      + `got ${String(score.fileSha256).slice(0, 8)}...).\n`);
    process.stderr.write("Fix: pass the saved base score for this wall; a candidate or another model cannot be the baseline.\n");
    process.exit(1);
  }
  return { file: rel, score, ids };
};

const baseF16 = load(baseF16File, "base F16 score");
const baseQ8 = load(baseQ8File, "base Q8 score");
const passes = {
  f16: f16Files.map((rel) => load(rel, "candidate F16 pass")),
  q8: q8Files.map((rel) => load(rel, "candidate Q8 pass")),
};

// A repeat measures the same file, not a different model that happens to share
// the tag family. Mixing them would make every "repeat" number meaningless.
const hashes = (arm) => [...new Set(passes[arm].map((pass) => pass.score.fileSha256.toLowerCase()))];
for (const arm of ["f16", "q8"]) {
  const distinct = hashes(arm);
  if (distinct.length > 1) {
    process.stderr.write(`Why: ${arm.toUpperCase()} passes name ${distinct.length} different model files; `
      + "repeats must measure one file.\n");
    process.stderr.write(`Fix: pass two tags of the same ${arm.toUpperCase()} file, not two different models.\n`);
    process.exit(2);
  }
}
if (hashes("f16")[0] === hashes("q8")[0]) {
  process.stderr.write("Why: the F16 and Q8 arms name the same file; quantization invariance needs two containers.\n");
  process.stderr.write("Fix: pass the F16 file for --f16 and the Q8_0 conversion for --q8.\n");
  process.exit(2);
}

const loadRegrade = (rel) => {
  const abs = path.resolve(ROOT, rel);
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) {
    process.stderr.write(`Why: regrade path must stay inside the project (got ${rel}).\n`);
    process.exit(2);
  }
  let data;
  try {
    data = JSON.parse(readFileSync(abs, "utf8"));
  } catch {
    process.stderr.write(`Why: cannot read regrade ${rel}. Fix: pass the runs/regrade-*.json written by eval/regrade_saved.mjs.\n`);
    process.exit(1);
  }
  if (typeof data.tag !== "string" || !Number.isFinite(data.items)
      || !Number.isFinite(data.regradedPassed) || !Number.isFinite(data.recordedPassed)
      || !Number.isFinite(data.agreement) || !Number.isFinite(data.checkPassed)
      || !Number.isFinite(data.checkTotal)) {
    process.stderr.write(`Why: ${rel} is not a regrade report (missing tag or agreement fields).\n`);
    process.stderr.write("Fix: regenerate it with eval/regrade_saved.mjs for that tag.\n");
    process.exit(1);
  }
  if (data.graderPin !== BAR.graderPin || data.splitVersion !== BAR.version) {
    process.stderr.write(`Why: ${rel} names grader ${data.graderPin ?? "?"} / split ${data.splitVersion ?? "?"}, `
      + `not ${BAR.graderPin} / ${BAR.version}.\n`);
    process.stderr.write("Fix: regrade under data/grader.pin16.json; another pin did not grade this wall.\n");
    process.exit(1);
  }
  return { file: rel, data };
};
const regradeF16 = regradeF16Files.map((rel) => loadRegrade(rel));
const regradeQ8 = regradeQ8Files.map((rel) => loadRegrade(rel));
const regrades = [...regradeF16, ...regradeQ8];
const regradeByTag = new Map();
for (const entry of regrades) {
  if (regradeByTag.has(entry.data.tag)) {
    process.stderr.write(`Why: two regrade files name tag ${entry.data.tag}; each pass has one verdict.\n`);
    process.exit(2);
  }
  regradeByTag.set(entry.data.tag, entry);
}
const passTags = new Map([
  ...passes.f16.map((pass) => [pass.score.tag, "f16"]),
  ...passes.q8.map((pass) => [pass.score.tag, "q8"]),
]);
for (const [entries, arm] of [[regradeF16, "f16"], [regradeQ8, "q8"]]) {
  for (const entry of entries) {
    if (!passTags.has(entry.data.tag)) {
      process.stderr.write(`Why: regrade tag ${entry.data.tag} does not name a supplied candidate pass.\n`);
      process.stderr.write("Fix: pass the regrade file for the same tag as each --f16/--q8 score.\n");
      process.exit(2);
    }
    if (passTags.get(entry.data.tag) !== arm) {
      process.stderr.write(`Why: regrade ${entry.data.tag} was passed as --regrade-${arm} evidence, `
        + `but that tag is a ${passTags.get(entry.data.tag).toUpperCase()} pass.\n`);
      process.stderr.write(`Fix: pass it with --regrade-${passTags.get(entry.data.tag)}.\n`);
      process.exit(2);
    }
  }
}

const sameOutcomes = (left, right) => {
  const ids = [...new Set([...Object.keys(left), ...Object.keys(right)])];
  return ids.filter((id) => (left[id] === true) !== (right[id] === true));
};

const criteria = [];
const reference = passes.f16[0];
const unstableF16 = [];
for (const pass of passes.f16.slice(1)) {
  const diff = sameOutcomes(reference.score.outcomes, pass.score.outcomes);
  if (diff.length) unstableF16.push({ file: pass.file, diff });
}
criteria.push({
  name: "stability",
  passed: unstableF16.length === 0,
  detail: unstableF16.length
    ? `F16 repeats disagree on ${unstableF16.map((entry) => `${entry.file}: ${entry.diff.join(", ")}`).join("; ")} - `
      + "a repeated pass must reproduce the same items (ADR-091)"
    : `${passes.f16.length} F16 pass(es) agree on every item`,
});

const itemPasses = passes.f16.map((pass) => ({ file: pass.file, passed: Number(pass.score.passed) }));
criteria.push({
  name: "items",
  passed: itemPasses.every((entry) => entry.passed >= BAR.items),
  detail: itemPasses.map((entry) => `${entry.passed}/${BAR.itemsOf}`).join(" / ")
    + ` (bar ${BAR.items}/${BAR.itemsOf})`,
});

const checkPasses = passes.f16.map((pass) => ({ file: pass.file, passed: Number(pass.score.checkPassed) }));
criteria.push({
  name: "checks",
  passed: checkPasses.every((entry) => entry.passed >= BAR.checks),
  detail: checkPasses.map((entry) => `${entry.passed}/${BAR.checksOf}`).join(" / ")
    + ` (bar ${BAR.checks}/${BAR.checksOf}; no regression)`,
});

const invariance = passes.q8.map((pass) => ({
  file: pass.file,
  diff: sameOutcomes(reference.score.outcomes, pass.score.outcomes),
  checkDelta: Number(pass.score.checkPassed) - Number(reference.score.checkPassed),
}));
criteria.push({
  name: "invariance",
  passed: invariance.every((entry) => entry.diff.length === 0),
  detail: invariance.every((entry) => entry.diff.length === 0)
    ? `Q8 outcomes identical to F16 (${BAR.itemsOf}/${BAR.itemsOf})`
      + (invariance.every((entry) => entry.checkDelta === 0) ? ", check counts unchanged"
        : `; check delta ${invariance.map((entry) => `${entry.file}: ${entry.checkDelta >= 0 ? "+" : ""}${entry.checkDelta}`).join(", ")}`)
    : `Q8 outcomes differ from F16: ${invariance.map((entry) => `${entry.file}: ${entry.diff.join(", ")}`).join("; ")}`,
});

const regradeChecks = [...passes.f16, ...passes.q8].map((pass) => {
  const entry = regradeByTag.get(pass.score.tag);
  if (!entry) return { tag: pass.score.tag, file: null, passed: null, detail: "no regrade supplied" };
  const data = entry.data;
  const problems = [];
  if (data.items !== pass.score.total) problems.push(`items ${data.items} != score ${pass.score.total}`);
  if (data.recordedPassed !== pass.score.passed) problems.push(`recorded ${data.recordedPassed} != score ${pass.score.passed}`);
  if (data.regradedPassed !== pass.score.passed) problems.push(`regraded ${data.regradedPassed} != score ${pass.score.passed}`);
  if (data.agreement !== pass.score.total) problems.push(`agreement ${data.agreement} != ${pass.score.total}`);
  if (data.checkPassed !== pass.score.checkPassed || data.checkTotal !== pass.score.checkTotal) {
    problems.push(`checks ${data.checkPassed}/${data.checkTotal} != score ${pass.score.checkPassed}/${pass.score.checkTotal}`);
  }
  if (Array.isArray(data.mismatches) && data.mismatches.length) problems.push(`${data.mismatches.length} mismatch(es)`);
  return {
    tag: pass.score.tag,
    file: entry.file,
    passed: problems.length === 0,
    detail: problems.length ? problems.join("; ") : `${data.agreement}/${data.items} agreement, recorded checks reproduce`,
  };
});
const regradesMissing = regradeChecks.filter((entry) => entry.passed === null);
const regradesFailed = regradeChecks.filter((entry) => entry.passed === false);
criteria.push({
  name: "regrade",
  passed: regradesFailed.length ? false : (regrades.length === 0 || regradesMissing.length) ? null : true,
  detail: regradesFailed.length
    ? `saved scores do not regrade exactly: ${regradesFailed.map((entry) => `${entry.tag}: ${entry.detail}`).join("; ")}`
    : regradesMissing.length
      ? `no regrade supplied for ${regradesMissing.map((entry) => entry.tag).join(", ")} - adoption needs the saved text to reproduce the score`
      : `${regradeChecks.length} regrade report(s) reproduce the saved scores exactly`,
});

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const speed = [];
for (const [arm, base] of [["f16", baseF16], ["q8", baseQ8]]) {
  const armPasses = passes[arm];
  const tok = armPasses.map((pass) => Number(pass.score.medianTokS));
  const candidate = median(tok);
  const baseTok = Number(base.score.medianTokS);
  const enough = armPasses.length >= BAR.speedPasses;
  // Adoption switches the serving file, so speed is a gate on the Q8 arm only.
  // The base F16 pass was recorded with --force-load, which makes its tok/s a
  // guard bypass rather than a clean baseline; the F16 number stays visible but
  // cannot reject a candidate.
  const gate = arm === "q8";
  speed.push({
    arm,
    gate,
    passes: armPasses.length,
    candidateTokS: Number(candidate.toFixed(2)),
    baseTokS: baseTok,
    passed: gate ? (enough ? candidate >= baseTok : null) : null,
    note: gate ? null : `informational${base.score.forcedLoad === true ? "; base F16 was --force-load" : ""}`,
  });
}
const speedUnverified = speed.filter((entry) => entry.gate && entry.passed === null);
criteria.push({
  name: "speed",
  passed: speed.some((entry) => entry.gate && entry.passed === false) ? false : speedUnverified.length ? null : true,
  detail: speed.map((entry) => `${entry.arm.toUpperCase()} ${entry.candidateTokS} vs base ${entry.baseTokS} tok/s `
    + `(${entry.passes} pass${entry.passes === 1 ? "" : "es"}`
    + `${entry.gate && entry.passes < BAR.speedPasses ? ", need two" : ""}`
    + `${entry.note ? `; ${entry.note}` : ""})`).join("; "),
});

const failed = criteria.filter((entry) => entry.passed === false);
const unverified = criteria.filter((entry) => entry.passed === null);
const verdict = criteria.some((entry) => entry.name === "regrade" && entry.passed === false)
  ? "INVALID"
  : criteria.some((entry) => entry.name === "stability" && entry.passed === false)
    ? "UNSTABLE"
    : failed.some((entry) => entry.name === "items")
      ? "REJECT"
      : failed.length
        ? "TRADEOFF"
        : unverified.length
          ? "PENDING"
          : "ADOPT";

const summary = {
  bar: BAR,
  verdict,
  baseF16: { file: baseF16.file, items: baseF16.score.passed, checks: baseF16.score.checkPassed,
             medianTokS: baseF16.score.medianTokS, forcedLoad: baseF16.score.forcedLoad === true },
  baseQ8: { file: baseQ8.file, items: baseQ8.score.passed, checks: baseQ8.score.checkPassed,
            medianTokS: baseQ8.score.medianTokS },
  passes: {
    f16: passes.f16.map((pass) => ({ file: pass.file, items: pass.score.passed,
                                     checks: pass.score.checkPassed, medianTokS: pass.score.medianTokS })),
    q8: passes.q8.map((pass) => ({ file: pass.file, items: pass.score.passed,
                                   checks: pass.score.checkPassed, medianTokS: pass.score.medianTokS })),
  },
  speed,
  regrades: regradeChecks,
  criteria,
  failed: failed.map((entry) => entry.name),
  unverified: unverified.map((entry) => entry.name),
};

if (ARGS.includes("--json")) {
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
} else {
  for (const entry of criteria) {
    const state = entry.passed === true ? "ok  " : entry.passed === false ? "FAIL" : "warn";
    process.stdout.write(`${state}  ${entry.name.padEnd(11)} ${entry.detail}\n`);
  }
  if (summary.baseF16.forcedLoad) {
    process.stdout.write("note  the base F16 arm was recorded with --force-load; its tok/s is a guard bypass, not a clean speed baseline\n");
  }
  process.stdout.write(`\nverdict: ${verdict}\n`);
}

process.exit(verdict === "ADOPT" ? 0 : 1);
