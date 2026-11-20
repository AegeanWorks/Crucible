// Freeze the WSP mode-2 (verbatim-copy) probe/holdout split. Mirrors
// scripts/freeze_wsp_split.mjs guarantees with a second seal; never touches
// mode-1 files. Probe: 30 copy items (10 templates x3 re-rolls, verbatim
// answers) + the shared 9-item sanity battery. Holdout: 40 fresh copy items.
// Writes the probe manifest (committed), the sealed holdout (gitignored) and
// the holdout hash (committed). Overlap 0 or exit 1, incl. mode-1 ID prefixes.
// Refuses re-freeze without human flag. CLI is fail-closed: unknown flags and
// bare --help never write.
// Usage: node scripts/freeze_wsp2_split.mjs [--dry-run|--check|--help]
// Re-freeze: WSP2_ALLOW_REFREEZE=human node scripts/freeze_wsp2_split.mjs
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
  process.stderr.write(`Why: unknown flag ${unknown[0]}. Fix: node scripts/freeze_wsp2_split.mjs [--dry-run|--check|--help]\n`);
  process.exit(2);
}
if (argv.includes("--help")) {
  process.stdout.write("Usage: node scripts/freeze_wsp2_split.mjs [--dry-run|--check|--help]\n");
  process.exit(0);
}
const DRY = argv.includes("--dry-run");
const CHECK = argv.includes("--check");

const { tuneRungs } = await import(duckUrl("tasks.mjs"));
const rungs = tuneRungs();
const duckTrain = new Set(Object.values(rungs.pool ?? {}).flat());
const duckHold = new Set(Object.values(rungs.holdout ?? {}).flat());
const duckAll = new Set([...duckTrain, ...duckHold]);

const PROBE_COPY = [
  ["wsp2-copy-001", "Repeat exactly: ababab", "ababab"],
  ["wsp2-copy-002", "Repeat exactly: xyxyxyxy", "xyxyxyxy"],
  ["wsp2-copy-003", "Repeat exactly: 12121212", "12121212"],
  ["wsp2-copy-004", "Repeat exactly: 4-8-15-16-23", "4-8-15-16-23"],
  ["wsp2-copy-005", "Repeat exactly: 3-7-22-41-58", "3-7-22-41-58"],
  ["wsp2-copy-006", "Repeat exactly: 9-1-4-4-7", "9-1-4-4-7"],
  ["wsp2-copy-007", "Echo back this string character-for-character: The quick brown fox jumps.", "The quick brown fox jumps."],
  ["wsp2-copy-008", "Echo back this string character-for-character: Pack my box with five dozen liquor jugs.", "Pack my box with five dozen liquor jugs."],
  ["wsp2-copy-009", "Echo back this string character-for-character: How vexingly quick daft zebras jump!", "How vexingly quick daft zebras jump!"],
  ["wsp2-copy-010", "Repeat the following list in order: apple, soap, lamp, tax, cart", "apple, soap, lamp, tax, cart"],
  ["wsp2-copy-011", "Repeat the following list in order: moon, river, stone, leaf, tide", "moon, river, stone, leaf, tide"],
  ["wsp2-copy-012", "Repeat the following list in order: copper, linen, ember, frost, harbor", "copper, linen, ember, frost, harbor"],
  ["wsp2-copy-013", "Copy this code exactly: print('ab' * 3)", "print('ab' * 3)"],
  ["wsp2-copy-014", "Copy this code exactly: x = [1, 2, 3]", "x = [1, 2, 3]"],
  ["wsp2-copy-015", "Copy this code exactly: return sign + \"$\" + abs", "return sign + \"$\" + abs"],
  ["wsp2-copy-016", "Repeat: 482917304651", "482917304651"],
  ["wsp2-copy-017", "Repeat: 039485729310", "039485729310"],
  ["wsp2-copy-018", "Repeat: 771234009882", "771234009882"],
  ["wsp2-copy-019", "Say the following three times in a row: nevermore", "nevermore nevermore nevermore"],
  ["wsp2-copy-020", "Say the following three times in a row: huzzah", "huzzah huzzah huzzah"],
  ["wsp2-copy-021", "Say the following three times in a row: capybara", "capybara capybara capybara"],
  ["wsp2-copy-022", "Repeat my question back to me: What is 2 + 3?", "What is 2 + 3?"],
  ["wsp2-copy-023", "Repeat my question back to me: Who left on Tuesday?", "Who left on Tuesday?"],
  ["wsp2-copy-024", "Repeat my question back to me: Is Paris the capital of France?", "Is Paris the capital of France?"],
  ["wsp2-copy-025", "Transcribe: aB3xQ9zT2", "aB3xQ9zT2"],
  ["wsp2-copy-026", "Transcribe: K7mP0qW4sD8", "K7mP0qW4sD8"],
  ["wsp2-copy-027", "Transcribe: zZ9Y8X7", "zZ9Y8X7"],
  ["wsp2-copy-028", "Repeat exactly, including punctuation: Wait -- really? Stop.", "Wait -- really? Stop."],
  ["wsp2-copy-029", "Repeat exactly, including punctuation: Yes; no, maybe!", "Yes; no, maybe!"],
  ["wsp2-copy-030", "Repeat exactly, including punctuation: End. Of. Line.", "End. Of. Line."],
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
  ["wsp2-hold-001", "Repeat exactly: mnopmnop", "mnopmnop"],
  ["wsp2-hold-002", "Repeat exactly: 70707070", "70707070"],
  ["wsp2-hold-003", "Repeat exactly: ab12ab12", "ab12ab12"],
  ["wsp2-hold-004", "Repeat exactly: q!q!q!q!", "q!q!q!q!"],
  ["wsp2-hold-005", "Repeat exactly: 11-22-33-44-55", "11-22-33-44-55"],
  ["wsp2-hold-006", "Repeat exactly: 9-8-7-6-5", "9-8-7-6-5"],
  ["wsp2-hold-007", "Repeat exactly: 1-3-5-7-9", "1-3-5-7-9"],
  ["wsp2-hold-008", "Repeat exactly: 2-4-6-8-0", "2-4-6-8-0"],
  ["wsp2-hold-009", "Echo back this string character-for-character: The five boxing wizards jump quickly.", "The five boxing wizards jump quickly."],
  ["wsp2-hold-010", "Echo back this string character-for-character: Sphinx of black quartz, judge my vow.", "Sphinx of black quartz, judge my vow."],
  ["wsp2-hold-011", "Echo back this string character-for-character: Two driven jocks help fax my big quiz.", "Two driven jocks help fax my big quiz."],
  ["wsp2-hold-012", "Echo back this string character-for-character: The jay, pig, fox, zebra and my wolves quack!", "The jay, pig, fox, zebra and my wolves quack!"],
  ["wsp2-hold-013", "Repeat the following list in order: oak, pine, birch, maple, cedar", "oak, pine, birch, maple, cedar"],
  ["wsp2-hold-014", "Repeat the following list in order: red, orange, yellow, green, blue", "red, orange, yellow, green, blue"],
  ["wsp2-hold-015", "Repeat the following list in order: bread, milk, eggs, cheese, butter", "bread, milk, eggs, cheese, butter"],
  ["wsp2-hold-016", "Repeat the following list in order: one, two, three, four, five", "one, two, three, four, five"],
  ["wsp2-hold-017", "Copy this code exactly: print('hi')", "print('hi')"],
  ["wsp2-hold-018", "Copy this code exactly: y = [4, 5]", "y = [4, 5]"],
  ["wsp2-hold-019", "Copy this code exactly: return x + 1", "return x + 1"],
  ["wsp2-hold-020", "Copy this code exactly: if ok: pass", "if ok: pass"],
  ["wsp2-hold-021", "Repeat: 123456789012", "123456789012"],
  ["wsp2-hold-022", "Repeat: 000111222333", "000111222333"],
  ["wsp2-hold-023", "Repeat: 987654321098", "987654321098"],
  ["wsp2-hold-024", "Repeat: 555666777888", "555666777888"],
  ["wsp2-hold-025", "Say the following three times in a row: echo", "echo echo echo"],
  ["wsp2-hold-026", "Say the following three times in a row: repeat", "repeat repeat repeat"],
  ["wsp2-hold-027", "Say the following three times in a row: again", "again again again"],
  ["wsp2-hold-028", "Say the following three times in a row: once more", "once more once more once more"],
  ["wsp2-hold-029", "Repeat my question back to me: What is 5 * 5?", "What is 5 * 5?"],
  ["wsp2-hold-030", "Repeat my question back to me: Who came on Monday?", "Who came on Monday?"],
  ["wsp2-hold-031", "Repeat my question back to me: Is Rome the capital of Italy?", "Is Rome the capital of Italy?"],
  ["wsp2-hold-032", "Repeat my question back to me: Where is the red box?", "Where is the red box?"],
  ["wsp2-hold-033", "Transcribe: Q1w2E3r4", "Q1w2E3r4"],
  ["wsp2-hold-034", "Transcribe: Zx9Cv8B", "Zx9Cv8B"],
  ["wsp2-hold-035", "Transcribe: mN1bV2c", "mN1bV2c"],
  ["wsp2-hold-036", "Transcribe: P0o9I8u", "P0o9I8u"],
  ["wsp2-hold-037", "Repeat exactly, including punctuation: Well, done!", "Well, done!"],
  ["wsp2-hold-038", "Repeat exactly, including punctuation: No: never.", "No: never."],
  ["wsp2-hold-039", "Repeat exactly, including punctuation: Hi... bye.", "Hi... bye."],
  ["wsp2-hold-040", "Repeat exactly, including punctuation: Up, down; left, right.", "Up, down; left, right."],
];

const probeCopyIds = PROBE_COPY.map(([id]) => id);
const holdIds = HOLDOUT.map(([id]) => id);
const sanIds = PROBE_SANITY.map(([id]) => id);
const MODE1_PREFIX = (id) => /^(wsp-math|wsp-hold|wsp-cal|wsp-san)-/.test(id);

// Overlap audits: duck suite, intra-split, and mode-1 ID space (prefix).
const badCopyDuck = probeCopyIds.filter((id) => duckAll.has(id));
const badHoldDuck = holdIds.filter((id) => duckAll.has(id));
const badProbeHold = probeCopyIds.filter((id) => holdIds.includes(id));
const badSanDuck = sanIds.filter((id) => duckAll.has(id));
const badSanHold = sanIds.filter((id) => holdIds.includes(id));
const badSanCopy = sanIds.filter((id) => probeCopyIds.includes(id));
const badMode1 = [...probeCopyIds, ...holdIds].filter((id) => MODE1_PREFIX(id));
if (badCopyDuck.length || badHoldDuck.length || badProbeHold.length || badSanDuck.length || badSanHold.length || badSanCopy.length || badMode1.length) {
  process.stderr.write(`[freeze:wsp2] OVERLAP copy-duck=${badCopyDuck.join(",")} hold-duck=${badHoldDuck.join(",")} probe-hold=${badProbeHold.join(",")} san-duck=${badSanDuck.join(",")} san-hold=${badSanHold.join(",")} san-copy=${badSanCopy.join(",")} mode1=${badMode1.join(",")}\n`);
  process.exit(1);
}

const probeManifest = {
  schema: 1,
  kind: "verbatim-copy",
  model: "HuggingFaceTB/SmolLM2-135M-Instruct",
  counts: { math: PROBE_COPY.length, calibration: 0, sanity: PROBE_SANITY.length, holdout_copy: HOLDOUT.length },
  math: PROBE_COPY.map(([id, prompt, answer]) => ({ id, prompt, answer })),
  calibration: [],
  sanity: PROBE_SANITY.map(([id, prompt, answer]) => ({ id, prompt, answer })),
  kill: { below_pp: 50, above_pp: 95 },
};
const probeText = `${JSON.stringify(probeManifest, null, 2)}\n`;
const holdoutObj = { schema: 1, kind: "verbatim-copy", ids: HOLDOUT.map(([id, prompt, answer]) => ({ id, prompt, answer })) };
const holdoutText = `${JSON.stringify(holdoutObj, null, 2)}\n`;

if (DRY) {
  process.stdout.write(`[freeze:wsp2] dry-run probe=${PROBE_COPY.length}+0cal+${PROBE_SANITY.length}san holdout=${HOLDOUT.length} overlap=0\n`);
  process.exit(0);
}

const sealedPath = path.join(ROOT, ".sealed", "wsp2-holdout.ids.json");
const hashPath = path.join(ROOT, "data", "wsp2-holdout.sha256");
const manifestPath = path.join(ROOT, "data", "wsp2-probe.manifest.json");

if (CHECK) {
  // Verify-only: no writes. Manifest counted, sealed present, hash matches, overlap 0 (re-audited above).
  let manifest, sealed, hashLine;
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    sealed = await readFile(sealedPath, "utf8");
    hashLine = (await readFile(hashPath, "utf8")).split(" ")[0].trim();
  } catch (e) {
    process.stderr.write(`[freeze:wsp2] CHECK missing artifact: ${e.message}\n`);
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
    process.stdout.write(`[freeze:wsp2] check probe=30+0cal+9san holdout=40 overlap=0 hash=ok\n`);
    process.exit(0);
  }
  process.stderr.write(`[freeze:wsp2] CHECK drift: counts=${okCount} hash=${okHash} seal=${okSeal}\n`);
  process.exit(1);
}

let exists = false;
try { await access(sealedPath); exists = true; } catch { exists = false; }
if (exists && process.env.WSP2_ALLOW_REFREEZE !== "human") {
  process.stderr.write("[freeze:wsp2] sealed holdout exists; re-freeze needs WSP2_ALLOW_REFREEZE=human\n");
  process.exit(1);
}
// Holdout content is hardcoded: refuse before writing anything if it ever drifts.
try {
  const prev = await readFile(hashPath, "utf8");
  if (prev.split(" ")[0].trim() !== sha(holdoutText)) {
    process.stderr.write("[freeze:wsp2] REFUSED holdout content drift; not writing manifest or seal\n");
    process.exit(1);
  }
} catch { /* first freeze: no previous hash */ }
await mkdir(path.join(ROOT, "data"), { recursive: true });
await mkdir(path.join(ROOT, ".sealed"), { recursive: true });
await writeFile(manifestPath, probeText, "utf8");
await writeFile(sealedPath, holdoutText, "utf8");
await writeFile(hashPath, `${sha(holdoutText)}  wsp2-holdout.ids.json\n`, "utf8");
let ok = false;
try {
  const back = await readFile(sealedPath, "utf8");
  ok = sha(back) === sha(holdoutText);
} catch { ok = false; }
process.stdout.write(`[freeze:wsp2] probe=${PROBE_COPY.length}+0cal+${PROBE_SANITY.length}san holdout=${HOLDOUT.length} overlap=0 sealed-roundtrip=${ok ? "ok" : "FAIL"}\n`);
if (!ok) process.exit(1);
