// Grader pin verification. The pinned files are ModelDuck's own grading code
// (suite, task modules, reference solutions); a change to any of them is a
// different exam and must fail closed until a recorded re-baseline.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/** Verify every pinned grader file under `duckRoot`. Throws on the first drift. */
export async function verifyPin(pin, duckRoot) {
  if (pin?.schema !== 1) throw new Error("grader pin: unsupported schema");
  if (pin.lineEndings != null && pin.lineEndings !== "lf") {
    throw new Error(`grader pin: unsupported lineEndings ${pin.lineEndings}`);
  }
  const entries = Object.entries(pin.files ?? {});
  if (!entries.length) throw new Error("grader pin: no files listed");
  for (const [relative, expected] of entries) {
    let bytes;
    try {
      bytes = await readFile(path.join(duckRoot, relative));
    } catch {
      throw new Error(`grader pin: missing ${relative}`);
    }
    if (pin.lineEndings === "lf") {
      bytes = Buffer.from(bytes.toString("latin1").replace(/\r\n/g, "\n"), "latin1");
    }
    const actual = sha256(bytes);
    if (actual !== expected) {
      throw new Error(`grader pin: drift in ${relative} (${actual.slice(0, 12)} != ${expected.slice(0, 12)})`);
    }
  }
  return true;
}

/** Stable hash of the pin itself, carried in checkpoint reports. */
export function pinHash(pin) {
  return sha256(JSON.stringify(pin));
}
