"""Frozen linear-probe deltas on code-comprehension embeddings (precomputed once)."""
import json, sys

def probe_delta(base_acc, cand_acc):
    return {"base": base_acc, "candidate": cand_acc, "delta": round(cand_acc - base_acc, 3)}

if __name__ == "__main__":
    b = float(sys.argv[1]) if len(sys.argv) > 1 else 0.0
    c = float(sys.argv[2]) if len(sys.argv) > 2 else 0.0
    print(json.dumps(probe_delta(b, c), indent=2))
