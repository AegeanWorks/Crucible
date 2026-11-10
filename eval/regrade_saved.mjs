// Re-grade saved holdout texts with the pinned grader. No model load, no
// decode; this checks that the recorded score is reproducible from the saved
// texts and the pinned suite.
// Usage: node eval/regrade_saved.mjs --tag <tag> --gens runs/gens/<tag>.json --score runs/score-<tag>.json
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { verifyPin, pinHash } from "./grader_pin.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = process.env.CRUCIBLE_MODELDUCK
  ? path.resolve(process.env.CRUCIBLE_MODELDUCK)
  : path.resolve(ROOT, "..", "modelduck");
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, l) => (a.startsWith("--") ? [a.slice(2), l[i + 1]?.startsWith("--") ? true : l[i + 1]] : [])).filter((x) => x.length),
);
if (process.argv.includes("--help") || process.argv.includes("-h")) {
  process.stdout.write("Usage: node eval/regrade_saved.mjs --tag <tag> --gens <file> --score <file> [--pin data/grader.pinN.json]\n");
  process.exit(0);
}
const tag = args.tag;
const gensPath = args.gens;
const scorePath = args.score;
if (!tag || tag === true || !gensPath || gensPath === true || !scorePath || scorePath === true) {
  console.error("Why: --tag, --gens and --score are required. Fix: node eval/regrade_saved.mjs --tag <tag> --gens <file> --score <file>");
  process.exit(2);
}

const pinPath = args.pin && args.pin !== true ? path.resolve(ROOT, args.pin) : path.join(ROOT, "data", "grader.pin2.json");
const pin = JSON.parse(await readFile(pinPath, "utf8"));
await verifyPin(pin, DUCK);
const gens = JSON.parse(await readFile(path.resolve(ROOT, gensPath), "utf8"));
const score = JSON.parse(await readFile(path.resolve(ROOT, scorePath), "utf8"));
if (!Array.isArray(gens.gens)) {
  console.error("Why: gens file has no gens array.");
  process.exit(2);
}
if (!score.outcomes || typeof score.outcomes !== "object") {
  console.error("Why: score file has no per-item outcomes; cannot verify agreement.");
  process.exit(2);
}

const suite = await import(duck("benchmarks/suite.mjs"));
let byId;
if (pin.splitVersion === "crucible-code-v8") {
  const { V8_CODE_ITEMS } = await import("./v8-code-items.mjs");
  byId = new Map(V8_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v14") {
  const { V14_CODE_ITEMS } = await import("./v14-code-items.mjs");
  byId = new Map(V14_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v13") {
  const { V13_CODE_ITEMS } = await import("./v13-code-items.mjs");
  byId = new Map(V13_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v12") {
  const { V12_CODE_ITEMS } = await import("./v12-code-items.mjs");
  byId = new Map(V12_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v11") {
  const { V11_CODE_ITEMS } = await import("./v11-code-items.mjs");
  byId = new Map(V11_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v10") {
  const { V10_CODE_ITEMS } = await import("./v10-code-items.mjs");
  byId = new Map(V10_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v9") {
  const { V9_CODE_ITEMS } = await import("./v9-code-items.mjs");
  byId = new Map(V9_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v7") {
  const { V7_CODE_ITEMS } = await import("./v7-code-items.mjs");
  byId = new Map(V7_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v6") {
  const { V6_CODE_ITEMS } = await import("./v6-code-items.mjs");
  byId = new Map(V6_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v5") {
  const { V5_CODE_ITEMS } = await import("./v5-code-items.mjs");
  byId = new Map(V5_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v4") {
  const { V4_CODE_ITEMS } = await import("./v4-code-items.mjs");
  byId = new Map(V4_CODE_ITEMS.map((p) => [p.id, p]));
} else if (pin.splitVersion === "crucible-code-v3") {
  const { V3_CODE_ITEMS } = await import("./v3-code-items.mjs");
  byId = new Map(V3_CODE_ITEMS.map((p) => [p.id, p]));
} else {
  byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));
}
const mismatches = [];
let checkPassed = 0, checkTotal = 0, passed = 0;
for (const g of gens.gens) {
  const prompt = byId.get(g.id);
  if (!prompt) {
    console.error(`Why: saved text has unknown prompt ${g.id}.`);
    process.exit(2);
  }
  const ev = await suite.evaluateResponse(prompt, g.text);
  const ok = ev.passed === ev.total;
  checkPassed += ev.passed;
  checkTotal += ev.total;
  if (ok) passed += 1;
  if (Boolean(score.outcomes[g.id]) !== ok) {
    mismatches.push({ id: g.id, recorded: score.outcomes[g.id], regraded: ok,
                      checks: `${ev.passed}/${ev.total}` });
  }
}
const out = {
  schema: 1,
  tag,
  split: score.split,
  items: gens.gens.length,
  regradedPassed: passed,
  recordedPassed: score.passed,
  agreement: gens.gens.length - mismatches.length,
  agreementRate: Number((((gens.gens.length - mismatches.length) / gens.gens.length) * 100).toFixed(1)),
  checkPassed, checkTotal,
  mismatches,
  graderPin: pin.pinName,
  pinHash: pinHash(pin),
  testHash: pin.testHash,
  splitVersion: pin.splitVersion,
};
await mkdir(path.join(ROOT, "runs"), { recursive: true });
await writeFile(path.join(ROOT, "runs", `regrade-${tag}.json`), `${JSON.stringify(out, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(out)}\n`);
if (mismatches.length || passed !== score.passed) process.exit(1);
