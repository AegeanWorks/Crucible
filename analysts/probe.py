"""Frozen linear-probe deltas on code-comprehension embeddings (precomputed once)."""
import json, sys

def probe_delta(base_acc, cand_acc):
    return {"base": base_acc, "candidate": cand_acc, "delta": round(cand_acc - base_acc, 3)}

if __name__ == "__main__":
    try:
        b = float(sys.argv[1]) if len(sys.argv) > 1 else 0.0
        c = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
    except ValueError:
        print("Why: probe accuracies must be numbers. Fix: python analysts/probe.py 0.8 0.85")
        raise SystemExit(2)
    import math
    if not (math.isfinite(b) and math.isfinite(c) and 0.0 <= b <= 1.0 and 0.0 <= c <= 1.0):
        print("Why: probe accuracies must be in [0, 1]. Fix: python analysts/probe.py 0.8 0.85")
        raise SystemExit(2)
    print(json.dumps(probe_delta(b, c), indent=2))
