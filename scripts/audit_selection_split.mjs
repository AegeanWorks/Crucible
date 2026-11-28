// Selection-split audit: a candidate must be selected on items the training
// corpus does not contain. Run-15 selected on train2's `code` task and scored
// 62/76 (+4) there, then failed the wall with zero net change - because all 76
// of those IDs are training rows (ADR-088). This gate makes that measurable
// before training rather than after a spent wall.
//
// Read-only. Exit 0 = the requested selection tasks are disjoint from the
// corpus; 1 = contamination; 2 = misuse.
// Usage: node scripts/audit_selection_split.mjs
//          [--corpus runs/corpus/run13.combined.json]
//          [--split data/train2.manifest.json]
//          [--tasks code,comprehension]      (default: every task in the split)
//          [--json]
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const ARGS = process.argv.slice(2);
const value = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : null;
};
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node scripts/audit_selection_split.mjs [--corpus <file>] [--split <file>] [--tasks a,b] [--json]\n");
  process.exit(0);
}
const VALUED = new Set(["--corpus", "--split", "--tasks"]);
const unknown = ARGS.find((a, i) => a !== "--json" && !VALUED.has(a) && !VALUED.has(ARGS[i - 1]));
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/audit_selection_split.mjs [--corpus <file>] [--split <file>] [--tasks a,b] [--json]\n`);
  process.exit(2);
}

const corpusRel = value("--corpus") ?? "runs/corpus/run13.combined.json";
const splitRel = value("--split") ?? "data/train2.manifest.json";
for (const rel of [corpusRel, splitRel]) {
  if (path.isAbsolute(rel) || rel.split(/[\\/]/).includes("..")) {
    process.stderr.write(`Why: paths must be project-relative and stay inside it (got ${rel}).\n`);
    process.exit(2);
  }
}

let corpus;
let split;
try {
  corpus = JSON.parse(readFileSync(path.join(ROOT, corpusRel), "utf8"));
} catch {
  process.stderr.write(`Why: cannot read corpus ${corpusRel}.\n`);
  process.stderr.write("Fix: rebuild it (node train/gen_run13_dp.mjs) or pass --corpus with an existing file.\n");
  process.exit(2);
}
try {
  split = JSON.parse(readFileSync(path.join(ROOT, splitRel), "utf8"));
} catch {
  process.stderr.write(`Why: cannot read split manifest ${splitRel}.\n`);
  process.exit(2);
}
if (!Array.isArray(corpus) || !split.trainIds) {
  process.stderr.write(`Why: ${corpusRel} must be a row array and ${splitRel} must carry trainIds.\n`);
  process.exit(2);
}

const corpusIds = new Set(corpus.map((row) => row.id));
const requested = value("--tasks")
  ? value("--tasks").split(",").map((task) => task.trim()).filter(Boolean)
  : Object.keys(split.trainIds);
const missingTasks = requested.filter((task) => !split.trainIds[task]);
if (missingTasks.length) {
  process.stderr.write(`Why: split has no task(s) ${missingTasks.join(", ")} (have: ${Object.keys(split.trainIds).join(", ")}).\n`);
  process.exit(2);
}

const perTask = requested.map((task) => {
  const ids = split.trainIds[task];
  const contaminated = ids.filter((id) => corpusIds.has(id));
  return {
    task,
    ids: ids.length,
    inCorpus: contaminated.length,
    clean: ids.length - contaminated.length,
    contaminationRate: ids.length ? Number((contaminated.length / ids.length).toFixed(3)) : 0,
    exampleInCorpus: contaminated.slice(0, 3),
  };
});

const totals = {
  ids: perTask.reduce((sum, task) => sum + task.ids, 0),
  inCorpus: perTask.reduce((sum, task) => sum + task.inCorpus, 0),
};
totals.clean = totals.ids - totals.inCorpus;
totals.contaminationRate = totals.ids ? Number((totals.inCorpus / totals.ids).toFixed(3)) : 0;

// A split is usable for selection only when none of its requested items came
// from the corpus; per-task cleanliness lets a mixed split still be salvaged.
const cleanTasks = perTask.filter((task) => task.inCorpus === 0);
const usable = cleanTasks.length > 0;
const summary = {
  corpus: corpusRel,
  split: splitRel,
  corpusRows: corpus.length,
  perTask,
  totals,
  usable,
  recommendedSelection: usable
    ? {
      tasks: cleanTasks.map((task) => task.task),
      ids: cleanTasks.reduce((sum, task) => sum + task.ids, 0),
      contaminationRate: 0,
    }
    : null,
  verdict: totals.inCorpus === 0
    ? "selection split is disjoint from the corpus"
    : usable
      ? `${cleanTasks.length} task(s) are clean; ${totals.inCorpus}/${totals.ids} selected IDs are training rows`
      : `every requested task is contaminated (${totals.inCorpus}/${totals.ids}) - selection would measure memorization`,
};

if (ARGS.includes("--json")) {
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
} else {
  for (const task of perTask) {
    const flag = task.inCorpus ? "CONTAMINATED" : "clean";
    process.stdout.write(`${flag.padEnd(13)} ${task.task.padEnd(14)} ${task.inCorpus}/${task.ids} in corpus`
      + `${task.exampleInCorpus.length ? ` (e.g. ${task.exampleInCorpus.join(", ")})` : ""}\n`);
  }
  process.stdout.write(`\n${summary.verdict}\n`);
  if (usable) {
    process.stdout.write(`Select on: ${summary.recommendedSelection.tasks.join(" + ")} `
      + `(${summary.recommendedSelection.ids} IDs, 0% training contamination)\n`);
  }
}
process.exit(totals.inCorpus === 0 ? 0 : 1);
