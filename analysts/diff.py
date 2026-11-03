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
    if "--help" in sys.argv or "-h" in sys.argv:
        print("Usage: python analysts/diff.py <base.json> <candidate.json>")
        raise SystemExit(2)
    try:
        if len(sys.argv) > 1:
            with open(sys.argv[1], encoding="utf-8") as _f:
                base = json.load(_f)
        else:
            base = {}
        if len(sys.argv) > 2:
            with open(sys.argv[2], encoding="utf-8") as _f:
                cand = json.load(_f)
        else:
            cand = {}
    except FileNotFoundError as e:
        print(f"Why: input file not found ({e.filename}). Fix: pass two JSON object files.")
        raise SystemExit(2)
    except json.JSONDecodeError as e:
        print(f"Why: invalid JSON ({e}). Fix: pass two JSON object files.")
        raise SystemExit(2)
    if not isinstance(base, dict) or not isinstance(cand, dict):
        print("Why: inputs must be JSON objects. Fix: pass two JSON object files.")
        raise SystemExit(2)
    print(json.dumps({"deltas": layer_deltas(base, cand)[:20], "n": len(set(base) | set(cand))}, indent=2))
