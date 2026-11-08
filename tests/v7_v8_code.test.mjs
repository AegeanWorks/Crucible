import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { V7_CODE_ITEMS } from "../eval/v7-code-items.mjs";
import { V8_CODE_ITEMS } from "../eval/v8-code-items.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const readJson = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));

for (const [version, items, manifestPath, pinPath] of [
  ["v7", V7_CODE_ITEMS, "data/v7-code.manifest.json", "data/grader.pin7.json"],
  ["v8", V8_CODE_ITEMS, "data/v8-code.manifest.json", "data/grader.pin8.json"],
]) {
  test(`${version} frozen items match the manifest and pin`, async () => {
    const manifest = await readJson(manifestPath);
    const pin = await readJson(pinPath);
    const ids = items.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(manifest.count, items.length);
    assert.deepEqual(manifest.items.map((item) => item.id), ids);
    const normalized = items.map(({ ref, ...rest }) => rest);
    assert.equal(sha256(JSON.stringify(normalized)), pin.itemsHash);
    assert.equal(manifest.itemsHash, pin.itemsHash);
    assert.equal(pin[`${version}CodeManifestSha256`], sha256(await readFile(path.join(ROOT, manifestPath))));
  });
}

test("v8 is retired and its scorer refuses to run", async () => {
  const retired = await readJson("data/v8-retired.json");
  assert.equal(retired.version, "crucible-code-v8");
  assert.equal(retired.items, V8_CODE_ITEMS.length);
  assert.match(retired.reason, /interrupted/);
  assert.equal(retired.manifestSha256,
    sha256(await readFile(path.join(ROOT, "data", "v8-code.manifest.json"))));
  const source = await readFile(path.join(ROOT, "eval", "score_v8.mjs"), "utf8");
  assert.match(source, /data", "v8-retired\.json"/);
});
