// The human-gated v16 wall chain, as one command. It runs the steps recorded in
// docs/run16-stage3-selection.md in their required order: a same-session host
// control first (stop if the window is LOADED), then the four one-shot passes
// (two F16 tags, two Q8 tags), their regrades, and finally the frozen bar.
//
// It never spends a tag by itself: eval/score_v16.mjs still refuses without
// HOLDOUT_APPROVER=human and still refuses a tag that already has artifacts.
// This tool refuses earlier, before any decode starts, so a mis-sequenced run
// wastes no wall time.
//
// Exit 0 = bar printed ADOPT; 1 = a step failed or the bar did not adopt;
// 2 = misuse, missing approval, or a candidate tag already spent.
// Usage: node scripts/run16_wall.mjs [--date YYYYMMDD] [--dry-run] [--json]
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = "Usage: node scripts/run16_wall.mjs [--date YYYYMMDD] [--dry-run] [--json]";
const CANDIDATE_TAGS = ["run16b-f16-a", "run16b-f16-b", "run16b-q8-a", "run16b-q8-b"];
const MINUTE = 60 * 1000;

// The selection passes that chose run16b recorded these exact bytes; a wall pass
// on different bytes would not be the selected candidate (ADR-125).
export const CANDIDATE_FILES = {
  "train-run16b-F16.gguf": "3e02bd7f0f3021608d7409b70733099adf1d762ac1e20bc447de40f54172580d",
  "train-run16b-Q8_0.gguf": "fda199beb1834e1a8f31943b43755ea2a8a98ba07058c1a7a457df0d93749f08",
};

export function buildPlan({ date, ids }) {
  const controlTag = `run16-control-${date}`;
  const pass = (file, tag) => ({
    label: `score ${tag}`,
    file: "eval/score_v16.mjs",
    args: ["--file", file, "--tag", tag, "--context", "4096"],
    timeoutMs: 90 * MINUTE,
  });
  const regrade = (tag) => ({
    label: `regrade ${tag}`,
    file: "eval/regrade_saved.mjs",
    args: ["--tag", tag, "--gens", `runs/gens/v16-${tag}.json`,
      "--score", `runs/score-v16-${tag}.json`, "--pin", "data/grader.pin16.json"],
    timeoutMs: 15 * MINUTE,
  });
  return [
    {
      label: `control ${controlTag}`,
      file: "eval/score_gguf_file.mjs",
      args: ["--file", "qwen2.5-coder-1.5b-instruct-Q8_0.gguf", "--split", "train2",
        "--ids", ids, "--tag", controlTag, "--context", "4096"],
      timeoutMs: 45 * MINUTE,
    },
    {
      label: "control16 window check",
      file: "scripts/run16_speed_control.mjs",
      args: ["--control", `runs/score-${controlTag}.json`],
      timeoutMs: 5 * MINUTE,
    },
    pass("train-run16b-F16.gguf", CANDIDATE_TAGS[0]),
    pass("train-run16b-F16.gguf", CANDIDATE_TAGS[1]),
    pass("train-run16b-Q8_0.gguf", CANDIDATE_TAGS[2]),
    pass("train-run16b-Q8_0.gguf", CANDIDATE_TAGS[3]),
    ...CANDIDATE_TAGS.map(regrade),
    {
      label: "bar16 verdict",
      file: "scripts/run16_bar.mjs",
      args: [
        "--f16", `runs/score-v16-${CANDIDATE_TAGS[0]}.json,runs/score-v16-${CANDIDATE_TAGS[1]}.json`,
        "--q8", `runs/score-v16-${CANDIDATE_TAGS[2]}.json,runs/score-v16-${CANDIDATE_TAGS[3]}.json`,
        "--regrade-f16", `runs/regrade-${CANDIDATE_TAGS[0]}.json,runs/regrade-${CANDIDATE_TAGS[1]}.json`,
        "--regrade-q8", `runs/regrade-${CANDIDATE_TAGS[2]}.json,runs/regrade-${CANDIDATE_TAGS[3]}.json`,
        "--json",
      ],
      timeoutMs: 5 * MINUTE,
    },
  ];
}

export function preflight({ root = ROOT, tags = CANDIDATE_TAGS } = {}) {
  const spent = [];
  for (const tag of tags) {
    for (const rel of [`runs/v16-${tag}.json`, `runs/score-v16-${tag}.json`]) {
      if (existsSync(path.join(root, rel))) spent.push(rel);
    }
  }
  return spent;
}

// Resolve each candidate in the scorer's own models directory and compare its
// bytes to the selection pass. Injected `shaFile`/`modelsDir` keep the unit
// tests on small fixtures.
export async function verifyCandidates({ modelsDir, shaFile, expected = CANDIDATE_FILES }) {
  const problems = [];
  for (const [file, want] of Object.entries(expected)) {
    const abs = path.join(modelsDir, file);
    if (!existsSync(abs)) {
      problems.push(`${file}: not found in ${modelsDir}`);
      continue;
    }
    const got = await shaFile(abs);
    if (got !== want) problems.push(`${file}: ${got.slice(0, 12)} != selected ${want.slice(0, 12)}`);
  }
  return problems;
}

export function runPlan({ steps, run }) {
  for (const [index, step] of steps.entries()) {
    const code = run(step);
    if (code !== 0) return { ok: false, index, step: step.label, code };
  }
  return { ok: true, index: steps.length };
}

async function main() {
  const args = process.argv.slice(2);
  const value = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : null;
  };
  if (args.includes("--help") || args.includes("-h")) {
    process.stdout.write(`${USAGE}\n`);
    process.exit(0);
  }
  const known = new Set(["--help", "-h", "--dry-run", "--json", "--date"]);
  const unknown = args.find((a, i) => !known.has(a) && args[i - 1] !== "--date");
  if (unknown) {
    process.stderr.write(`Why: unknown flag ${unknown}. Fix: ${USAGE}\n`);
    process.exit(2);
  }
  const rawDate = value("--date");
  if (rawDate !== null && !/^\d{8}$/.test(rawDate)) {
    process.stderr.write(`Why: --date must be YYYYMMDD (got ${rawDate}). Fix: ${USAGE}\n`);
    process.exit(2);
  }
  const dryRun = args.includes("--dry-run");
  const date = rawDate ?? new Date().toISOString().slice(0, 10).replaceAll("-", "");

  if (!dryRun && process.env.HOLDOUT_APPROVER !== "human") {
    process.stderr.write("Why: a v16 wall pass needs a human approver; none is set.\n");
    process.stderr.write("Fix: the owner sets $env:HOLDOUT_APPROVER = \"human\" for this one run.\n");
    process.exit(2);
  }

  let ids = "";
  try {
    ids = readFileSync(path.join(ROOT, "runs", "clean-ids.txt"), "utf8").trim();
  } catch {
    process.stderr.write("Why: runs/clean-ids.txt is missing, so the 62 control IDs are unknown.\n");
    process.stderr.write("Fix: restore the selection IDs with the corpus chain (README, corpus chain).\n");
    process.exit(2);
  }
  const steps = buildPlan({ date, ids });

  if (dryRun) {
    if (args.includes("--json")) {
      process.stdout.write(`${JSON.stringify({ date, steps }, null, 2)}\n`);
    } else {
      steps.forEach((step, i) => process.stdout.write(`${i + 1}. ${step.label}\n`));
      process.stdout.write("dry run: nothing executed, no wall tag spent\n");
    }
    process.exit(0);
  }

  const spent = preflight({ root: ROOT });
  if (spent.length) {
    process.stderr.write(`Why: a candidate tag already has artifacts (${spent.join(", ")}).\n`);
    process.stderr.write("Fix: a spent tag cannot be re-run; inspect the saved pass instead of rescoring.\n");
    process.exit(2);
  }

  const { duckRoot } = await import("./duck-root.mjs");
  const duck = (relative) => pathToFileURL(path.join(duckRoot(), relative)).href;
  const { resolvePaths } = await import(duck("src/config.js"));
  const { createHash } = await import("node:crypto");
  const { createReadStream } = await import("node:fs");
  const shaFile = (file) => new Promise((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(file)
      .on("data", (chunk) => hash.update(chunk))
      .on("end", () => resolve(hash.digest("hex")))
      .on("error", reject);
  });
  const modelsDir = resolvePaths({}).models;
  process.stdout.write(`[wall] verifying the selected candidate bytes in ${modelsDir}\n`);
  const problems = await verifyCandidates({ modelsDir, shaFile });
  if (problems.length) {
    for (const line of problems) process.stderr.write(`[wall] candidate mismatch: ${line}\n`);
    process.stderr.write("Why: the wall would score bytes the selection pass never measured.\n");
    process.stderr.write("Fix: restore the selected GGUFs, or re-select and record a new candidate first.\n");
    process.exit(2);
  }
  process.stdout.write("[wall] both candidate files match their selection hashes\n");

  const run = (step) => {
    process.stdout.write(`\n[wall] ${step.label}\n`);
    const result = spawnSync(process.execPath, [path.join(ROOT, step.file), ...step.args], {
      cwd: ROOT, stdio: "inherit", timeout: step.timeoutMs, windowsHide: true,
    });
    if (result.error) process.stderr.write(`[wall] ${step.label}: ${result.error.message}\n`);
    return result.status ?? 1;
  };
  const outcome = runPlan({ steps, run });
  if (!outcome.ok) {
    if (outcome.index === steps.length - 1 && outcome.step.startsWith("bar16")) {
      process.stdout.write(`[wall] chain complete; bar16 exit ${outcome.code} `
        + "(0 = ADOPT, 1 = not adopted)\n");
      process.exit(1);
    }
    process.stderr.write(`[wall] stopped at step ${outcome.index + 1}/${steps.length}: `
      + `${outcome.step} (exit ${outcome.code})\n`);
    process.exit(1);
  }
  process.stdout.write(`[wall] all ${steps.length} steps finished; the bar's verdict is the exit code\n`);
  process.exit(0);
}

const entry = process.argv[1] ? path.resolve(process.argv[1]) : "";
if (entry === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`Why: the wall chain could not start (${error.message}).\n`);
    process.stderr.write("Fix: run node scripts/run16_wall.mjs --dry-run to check the plan, then retry.\n");
    process.exit(1);
  });
}
