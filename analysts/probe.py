"""Frozen linear-probe deltas on code-comprehension embeddings (precomputed once)."""
import json, math, sys

MEMORIZED_DROP = 0.15  # evidence-absence bar: name-swapped accuracy falling this far
# below baseline means the attribute was memorized, not learned (IDEA-1413).

def probe_delta(base_acc, cand_acc):
    return {"base": base_acc, "candidate": cand_acc, "delta": round(cand_acc - base_acc, 3)}


def swap_audit(base_acc, swapped_acc, threshold=MEMORIZED_DROP):
    gap = round(base_acc - swapped_acc, 3)
    return {"base": base_acc, "swapped": swapped_acc, "gap": gap,
            "verdict": "memorized" if gap >= threshold else "learned", "threshold": threshold}


def _num(x, name):
    try:
        v = float(x)
    except (TypeError, ValueError):
        print(f"Why: {name} must be a number. Fix: python analysts/probe.py 0.8 0.85")
        raise SystemExit(2)
    if not (math.isfinite(v) and 0.0 <= v <= 1.0):
        print(f"Why: {name} must be in [0, 1]. Fix: python analysts/probe.py 0.8 0.85")
        raise SystemExit(2)
    return v

if __name__ == "__main__":
    if "--help" in sys.argv or "-h" in sys.argv:
        print("Usage: python analysts/probe.py <base> <candidate> [--swap <swapped>]")
        raise SystemExit(2)
    args = [a for a in sys.argv[1:] if a != "--swap"]
    swap_mode = "--swap" in sys.argv
    if swap_mode and len(args) != 2:
        print("Why: --swap needs base and swapped accuracies. Fix: python analysts/probe.py 0.8 0.62 --swap")
        raise SystemExit(2)
    if not swap_mode and len(args) != 2:
        print("Why: probe accuracies must be numbers. Fix: python analysts/probe.py 0.8 0.85")
        raise SystemExit(2)
    b = _num(args[0], "base accuracy")
    c = _num(args[1], "swapped accuracy" if swap_mode else "candidate accuracy")
    print(json.dumps(swap_audit(b, c) if swap_mode else probe_delta(b, c), indent=2))
