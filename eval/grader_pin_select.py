"""Select the grader pin a report should record.

Pins live in data/grader.pinN.json (numbered, current exams) plus the legacy
data/grader.pin.json (v1, whose grader files and holdout predate the current
suite). The newest numbered pin is the current exam; the sealed-holdout flow
additionally needs a pin that actually records its own split hash, which the
numbered code-wall pins deliberately leave null.

A report must never silently attribute a run to the wrong exam or to a burned
holdout, so selection is deterministic (highest pin number first) and fails
closed with a Why/Fix instead of returning a stale pin.

Usage (also the testable CLI):
  python eval/grader_pin_select.py --root <project> [--pin <file>] [--require-holdout]
"""
import argparse
import glob
import hashlib
import json
import os
import re
import sys

NUMBERED = re.compile(r"^grader\.pin(\d+)\.json$")
LEGACY = "grader.pin.json"


def candidates(root):
    """Every pin file, newest numbered pin first, then the legacy v1 pin."""
    data = os.path.join(root, "data")
    numbered = []
    for name in os.listdir(data):
        match = NUMBERED.match(name)
        if match:
            numbered.append((int(match.group(1)), os.path.join(data, name)))
    numbered.sort(key=lambda pair: -pair[0])
    paths = [path for _, path in numbered]
    legacy = os.path.join(data, LEGACY)
    if os.path.isfile(legacy):
        paths.append(legacy)
    return paths


def read(path):
    with open(path, encoding="utf-8") as handle:
        return json.load(handle)


def file_sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def resolve(root, explicit=None, require_holdout=False):
    """Return the pin path to record, or exit with Why/Fix when none qualifies."""
    if explicit:
        path = explicit if os.path.isabs(explicit) else os.path.join(root, explicit)
        if not os.path.isfile(path):
            sys.stderr.write(f"Why: grader pin not found: {explicit}\n")
            sys.stderr.write("Fix: pass --pin data/grader.pinN.json that exists, or omit it to take the newest pin.\n")
            raise SystemExit(2)
        if require_holdout and not read(path).get("holdoutSha256"):
            sys.stderr.write(f"Why: {explicit} records no holdoutSha256, so a holdout summary from it would be unattributed.\n")
            sys.stderr.write("Fix: pass the pin whose split you scored (it must carry holdoutSha256).\n")
            raise SystemExit(2)
        return path
    paths = candidates(root)
    if not paths:
        sys.stderr.write("Why: no grader pin exists under data/.\n")
        sys.stderr.write("Fix: restore data/grader.pinN.json (or the legacy data/grader.pin.json) before producing a report.\n")
        raise SystemExit(2)
    for path in paths:
        if not require_holdout:
            return path
        if path.endswith(LEGACY):
            continue
        if read(path).get("holdoutSha256"):
            return path
    sys.stderr.write("Why: no pin records a holdoutSha256, so the scored split cannot be attributed.\n")
    sys.stderr.write("Fix: pass --pin with the pin that carries holdoutSha256, or re-freeze the split pin.\n")
    raise SystemExit(2)


def describe(root, path):
    pin = read(path)
    return {
        "file": os.path.relpath(path, root).replace(os.sep, "/"),
        "name": pin.get("pinName"),
        "sha256": file_sha256(path),
        "holdoutSha256": pin.get("holdoutSha256"),
        "splitVersion": pin.get("splitVersion"),
    }


def main(argv=None):
    parser = argparse.ArgumentParser(description="Resolve the grader pin a report should record.")
    parser.add_argument("--root", required=True)
    parser.add_argument("--pin", default=None)
    parser.add_argument("--require-holdout", action="store_true")
    args = parser.parse_args(argv)
    selected = resolve(args.root, args.pin, args.require_holdout)
    print(json.dumps(describe(args.root, selected), sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
