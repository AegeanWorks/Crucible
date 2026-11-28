// Re-grade saved WSP5C texts with the pinned grader. No model load, no decode.
// Usage: node scripts/regrade_wsp5c.mjs --tag act03 [--gens runs/gens/wsp5c-act03.json] [--score runs/wsp5c-act03.json]
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { verifyPin, pinHash } from "../eval/grader_pin.mjs";
import { WSP5C_A_ITEMS, WSP5C_B_ITEMS } from "../eval/wsp5c-items.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = process.env.CRUCIBLE_MODELDUCK
  ? path.resolve(process.env.CRUCIBLE_MODELDUCK)
  : path.resolve(ROOT, "..", "modelduck");
const duck = (file) => pathToFileURL(path.join(DUCK, file)).href;
const sha = (data) => createHash("sha256").update(data).digest("hex");

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node scripts/regrade_wsp5c.mjs --tag <tag> [--gens <file>] [--score <file>]\n");
  process.exit(0);
}
const value = (flag) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : null;
};
const tag = value("--tag");
if (!tag) {
  console.error("Why: --tag is required. Fix: node scripts/regrade_wsp5c.mjs --tag act03");
  process.exit(2);
}
const gensPath = path.resolve(ROOT, value("--gens") ?? `runs/gens/wsp5c-${tag}.json`);
const scorePath = path.resolve(ROOT, value("--score") ?? `runs/wsp5c-${tag}.json`);

const pin7 = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin7.json"), "utf8"));
await verifyPin(pin7, DUCK);
const testPin = JSON.parse(await readFile(path.join(ROOT, "data", "wsp5c.pin.json"), "utf8"));
const aText = await readFile(path.join(ROOT, "data", "wsp5c-a.manifest.json"), "utf8");
const bText = await readFile(path.join(ROOT, "data", "wsp5c-b.manifest.json"), "utf8");
const stripRef = (items) => items.map(({ ref, ...rest }) => rest);
if (sha(aText) !== testPin.aManifestSha256 || sha(bText) !== testPin.bManifestSha256
  || sha(JSON.stringify(stripRef(WSP5C_A_ITEMS))) !== testPin.aItemsHash
  || sha(JSON.stringify(stripRef(WSP5C_B_ITEMS))) !== testPin.bItemsHash) {
  console.error("Why: WSP5C manifest drifted from its pin.");
  process.exit(2);
}
const gens = JSON.parse(await readFile(gensPath, "utf8"));
const score = JSON.parse(await readFile(scorePath, "utf8"));
const suite = await import(duck("benchmarks/suite.mjs"));
const byId = new Map([
  ...WSP5C_A_ITEMS.map((item) => [`a:${item.id}`, item]),
  ...WSP5C_B_ITEMS.map((item) => [`b:${item.id}`, item]),
]);
const saved = [
  ...(gens.a ?? []).map((row) => ({ ...row, test: "a" })),
  ...(gens.b ?? []).map((row) => ({ ...row, test: "b" })),
];
const expected = [...WSP5C_A_ITEMS.map((i) => `a:${i.id}`), ...WSP5C_B_ITEMS.map((i) => `b:${i.id}`)].sort();
const actual = saved.map((row) => `${row.test}:${row.id}`).sort();
if (JSON.stringify(actual) !== JSON.stringify(expected)) {
  console.error("Why: saved texts do not cover exactly the 60 scored items once each; a subset cannot verify agreement.");
  process.exit(2);
}
const mismatches = [];
let aPassed = 0, bPassed = 0, aChecks = 0, bChecks = 0, aTotal = 0, bTotal = 0;
for (const row of saved) {
  const item = byId.get(`${row.test}:${row.id}`);
  if (!item) {
    console.error(`Why: unknown saved id ${row.id}.`);
    process.exit(2);
  }
  const ev = await suite.evaluateResponse(item, row.text);
  const ok = ev.passed === ev.total;
  if (row.test === "a") { aTotal += ev.total; aChecks += ev.passed; if (ok) aPassed += 1; }
  else { bTotal += ev.total; bChecks += ev.passed; if (ok) bPassed += 1; }
  const recorded = score[row.test]?.outcomes?.[row.id];
  const recordedChecks = score[row.test]?.outcomeChecks?.[row.id];
  const regradedChecks = `${ev.passed}/${ev.total}`;
  if (Boolean(recorded) !== ok || recordedChecks !== regradedChecks) {
    mismatches.push({ test: row.test, id: row.id, recorded, regraded: ok, recordedChecks, regradedChecks });
  }
}
const out = {
  schema: 1, tag,
  a: { passed: aPassed, items: WSP5C_A_ITEMS.length, checks: `${aChecks}/${aTotal}` },
  b: { passed: bPassed, items: WSP5C_B_ITEMS.length, checks: `${bChecks}/${bTotal}` },
  combined: { passed: aPassed + bPassed, items: WSP5C_A_ITEMS.length + WSP5C_B_ITEMS.length },
  agreement: saved.length - mismatches.length,
  agreementRate: Number((((saved.length - mismatches.length) / saved.length) * 100).toFixed(1)),
  mismatches,
  graderPin: pin7.pinName, pinHash: pinHash(pin7), testPin: testPin.version,
};
await writeFile(path.join(ROOT, "runs", `regrade-wsp5c-${tag}.json`), `${JSON.stringify(out, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify(out)}\n`);
if (mismatches.length) process.exit(1);
