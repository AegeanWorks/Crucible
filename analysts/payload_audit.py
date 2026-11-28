"""Payload audit: external calls carry derivatives only (diffs, train transcripts,
probe deltas, metrics). Weights, gradients, and training rows are disqualifying."""
import json, re, sys
from pathlib import Path

ALLOW = {"metrics", "proposal", "diffs", "transcripts-train-only", "probe-deltas", "denied"}
FORBID = ("weights", "gradient", "training-row", "holdout")
FORBID_RE = re.compile(r"(?<!light)(?:weights|gradients?|training-rows?|holdout)")

def main(since=0):
    log = Path(__file__).resolve().parent.parent / "payload_log.jsonl"
    if not log.exists():
        print("payload_log: none yet (ok before first external call)");
        return 0
    bad = 0
    for i, line in enumerate(log.read_text().splitlines()):
        if i < since: continue
        try: e = json.loads(line)
        except Exception: print(f"unparsable line {i}"); bad += 1; continue
        blob = json.dumps(e).lower()
        if e.get("kind") not in ALLOW:
            print(f"line {i}: kind not allowlisted: {e.get('kind')}"); bad += 1
        if FORBID_RE.search(blob):
            print(f"line {i}: forbidden payload marker"); bad += 1
    print(f"audited payload_log lines, violations={bad}")
    return 1 if bad else 0

if __name__ == "__main__":
    try:
        if any(a.startswith("--since=") for a in sys.argv):
            raw = next(a.split("=", 1)[1] for a in sys.argv if a.startswith("--since="))
        elif "--since" in sys.argv:
            raw = sys.argv[sys.argv.index("--since") + 1]
        else:
            raw = "0"
        since = int(raw)
        if since < 0:
            raise ValueError("negative")
    except (IndexError, ValueError):
        print("Why: --since needs a non-negative integer value. Fix: python analysts/payload_audit.py --since 0")
        raise SystemExit(2)
    raise SystemExit(main(since))
