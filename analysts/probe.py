"""Frozen linear-probe deltas on code-comprehension embeddings (precomputed once)."""
import json, math, sys

MEMORIZED_DROP = 0.15  # evidence-absence bar: name-swapped accuracy falling this far
# below baseline means the attribute was memorized, not learned (IDEA-1413).
CLOZE_MARGIN = 0.10  # cloze must beat the random-adapter baseline by this far to
# count as usable skill rather than retrieval-dependent memory (IDEA-1489).
CONDITION_TOLERANCE = 0.10  # skill-conditioning variance above this means the
# probe measures encoding, not use (IDEA-1465).

def probe_delta(base_acc, cand_acc):
    return {"base": base_acc, "candidate": cand_acc, "delta": round(cand_acc - base_acc, 3)}


def swap_audit(base_acc, swapped_acc, threshold=MEMORIZED_DROP):
    gap = round(base_acc - swapped_acc, 3)
    return {"base": base_acc, "swapped": swapped_acc, "gap": gap,
            "verdict": "memorized" if gap >= threshold else "learned", "threshold": threshold}


def cloze_audit(open_acc, cloze_acc, random_acc, margin=CLOZE_MARGIN):
    open_cloze = round(open_acc - cloze_acc, 3)
    cloze_edge = round(cloze_acc - random_acc, 3)
    verdict = "usable" if cloze_edge >= margin else "retrieval-dependent"
    return {"open": open_acc, "cloze": cloze_acc, "random_baseline": random_acc,
            "open_cloze_gap": open_cloze, "cloze_edge": cloze_edge,
            "verdict": verdict, "margin": margin}


def condition_audit(uncond_acc, cond_acc, tolerance=CONDITION_TOLERANCE):
    variance = round(abs(cond_acc - uncond_acc), 3)
    return {"unconditioned": uncond_acc, "conditioned": cond_acc, "variance": variance,
            "verdict": "use-sensitive" if variance > tolerance else "encoding-stable",
            "tolerance": tolerance}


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
        print("Usage: python analysts/probe.py <base> <candidate> [--swap <swapped> | --cloze <open> <random> | --condition <tolerance>]")
        raise SystemExit(2)
    rest = sys.argv[1:]
    mode = "delta"
    for flag in ("--swap", "--cloze", "--condition"):
        if flag in rest:
            mode = flag[2:]
            break
    args = [a for a in rest if not a.startswith("--")]
    if mode == "swap":
        if len(args) != 2:
            print("Why: --swap needs base and swapped accuracies. Fix: python analysts/probe.py 0.8 0.62 --swap")
            raise SystemExit(2)
        b, c = _num(args[0], "base accuracy"), _num(args[1], "swapped accuracy")
        print(json.dumps(swap_audit(b, c), indent=2))
    elif mode == "cloze":
        if len(args) != 3:
            print("Why: --cloze needs open, cloze and random-baseline accuracies. Fix: python analysts/probe.py 0.9 0.5 0.3 --cloze")
            raise SystemExit(2)
        o, c, r = (_num(args[i], n) for i, n in enumerate(("open accuracy", "cloze accuracy", "random baseline")))
        print(json.dumps(cloze_audit(o, c, r), indent=2))
    elif mode == "condition":
        if len(args) not in (2, 3):
            print("Why: --condition needs unconditioned and conditioned accuracies. Fix: python analysts/probe.py 0.8 0.62 --condition")
            raise SystemExit(2)
        u, c = _num(args[0], "unconditioned accuracy"), _num(args[1], "conditioned accuracy")
        tol = _num(args[2], "tolerance") if len(args) == 3 else CONDITION_TOLERANCE
        if not (math.isfinite(tol) and 0.0 <= tol <= 1.0):
            print("Why: tolerance must be in [0, 1]. Fix: omit it (default 0.1).")
            raise SystemExit(2)
        print(json.dumps(condition_audit(u, c, tol), indent=2))
    else:
        if len(args) != 2:
            print("Why: probe accuracies must be numbers. Fix: python analysts/probe.py 0.8 0.85")
            raise SystemExit(2)
        b, c = _num(args[0], "base accuracy"), _num(args[1], "candidate accuracy")
        print(json.dumps(probe_delta(b, c), indent=2))
