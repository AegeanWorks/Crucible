"""Per-layer deltas vs base. Movement alone is not learning: pair with probe+ablate."""
import json, sys, math

def layer_deltas(base, cand):
    out = []
    for k in sorted(set(base) | set(cand)):
        b = base.get(k, 0.0); c = cand.get(k, 0.0)
        out.append({"layer": k, "delta": round(c - b, 6), "abs": round(abs(c - b), 6)})
    out.sort(key=lambda r: r["abs"], reverse=True)
    return out

if __name__ == "__main__":
    base = json.load(open(sys.argv[1])) if len(sys.argv) > 1 else {}
    cand = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else {}
    print(json.dumps({"deltas": layer_deltas(base, cand)[:20], "n": len(set(base) | set(cand))}, indent=2))
