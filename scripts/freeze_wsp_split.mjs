// Freeze the WSP probe/holdout split. Clones freeze_split.mjs guarantees (Stage 2 D5).
// Probe: 30 math (10 templates x3 re-rolls) + 3 code calibration (ModelDuck train IDs,
// scored separately). Holdout: 40 fresh math (20 arithmetic + 20 word). Writes the
// probe manifest (committed), the sealed holdout IDs (gitignored) and the holdout
// hash (committed). Overlap 0 or exit 1. Refuses re-freeze without human flag.
// Usage: node scripts/freeze_wsp_split.mjs [--dry-run|--check]
// Re-freeze: WSP_ALLOW_REFREEZE=human node scripts/freeze_wsp_split.mjs
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "./duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = path.join(duckRoot(), "benchmarks");
const duckUrl = (f) => pathToFileURL(path.resolve(DUCK, f)).href;
const sha = (t) => createHash("sha256").update(t).digest("hex");
const ARGS = process.argv.slice(2);
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node scripts/freeze_wsp_split.mjs [--dry-run|--check]\n");
  process.exit(0);
}
const unknown = ARGS.find((a) => a !== "--dry-run" && a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}; a silent fall-through would take the write path.\n`);
  process.stderr.write("Fix: node scripts/freeze_wsp_split.mjs [--dry-run|--check]\n");
  process.exit(2);
}
const DRY = ARGS.includes("--dry-run");
const CHECK = ARGS.includes("--check");

const { tuneRungs } = await import(duckUrl("tasks.mjs"));
const rungs = tuneRungs();
const duckTrain = new Set(Object.values(rungs.pool ?? {}).flat());
const duckHold = new Set(Object.values(rungs.holdout ?? {}).flat());
const duckAll = new Set([...duckTrain, ...duckHold]);

const PROBE_MATH = [
  ["wsp-math-001", "Compute 37 * 48 step by step. Show each partial product, then the final number only."],
  ["wsp-math-002", "Compute 53 * 26 step by step. Show each partial product, then the final number only."],
  ["wsp-math-003", "Compute 71 * 34 step by step. Show each partial product, then the final number only."],
  ["wsp-math-004", "Compute 1234 + 5678 + 9012 step by step. Show carries, then the final sum."],
  ["wsp-math-005", "Compute 2451 + 3789 + 5106 step by step. Show carries, then the final sum."],
  ["wsp-math-006", "Compute 6078 + 1234 + 8891 step by step. Show carries, then the final sum."],
  ["wsp-math-007", "A store has 3 boxes with 24 pencils each, then buys 18 more. How many pencils total? Show each step."],
  ["wsp-math-008", "A store has 5 boxes with 17 pencils each, then buys 23 more. How many pencils total? Show each step."],
  ["wsp-math-009", "A store has 4 boxes with 31 pencils each, then buys 12 more. How many pencils total? Show each step."],
  ["wsp-math-010", "Solve: (96 / 4) + (15 * 3) - 17. Show each operation in order."],
  ["wsp-math-011", "Solve: (84 / 7) + (12 * 4) - 9. Show each operation in order."],
  ["wsp-math-012", "Solve: (120 / 5) + (11 * 6) - 14. Show each operation in order."],
  ["wsp-math-013", "What is 7 * 8 * 9? Multiply left to right, showing each intermediate result."],
  ["wsp-math-014", "What is 6 * 7 * 8? Multiply left to right, showing each intermediate result."],
  ["wsp-math-015", "What is 9 * 5 * 4? Multiply left to right, showing each intermediate result."],
  ["wsp-math-016", "If a train goes 60 km/h for 2.5 hours, how far? Show the multiplication steps."],
  ["wsp-math-017", "If a train goes 75 km/h for 3.5 hours, how far? Show the multiplication steps."],
  ["wsp-math-018", "If a train goes 48 km/h for 4.25 hours, how far? Show the multiplication steps."],
  ["wsp-math-019", "Compute GCD(48, 180) by listing divisors step by step."],
  ["wsp-math-020", "Compute GCD(56, 98) by listing divisors step by step."],
  ["wsp-math-021", "Compute GCD(81, 135) by listing divisors step by step."],
  ["wsp-math-022", "Add 3/7 + 5/14. Show common denominator steps, then the simplified fraction."],
  ["wsp-math-023", "Add 2/5 + 3/10. Show common denominator steps, then the simplified fraction."],
  ["wsp-math-024", "Add 5/8 + 1/4. Show common denominator steps, then the simplified fraction."],
  ["wsp-math-025", "A rectangle is 13 by 17. Compute area by splitting 13 = 10 + 3. Show steps."],
  ["wsp-math-026", "A rectangle is 14 by 19. Compute area by splitting 14 = 10 + 4. Show steps."],
  ["wsp-math-027", "A rectangle is 16 by 23. Compute area by splitting 16 = 10 + 6. Show steps."],
  ["wsp-math-028", "Count from 7 to 49 in steps of 6, then sum the list. Show the list and the sum."],
  ["wsp-math-029", "Count from 5 to 45 in steps of 5, then sum the list. Show the list and the sum."],
  ["wsp-math-030", "Count from 11 to 60 in steps of 7, then sum the list. Show the list and the sum."],
];
const PROBE_CAL = [
  ["wsp-cal-001", "repo-format-cents"],
  ["wsp-cal-002", "bug-sum-to"],
  ["wsp-cal-003", "repo-cart-total"],
];
const PROBE_SANITY = [
  ["wsp-san-c01", "What is the output of this code: print(2 * 3 + 4)? Answer with the number only."],
  ["wsp-san-c02", "What is the output of this code: x = [1, 2, 3]; print(len(x) + x[0])? Answer with the number only."],
  ["wsp-san-c03", "What is the output of this code: print('ab' * 3)? Answer with the exact string only."],
  ["wsp-san-r01", "Passage: The red box holds 7 marbles and the blue box holds 5 marbles. How many marbles are in the red box? Answer with the number only."],
  ["wsp-san-r02", "Passage: Anna left on Tuesday and returned on Friday. On which day did Anna leave? Answer with the day name only."],
  ["wsp-san-r03", "Passage: The combination is 4-8-15-16-23. What is the third number? Answer with the number only."],
  ["wsp-san-p01", "True or false: water boils at 100 degrees Celsius at sea level. Answer true or false only."],
  ["wsp-san-p02", "Which of these words is a verb: apple, run, blue? Answer with the word only."],
  ["wsp-san-p03", "If all bloops are razzies and all razzies are lazzies, are all bloops lazzies? Answer yes or no only."],
];
const HOLDOUT = [
  ["wsp-hold-001", "Compute 8045 - 2976 - 1834 step by step. Show borrows, then the final difference."],
  ["wsp-hold-002", "Compute 512 * 19 step by step. Show each partial product, then the final number only."],
  ["wsp-hold-003", "Compute 936 / 12 + 44 * 3 step by step. Show division first, then multiplication, then addition."],
  ["wsp-hold-004", "Compute 7^3 + 5^2 - 99 step by step. Show each power, then add and subtract in order."],
  ["wsp-hold-005", "Compute 1001 - 456 + 789 - 234 step by step, left to right. Show each intermediate result."],
  ["wsp-hold-006", "Compute 25 * 16 / 10 + 37 step by step. Show multiplication, division, then addition."],
  ["wsp-hold-007", "Compute GCD(144, 96) by listing divisors step by step."],
  ["wsp-hold-008", "Compute LCM(12, 18) by listing multiples step by step."],
  ["wsp-hold-009", "Add 7/12 + 5/18. Show common denominator steps, then the simplified fraction."],
  ["wsp-hold-010", "Subtract 11/15 - 2/5. Show common denominator steps, then the simplified result."],
  ["wsp-hold-011", "A rectangle is 21 by 15. Compute area by splitting 21 = 20 + 1. Show steps."],
  ["wsp-hold-012", "Compute 308 * 6 + 149 * 4 step by step. Show each product, then the sum."],
  ["wsp-hold-013", "Divide 672 by 14 step by step with long division. Show each digit of the quotient."],
  ["wsp-hold-014", "Compute 15% of 240 plus 25% of 160 step by step. Show each percentage, then the total."],
  ["wsp-hold-015", "Count from 100 down to 40 in steps of 12, then sum the list. Show the list and the sum."],
  ["wsp-hold-016", "Compute 9 * 11 * 7 step by step, left to right. Show each intermediate product."],
  ["wsp-hold-017", "Compute (250 + 175) / 25 - 6 * 2 step by step. Show parentheses first, then division and multiplication, then subtraction."],
  ["wsp-hold-018", "Round 4783 to the nearest hundred, then add 2950. Show the rounding step, then the sum."],
  ["wsp-hold-019", "Compute 3/4 of 288 plus 2/3 of 147 step by step. Show each fraction of the whole, then the total."],
  ["wsp-hold-020", "Find the missing number: 17 + ? = 43, then multiply it by 6. Show solving for the missing number, then the product."],
  ["wsp-hold-021", "A library has 8 shelves with 45 books each, then receives 67 more books. How many books total? Show each step."],
  ["wsp-hold-022", "A baker makes 6 trays of 28 cookies, sells 94, then bakes 55 more. How many cookies remain? Show each step."],
  ["wsp-hold-023", "A bus carries 52 passengers, drops 18 at the first stop, picks up 25 at the second. How many aboard? Show each step."],
  ["wsp-hold-024", "Maya saves 125 coins in January, 140 in February, spends 88 in March. How much is left? Show each step."],
  ["wsp-hold-025", "A garden has 9 rows with 16 carrots each; 37 are pulled for soup. How many remain? Show each step."],
  ["wsp-hold-026", "Tom runs 5 km on Monday, 7 km on Wednesday, 4 km on Friday. What is the total and the daily average? Show steps."],
  ["wsp-hold-027", "A school orders 12 packs of pencils with 36 in each pack for 380 students. How many extra pencils remain? Show each step."],
  ["wsp-hold-028", "A painter needs 3 coats on 4 walls of 28 square meters each, using 1 liter per 12 square meters per coat. How many liters total? Show each step."],
  ["wsp-hold-029", "A farmer collects 960 eggs, packs them in boxes of 30, then sells 19 boxes. How many eggs are left unpacked or unsold? Show each step."],
  ["wsp-hold-030", "A shop sells 143 notebooks on Monday, twice as many on Tuesday, then 89 are returned. How many net sold? Show each step."],
  ["wsp-hold-031", "Lena reads 22 pages per day for 14 days, then 35 pages per day for 6 days. How many pages total? Show each step."],
  ["wsp-hold-032", "A warehouse ships 45 crates with 24 bottles each; 130 bottles break. How many intact bottles shipped? Show each step."],
  ["wsp-hold-033", "A team scores 17, 24, 19, and 31 points in four games. What is the total and is it above 90? Show the addition steps."],
  ["wsp-hold-034", "A pool holds 2400 liters; 650 drain out, then 1150 are refilled. How much is in the pool? Show each step."],
  ["wsp-hold-035", "A taxi charges 40 base plus 12 per km for a 23 km trip, split among 4 riders. How much each? Show division last."],
  ["wsp-hold-036", "A class of 32 shares 288 stickers equally, then each gives away 3. How many does each keep? Show each step."],
  ["wsp-hold-037", "A phone battery drops 8 percent per hour for 5 hours from 100, then charges 45. What is the final level? Show each step."],
  ["wsp-hold-038", "A recipe needs 350 g flour per batch; a baker makes 4 batches and spills 120 g. How much flour was used net? Show each step."],
  ["wsp-hold-039", "A stadium has 6 sections with 450 seats each; 1975 tickets are sold. How many seats stay empty? Show each step."],
  ["wsp-hold-040", "A delivery van drives 85 km, then 120 km, then back 60 km toward start. How far from the start? Show each step."],
];

const probeMathIds = PROBE_MATH.map(([id]) => id);
const calIds = PROBE_CAL.map(([, duckId]) => duckId);
const holdIds = HOLDOUT.map(([id]) => id);
const sanIds = PROBE_SANITY.map(([id]) => id);

const PROBE_ANS = {
  "wsp-math-001": "1776", "wsp-math-002": "1378", "wsp-math-003": "2414",  "wsp-math-004": "15924", "wsp-math-005": "11346", "wsp-math-006": "16203",
  "wsp-math-007": "90", "wsp-math-008": "108", "wsp-math-009": "136",
  "wsp-math-010": "52", "wsp-math-011": "51", "wsp-math-012": "76",
  "wsp-math-013": "504", "wsp-math-014": "336", "wsp-math-015": "180",
  "wsp-math-016": "150", "wsp-math-017": "262.5", "wsp-math-018": "204",
  "wsp-math-019": "12", "wsp-math-020": "14", "wsp-math-021": "27",
  "wsp-math-022": "11/14", "wsp-math-023": "7/10", "wsp-math-024": "7/8",
  "wsp-math-025": "221", "wsp-math-026": "266", "wsp-math-027": "368",
  "wsp-math-028": "224", "wsp-math-029": "225", "wsp-math-030": "284",
};
const SAN_ANS = {
  "wsp-san-c01": "10", "wsp-san-c02": "4", "wsp-san-c03": "ababab",
  "wsp-san-r01": "7", "wsp-san-r02": "Tuesday", "wsp-san-r03": "15",
  "wsp-san-p01": "true", "wsp-san-p02": "run", "wsp-san-p03": "yes",
};
const HOLD_ANS = {
  "wsp-hold-001": "3235", "wsp-hold-002": "9728", "wsp-hold-003": "210",
  "wsp-hold-004": "269", "wsp-hold-005": "1100", "wsp-hold-006": "77",
  "wsp-hold-007": "48", "wsp-hold-008": "36", "wsp-hold-009": "31/36",
  "wsp-hold-010": "1/3", "wsp-hold-011": "315", "wsp-hold-012": "2444",
  "wsp-hold-013": "48", "wsp-hold-014": "76", "wsp-hold-015": "420",
  "wsp-hold-016": "693", "wsp-hold-017": "5", "wsp-hold-018": "7750",
  "wsp-hold-019": "314", "wsp-hold-020": "156", "wsp-hold-021": "427",
  "wsp-hold-022": "129", "wsp-hold-023": "59", "wsp-hold-024": "177",
  "wsp-hold-025": "107", "wsp-hold-026": "16", "wsp-hold-027": "52",
  "wsp-hold-028": "28", "wsp-hold-029": "390", "wsp-hold-030": "340",
  "wsp-hold-031": "518", "wsp-hold-032": "950", "wsp-hold-033": "91",
  "wsp-hold-034": "2900", "wsp-hold-035": "79", "wsp-hold-036": "6",
  "wsp-hold-037": "105", "wsp-hold-038": "1280", "wsp-hold-039": "725",
  "wsp-hold-040": "145",
};

// Overlap audits
const badMathDuck = probeMathIds.filter((id) => duckAll.has(id));
const badHoldDuck = holdIds.filter((id) => duckAll.has(id));
const badProbeHold = probeMathIds.filter((id) => holdIds.includes(id));
const badCalTrain = calIds.filter((id) => !duckTrain.has(id));
const badSanDuck = sanIds.filter((id) => duckAll.has(id));
const badSanHold = sanIds.filter((id) => holdIds.includes(id));
const badSanMath = sanIds.filter((id) => probeMathIds.includes(id));
if (badMathDuck.length || badHoldDuck.length || badProbeHold.length || badCalTrain.length || badSanDuck.length || badSanHold.length || badSanMath.length) {
  process.stderr.write(`[freeze:wsp] OVERLAP cal-train-missing=${badCalTrain.join(",")} math-duck=${badMathDuck.join(",")} hold-duck=${badHoldDuck.join(",")} probe-hold=${badProbeHold.join(",")} san-duck=${badSanDuck.join(",")} san-hold=${badSanHold.join(",")} san-math=${badSanMath.join(",")}\n`);
  process.exit(1);
}

const probeManifest = {
  schema: 1,
  model: "HuggingFaceTB/SmolLM2-135M-Instruct",
  counts: { math: PROBE_MATH.length, calibration: PROBE_CAL.length, sanity: PROBE_SANITY.length, holdout_arith: 20, holdout_word: 20 },
  math: PROBE_MATH.map(([id, prompt]) => ({ id, prompt, answer: PROBE_ANS[id] ?? null })),
  calibration: PROBE_CAL.map(([wspId, duckId]) => ({ id: wspId, duckId })),
  sanity: PROBE_SANITY.map(([id, prompt]) => ({ id, prompt, answer: SAN_ANS[id] ?? null })),
  kill: { below_pp: 15, above_pp: 90 },
};
const probeText = `${JSON.stringify(probeManifest, null, 2)}\n`;
const holdoutObj = { schema: 1, ids: HOLDOUT.map(([id, prompt]) => ({ id, prompt, answer: HOLD_ANS[id] ?? null })) };
const holdoutText = `${JSON.stringify(holdoutObj, null, 2)}\n`;
const holdoutHashLine = `${sha(holdoutText)}  wsp-holdout.ids.json\n`;

if (CHECK) {
  // Read-only: verify the committed identity and, when a local seal exists, its
  // bytes. A missing seal is normal on a fresh clone and is not a failure.
  const problems = [];
  const readOrNull = async (p) => {
    try { return await readFile(p, "utf8"); } catch { return null; }
  };
  if ((await readOrNull(path.join(ROOT, "data", "wsp-probe.manifest.json"))) !== probeText) {
    problems.push("data/wsp-probe.manifest.json");
  }
  if ((await readOrNull(path.join(ROOT, "data", "wsp-holdout.sha256"))) !== holdoutHashLine) {
    problems.push("data/wsp-holdout.sha256");
  }
  const sealText = await readOrNull(path.join(ROOT, ".sealed", "wsp-holdout.ids.json"));
  if (sealText !== null && sha(sealText) !== sha(holdoutText)) {
    problems.push(".sealed/wsp-holdout.ids.json");
  }
  if (problems.length) {
    for (const problem of problems) process.stderr.write(`[freeze:wsp:check] DRIFT: ${problem}\n`);
    process.exit(1);
  }
  process.stdout.write(`[freeze:wsp:check] ok probe=${PROBE_MATH.length}+${PROBE_CAL.length}cal+${PROBE_SANITY.length}san holdout=${HOLDOUT.length} overlap=0 hash=${sha(holdoutText).slice(0, 8)} seal=${sealText === null ? "absent" : "ok"}\n`);
  process.exit(0);
}

if (DRY) {
  process.stdout.write(`[freeze:wsp] dry-run probe=${PROBE_MATH.length}+${PROBE_CAL.length}cal+${PROBE_SANITY.length}san holdout=${HOLDOUT.length} overlap=0\n`);
  process.exit(0);
}

const sealedPath = path.join(ROOT, ".sealed", "wsp-holdout.ids.json");
let exists = false;
try { await access(sealedPath); exists = true; } catch { exists = false; }
if (exists && process.env.WSP_ALLOW_REFREEZE !== "human") {
  process.stderr.write("[freeze:wsp] sealed holdout exists; re-freeze needs WSP_ALLOW_REFREEZE=human\n");
  process.exit(1);
}
// Holdout content is hardcoded: refuse before writing anything if it ever drifts.
try {
  const prev = await readFile(path.join(ROOT, "data", "wsp-holdout.sha256"), "utf8");
  if (prev.split(" ")[0].trim() !== sha(holdoutText)) {
    process.stderr.write("[freeze:wsp] REFUSED holdout content drift; not writing manifest or seal\n");
    process.exit(1);
  }
} catch { /* first freeze: no previous hash */ }
await mkdir(path.join(ROOT, "data"), { recursive: true });
await mkdir(path.join(ROOT, ".sealed"), { recursive: true });
await writeFile(path.join(ROOT, "data", "wsp-probe.manifest.json"), probeText, "utf8");
await writeFile(sealedPath, holdoutText, "utf8");
await writeFile(path.join(ROOT, "data", "wsp-holdout.sha256"), holdoutHashLine, "utf8");
let ok = false;
try {
  const back = await readFile(sealedPath, "utf8");
  ok = sha(back) === sha(holdoutText);
} catch { ok = false; }
process.stdout.write(`[freeze:wsp] probe=${PROBE_MATH.length}+${PROBE_CAL.length}cal+${PROBE_SANITY.length}san holdout=${HOLDOUT.length} overlap=0 sealed-roundtrip=${ok ? "ok" : "FAIL"}\n`);
if (!ok) process.exit(1);
