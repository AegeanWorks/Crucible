// Before spending a one-shot v16 wall tag, check that this host is decoding in
// the same speed window as the recorded selection baseline. The same base Q8_0
// file measured 30.30 tok/s under a quiet host (runs/score-clean-split-probe.json)
// and 5.48 tok/s under load - a 5.5x swing, far beyond the 18% same-output noise
// floor (ADR-091). A wall speed verdict taken in the loaded window would describe
// the host, not the candidate.
//
// Read-only. Exit 0 = READY (control >= 0.85 of recorded); 1 = LOADED (do not
// spend a wall tag); 2 = misuse.
// Usage: node scripts/run16_speed_control.mjs --control runs/score-<tag>.json [--json]
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = "Usage: node scripts/run16_speed_control.mjs --control runs/score-<tag>.json [--json]";
const RECORDED_TOK_S = 30.3;
// 1/1.18 = 0.847 is the measured same-output noise floor (ADR-091); 0.84 admits
// exactly that spread and refuses anything worse.
const MIN_RATIO = 0.84;
const BASE_Q8_SHA = "5ef260aa72c9692d664982923dd66ee8d91e7ba325099967ff8cfa496976d1ce";
const SELECTION_IDS = 62;

const ARGS = process.argv.slice(2);
const value = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : null;
};
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write(`${USAGE}\n`);
  process.exit(0);
}
const unknown = ARGS.find((a, i) => a !== "--json" && a !== "--control" && ARGS[i - 1] !== "--control");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: ${USAGE}\n`);
  process.exit(2);
}
const rel = value("--control");
if (!rel) {
  process.stderr.write(`Why: --control is required. Fix: ${USAGE}\n`);
  process.exit(2);
}
const abs = path.resolve(ROOT, rel);
if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) {
  process.stderr.write(`Why: control path must stay inside the project (got ${rel}).\n`);
  process.exit(2);
}
let score;
try {
  score = JSON.parse(readFileSync(abs, "utf8"));
} catch {
  process.stderr.write(`Why: cannot read control ${rel}. Fix: pass a score written by eval/score_gguf_file.mjs.\n`);
  process.exit(1);
}
if (score.split !== "train2" || score.total !== SELECTION_IDS || score.checkTotal !== SELECTION_IDS) {
  process.stderr.write(`Why: ${rel} is not a complete ${SELECTION_IDS}-item selection pass `
    + `(split ${score.split ?? "?"}, ${score.total ?? "?"} items).\n`);
  process.stderr.write("Fix: score the base Q8_0 on the off-corpus comprehension+recall IDs into a control tag.\n");
  process.exit(1);
}
if (String(score.fileSha256 ?? "").toLowerCase() !== BASE_Q8_SHA) {
  process.stderr.write(`Why: ${rel} did not measure the serving base (expected ${BASE_Q8_SHA.slice(0, 8)}..., `
    + `got ${String(score.fileSha256 ?? "?").slice(0, 8)}...).\n`);
  process.stderr.write("Fix: the control must be qwen2.5-coder-1.5b-instruct-Q8_0.gguf, not a candidate.\n");
  process.exit(1);
}
if (!Number.isFinite(score.medianTokS) || score.medianTokS <= 0) {
  process.stderr.write(`Why: ${rel} has no usable medianTokS.\nFix: pass a score with per-item throughput.\n`);
  process.exit(1);
}

// A 62-item pass over the wrong 62 items is not the recorded window: the count
// checks above cannot see a drifted ID list, so the set is compared to the
// frozen control IDs (ADR-126).
const IDS_FILE = path.join(ROOT, "runs", "clean-ids.txt");
let expectedIds;
try {
  expectedIds = readFileSync(IDS_FILE, "utf8").trim().split(/[,;\s]+/).filter(Boolean);
} catch {
  process.stderr.write("Why: runs/clean-ids.txt is missing, so the control's item set cannot be verified.\n");
  process.stderr.write("Fix: restore the 62 selection IDs with the corpus chain (README, corpus chain).\n");
  process.exit(1);
}
const measured = Object.keys(score.outcomes ?? {});
const missingIds = expectedIds.filter((id) => !measured.includes(id));
const extraIds = measured.filter((id) => !expectedIds.includes(id));
if (missingIds.length || extraIds.length) {
  const show = (ids) => ids.slice(0, 3).join(", ") + (ids.length > 3 ? `, +${ids.length - 3} more` : "");
  process.stderr.write(`Why: ${rel} did not measure the frozen control item set `
    + `(${missingIds.length} missing${missingIds.length ? `: ${show(missingIds)}` : ""}; `
    + `${extraIds.length} unexpected${extraIds.length ? `: ${show(extraIds)}` : ""}).\n`);
  process.stderr.write("Fix: score the base Q8_0 on exactly the IDs in runs/clean-ids.txt.\n");
  process.exit(1);
}

const tokS = Number(score.medianTokS);
const ratio = tokS / RECORDED_TOK_S;
const ready = ratio >= MIN_RATIO;
const summary = {
  control: rel,
  tokS,
  recordedTokS: RECORDED_TOK_S,
  ratio: Number(ratio.toFixed(3)),
  minRatio: MIN_RATIO,
  verdict: ready ? "READY" : "LOADED",
  note: ready
    ? "this host is within the recorded speed window; wall speed evidence is comparable"
    : "do not spend a one-shot wall tag now; wait for a quiet host and run a new control tag",
};

if (ARGS.includes("--json")) {
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
} else {
  process.stdout.write(`${ready ? "ok  " : "FAIL"}  host speed  ${tokS.toFixed(2)} tok/s vs recorded `
    + `${RECORDED_TOK_S.toFixed(2)} (${summary.ratio}x; need >= ${MIN_RATIO}x)\n`);
  process.stdout.write(`${summary.verdict}: ${summary.note}\n`);
}
process.exit(ready ? 0 : 1);
