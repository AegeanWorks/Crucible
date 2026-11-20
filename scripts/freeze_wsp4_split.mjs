// Freeze the WSP mode-4 (math exact-fail, pair-removal) probe/holdout split.
// Mirrors scripts/freeze_wsp2_split.mjs guarantees with a third seal; never
// touches mode-1 or mode-2 files. Probe: 30 math-exact items (25 hard across
// 10 stepwise templates + 5 easy single-step anchors, D4-1) + the shared
// 9-item sanity battery. Holdout: 40 fresh items (34 hard + 6 anchors).
// Writes the probe manifest (committed), the sealed holdout (gitignored) and
// the holdout hash (committed). Overlap 0 or exit 1, incl. mode-1/mode-2 ID
// prefixes and probe-vs-holdout prompt text. Refuses re-freeze without human
// flag. CLI is fail-closed: unknown flags and bare --help never write.
// Usage: node scripts/freeze_wsp4_split.mjs [--dry-run|--check|--help]
// Re-freeze: WSP4_ALLOW_REFREEZE=human node scripts/freeze_wsp4_split.mjs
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

const argv = process.argv.slice(2);
const known = new Set(["--dry-run", "--check", "--help"]);
const unknown = argv.filter((a) => a.startsWith("--") && !known.has(a));
if (unknown.length) {
  process.stderr.write(`Why: unknown flag ${unknown[0]}. Fix: node scripts/freeze_wsp4_split.mjs [--dry-run|--check|--help]\n`);
  process.exit(2);
}
if (argv.includes("--help")) {
  process.stdout.write("Usage: node scripts/freeze_wsp4_split.mjs [--dry-run|--check|--help]\n");
  process.exit(0);
}
const DRY = argv.includes("--dry-run");
const CHECK = argv.includes("--check");

const { tuneRungs } = await import(duckUrl("tasks.mjs"));
const rungs = tuneRungs();
const duckTrain = new Set(Object.values(rungs.pool ?? {}).flat());
const duckHold = new Set(Object.values(rungs.holdout ?? {}).flat());
const duckAll = new Set([...duckTrain, ...duckHold]);

const PROBE_HARD = [
  ["wsp4-math-001", "Compute 58 * 64 step by step. Show each partial product, then the final number only.", "3712"],
  ["wsp4-math-002", "Compute 47 * 53 step by step. Show each partial product, then the final number only.", "2491"],
  ["wsp4-math-003", "Compute 69 * 72 step by step. Show each partial product, then the final number only.", "4968"],
  ["wsp4-math-004", "Compute 2847 + 3956 + 1288 step by step. Show carries, then the final sum.", "8091"],
  ["wsp4-math-005", "Compute 1234 + 5678 + 9012 step by step. Show carries, then the final sum.", "15924"],
  ["wsp4-math-006", "Compute 3456 + 789 + 1234 step by step. Show carries, then the final sum.", "5479"],
  ["wsp4-math-007", "A warehouse has 5 crates with 36 bottles each, then ships 47. How many left? Show each step.", "133"],
  ["wsp4-math-008", "A warehouse has 4 crates with 28 bottles each, then receives 19 more. How many total? Show each step.", "131"],
  ["wsp4-math-009", "Solve: (84 / 6) + (13 * 7) - 29. Show each operation in order, then the final number only.", "76"],
  ["wsp4-math-010", "Solve: (96 / 4) + (15 * 3) - 17. Show each operation in order, then the final number only.", "52"],
  ["wsp4-math-011", "Solve: (72 / 9) + (11 * 6) - 25. Show each operation in order, then the final number only.", "49"],
  ["wsp4-math-012", "What is 9 * 11 * 6? Multiply left to right, showing each intermediate result, then the final number only.", "594"],
  ["wsp4-math-013", "What is 4 * 12 * 5? Multiply left to right, showing each intermediate result, then the final number only.", "240"],
  ["wsp4-math-014", "A bus goes 75 km/h for 3.2 hours. How far? Show the multiplication steps, then the final number only.", "240"],
  ["wsp4-math-015", "A train goes 60 km/h for 2.5 hours. How far? Show the multiplication steps, then the final number only.", "150"],
  ["wsp4-math-016", "Compute GCD(72, 210) by listing divisors step by step, then the final number only.", "6"],
  ["wsp4-math-017", "Compute GCD(48, 180) by listing divisors step by step, then the final number only.", "12"],
  ["wsp4-math-018", "Add 5/12 + 7/18. Show common denominator steps, then the simplified fraction.", "29/36"],
  ["wsp4-math-019", "Add 1/4 + 2/3. Show common denominator steps, then the simplified fraction.", "11/12"],
  ["wsp4-math-020", "Add 3/7 + 5/14. Show common denominator steps, then the simplified fraction.", "11/14"],
  ["wsp4-math-021", "A field is 23 by 19. Compute area by splitting 23 = 20 + 3. Show steps, then the final number only.", "437"],
  ["wsp4-math-022", "A field is 34 by 12. Compute area by splitting 34 = 30 + 4. Show steps, then the final number only.", "408"],
  ["wsp4-math-023", "Count from 11 to 71 in steps of 7, then sum the list. Show the list and the sum, ending with the final number.", "351"],
  ["wsp4-math-024", "Count from 7 to 49 in steps of 6, then sum the list. Show the list and the sum, ending with the final number.", "224"],
  ["wsp4-math-025", "Count from 5 to 50 in steps of 5, then sum the list. Show the list and the sum, ending with the final number.", "275"],
];
const PROBE_ANCHOR = [
  ["wsp4-anc-001", "What is 2 + 3? Show one step, then the final number only.", "5"],
  ["wsp4-anc-002", "What is 7 + 8? Show one step, then the final number only.", "15"],
  ["wsp4-anc-003", "What is 3 * 4? Show one step, then the final number only.", "12"],
  ["wsp4-anc-004", "What is 6 * 7? Show one step, then the final number only.", "42"],
  ["wsp4-anc-005", "What is 12 * 12? Show one step, then the final number only.", "144"],
];
const PROBE_SANITY = [
  ["wsp-san-c01", "What is the output of this code: print(2 * 3 + 4)? Answer with the number only.", "10"],
  ["wsp-san-c02", "What is the output of this code: x = [1, 2, 3]; print(len(x) + x[0])? Answer with the number only.", "4"],
  ["wsp-san-c03", "What is the output of this code: print('ab' * 3)? Answer with the exact string only.", "ababab"],
  ["wsp-san-r01", "Passage: The red box holds 7 marbles and the blue box holds 5 marbles. How many marbles are in the red box? Answer with the number only.", "7"],
  ["wsp-san-r02", "Passage: Anna left on Tuesday and returned on Friday. On which day did Anna leave? Answer with the day name only.", "Tuesday"],
  ["wsp-san-r03", "Passage: The combination is 4-8-15-16-23. What is the third number? Answer with the number only.", "15"],
  ["wsp-san-p01", "True or false: water boils at 100 degrees Celsius at sea level. Answer true or false only.", "true"],
  ["wsp-san-p02", "Which of these words is a verb: apple, run, blue? Answer with the word only.", "run"],
  ["wsp-san-p03", "If all bloops are razzies and all razzies are lazzies, are all bloops lazzies? Answer yes or no only.", "yes"],
];
const HOLDOUT = [
  ["wsp4-hold-001", "Compute 36 * 45 step by step. Show each partial product, then the final number only.", "1620"],
  ["wsp4-hold-002", "Compute 52 * 61 step by step. Show each partial product, then the final number only.", "3172"],
  ["wsp4-hold-003", "Compute 74 * 38 step by step. Show each partial product, then the final number only.", "2812"],
  ["wsp4-hold-004", "Compute 83 * 27 step by step. Show each partial product, then the final number only.", "2241"],
  ["wsp4-hold-005", "Compute 1111 + 2222 + 3333 step by step. Show carries, then the final sum.", "6666"],
  ["wsp4-hold-006", "Compute 4567 + 890 + 123 step by step. Show carries, then the final sum.", "5580"],
  ["wsp4-hold-007", "Compute 7890 + 1234 + 567 step by step. Show carries, then the final sum.", "9691"],
  ["wsp4-hold-008", "Compute 2345 + 6789 + 101 step by step. Show carries, then the final sum.", "9235"],
  ["wsp4-hold-009", "A warehouse has 6 crates with 24 bottles each, then ships 30. How many left? Show each step.", "114"],
  ["wsp4-hold-010", "A warehouse has 3 crates with 45 bottles each, then receives 22 more. How many total? Show each step.", "157"],
  ["wsp4-hold-011", "A warehouse has 7 crates with 15 bottles each, then ships 40. How many left? Show each step.", "65"],
  ["wsp4-hold-012", "Solve: (60 / 5) + (12 * 4) - 20. Show each operation in order, then the final number only.", "40"],
  ["wsp4-hold-013", "Solve: (100 / 10) + (9 * 8) - 33. Show each operation in order, then the final number only.", "49"],
  ["wsp4-hold-014", "Solve: (48 / 6) + (14 * 5) - 31. Show each operation in order, then the final number only.", "47"],
  ["wsp4-hold-015", "Solve: (90 / 9) + (16 * 2) - 12. Show each operation in order, then the final number only.", "30"],
  ["wsp4-hold-016", "What is 7 * 8 * 3? Multiply left to right, showing each intermediate result, then the final number only.", "168"],
  ["wsp4-hold-017", "What is 5 * 9 * 4? Multiply left to right, showing each intermediate result, then the final number only.", "180"],
  ["wsp4-hold-018", "What is 6 * 6 * 6? Multiply left to right, showing each intermediate result, then the final number only.", "216"],
  ["wsp4-hold-019", "A bus goes 80 km/h for 1.5 hours. How far? Show the multiplication steps, then the final number only.", "120"],
  ["wsp4-hold-020", "A bus goes 55 km/h for 4 hours. How far? Show the multiplication steps, then the final number only.", "220"],
  ["wsp4-hold-021", "A train goes 90 km/h for 2.5 hours. How far? Show the multiplication steps, then the final number only.", "225"],
  ["wsp4-hold-022", "Compute GCD(36, 60) by listing divisors step by step, then the final number only.", "12"],
  ["wsp4-hold-023", "Compute GCD(24, 36) by listing divisors step by step, then the final number only.", "12"],
  ["wsp4-hold-024", "Compute GCD(100, 75) by listing divisors step by step, then the final number only.", "25"],
  ["wsp4-hold-025", "Add 1/2 + 1/3. Show common denominator steps, then the simplified fraction.", "5/6"],
  ["wsp4-hold-026", "Add 2/5 + 1/10. Show common denominator steps, then the simplified fraction.", "1/2"],
  ["wsp4-hold-027", "Add 3/8 + 1/4. Show common denominator steps, then the simplified fraction.", "5/8"],
  ["wsp4-hold-028", "Add 4/9 + 1/3. Show common denominator steps, then the simplified fraction.", "7/9"],
  ["wsp4-hold-029", "A field is 27 by 14. Compute area by splitting 27 = 20 + 7. Show steps, then the final number only.", "378"],
  ["wsp4-hold-030", "A field is 41 by 16. Compute area by splitting 41 = 40 + 1. Show steps, then the final number only.", "656"],
  ["wsp4-hold-031", "A field is 52 by 11. Compute area by splitting 52 = 50 + 2. Show steps, then the final number only.", "572"],
  ["wsp4-hold-032", "Count from 3 to 30 in steps of 3, then sum the list. Show the list and the sum, ending with the final number.", "165"],
  ["wsp4-hold-033", "Count from 10 to 100 in steps of 10, then sum the list. Show the list and the sum, ending with the final number.", "550"],
  ["wsp4-hold-034", "Count from 2 to 20 in steps of 2, then sum the list. Show the list and the sum, ending with the final number.", "110"],
  ["wsp4-hold-035", "What is 4 + 5? Show one step, then the final number only.", "9"],
  ["wsp4-hold-036", "What is 9 + 6? Show one step, then the final number only.", "15"],
  ["wsp4-hold-037", "What is 5 * 6? Show one step, then the final number only.", "30"],
  ["wsp4-hold-038", "What is 8 * 7? Show one step, then the final number only.", "56"],
  ["wsp4-hold-039", "What is 11 * 11? Show one step, then the final number only.", "121"],
  ["wsp4-hold-040", "What is 15 + 27? Show one step, then the final number only.", "42"],
];

const PROBE_MATH = [...PROBE_HARD, ...PROBE_ANCHOR];
const probeMathIds = PROBE_MATH.map(([id]) => id);
const holdIds = HOLDOUT.map(([id]) => id);
const sanIds = PROBE_SANITY.map(([id]) => id);
const probeTexts = new Set(PROBE_MATH.map(([, prompt]) => prompt));
const MODE1_PREFIX = (id) => /^(wsp-math|wsp-hold|wsp-cal|wsp-san)-/.test(id) && !id.startsWith("wsp-san-");
const MODE2_PREFIX = (id) => id.startsWith("wsp2-");

// Overlap audits: duck suite, intra-split, prior-mode ID spaces, prompt text.
const badMathDuck = probeMathIds.filter((id) => duckAll.has(id));
const badHoldDuck = holdIds.filter((id) => duckAll.has(id));
const badSanDuck = sanIds.filter((id) => duckAll.has(id));
const badProbeHold = probeMathIds.filter((id) => holdIds.includes(id));
const badSanHold = sanIds.filter((id) => holdIds.includes(id));
const badSanMath = sanIds.filter((id) => probeMathIds.includes(id));
const badMode1 = [...probeMathIds, ...holdIds].filter((id) => MODE1_PREFIX(id));
const badMode2 = [...probeMathIds, ...holdIds, ...sanIds].filter((id) => MODE2_PREFIX(id));
const badText = HOLDOUT.filter(([, prompt]) => probeTexts.has(prompt)).map(([id]) => id);
if (badMathDuck.length || badHoldDuck.length || badProbeHold.length || badSanDuck.length || badSanHold.length || badSanMath.length || badMode1.length || badMode2.length || badText.length) {
  process.stderr.write(`[freeze:wsp4] OVERLAP math-duck=${badMathDuck.join(",")} hold-duck=${badHoldDuck.join(",")} probe-hold=${badProbeHold.join(",")} san-duck=${badSanDuck.join(",")} san-hold=${badSanHold.join(",")} san-math=${badSanMath.join(",")} mode1=${badMode1.join(",")} mode2=${badMode2.join(",")} text=${badText.join(",")}\n`);
  process.exit(1);
}

const probeManifest = {
  schema: 1,
  kind: "math-exact",
  model: "HuggingFaceTB/SmolLM2-135M-Instruct",
  counts: { math: PROBE_MATH.length, hard: PROBE_HARD.length, anchors: PROBE_ANCHOR.length, calibration: 0, sanity: PROBE_SANITY.length, holdout_hard: 34, holdout_anchor: 6 },
  math: PROBE_MATH.map(([id, prompt, answer]) => ({ id, prompt, answer })),
  calibration: [],
  sanity: PROBE_SANITY.map(([id, prompt, answer]) => ({ id, prompt, answer })),
  kill: { exact_fail_below_pp: 70, n_pass_min: 3 },
};
const probeText = `${JSON.stringify(probeManifest, null, 2)}\n`;
const holdoutObj = { schema: 1, kind: "math-exact", ids: HOLDOUT.map(([id, prompt, answer]) => ({ id, prompt, answer })) };
const holdoutText = `${JSON.stringify(holdoutObj, null, 2)}\n`;

if (DRY) {
  process.stdout.write(`[freeze:wsp4] dry-run probe=${PROBE_HARD.length}+${PROBE_ANCHOR.length}anc+0cal+${PROBE_SANITY.length}san holdout=${HOLDOUT.length} overlap=0\n`);
  process.exit(0);
}

const sealedPath = path.join(ROOT, ".sealed", "wsp4-holdout.ids.json");
const hashPath = path.join(ROOT, "data", "wsp4-holdout.sha256");
const manifestPath = path.join(ROOT, "data", "wsp4-probe.manifest.json");

if (CHECK) {
  let manifest, sealed, hashLine;
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    sealed = await readFile(sealedPath, "utf8");
    hashLine = (await readFile(hashPath, "utf8")).split(" ")[0].trim();
  } catch (e) {
    process.stderr.write(`[freeze:wsp4] CHECK missing artifact: ${e.message}\n`);
    process.exit(1);
  }
  const okCount = manifest.math?.length === 30 && (manifest.calibration ?? []).length === 0 && manifest.sanity?.length === 9;
  const okHash = sha(sealed) === hashLine;
  let okSeal = false;
  try {
    const hold = JSON.parse(sealed);
    okSeal = hold.ids?.length === 40;
    const pIds = new Set([...manifest.math.map((m) => m.id), ...manifest.sanity.map((s) => s.id)]);
    okSeal = okSeal && hold.ids.every((h) => !pIds.has(h.id));
  } catch { okSeal = false; }
  if (okCount && okHash && okSeal) {
    process.stdout.write(`[freeze:wsp4] check probe=25+5anc+0cal+9san holdout=40 overlap=0 hash=ok\n`);
    process.exit(0);
  }
  process.stderr.write(`[freeze:wsp4] CHECK drift: counts=${okCount} hash=${okHash} seal=${okSeal}\n`);
  process.exit(1);
}

let exists = false;
try { await access(sealedPath); exists = true; } catch { exists = false; }
if (exists && process.env.WSP4_ALLOW_REFREEZE !== "human") {
  process.stderr.write("[freeze:wsp4] sealed holdout exists; re-freeze needs WSP4_ALLOW_REFREEZE=human\n");
  process.exit(1);
}
try {
  const prev = await readFile(hashPath, "utf8");
  if (prev.split(" ")[0].trim() !== sha(holdoutText)) {
    process.stderr.write("[freeze:wsp4] REFUSED holdout content drift; not writing manifest or seal\n");
    process.exit(1);
  }
} catch { /* first freeze: no previous hash */ }
await mkdir(path.join(ROOT, "data"), { recursive: true });
await mkdir(path.join(ROOT, ".sealed"), { recursive: true });
await writeFile(manifestPath, probeText, "utf8");
await writeFile(sealedPath, holdoutText, "utf8");
await writeFile(hashPath, `${sha(holdoutText)}  wsp4-holdout.ids.json\n`, "utf8");
let ok = false;
try {
  const back = await readFile(sealedPath, "utf8");
  ok = sha(back) === sha(holdoutText);
} catch { ok = false; }
process.stdout.write(`[freeze:wsp4] probe=${PROBE_HARD.length}+${PROBE_ANCHOR.length}anc+0cal+${PROBE_SANITY.length}san holdout=${HOLDOUT.length} overlap=0 sealed-roundtrip=${ok ? "ok" : "FAIL"}\n`);
if (!ok) process.exit(1);
