"""Gauge-invariance rescale audit for analyst rankings (IDEA-1391 + IDEA-1364).

Raw abs-sort rankings in diff.py/ablate.py depend on parameterization scale: a
layer can top the ranking merely because its weights live at larger magnitude.
This module replays the ranking after multiplying one entry by c (and 1/c) and
reports rank displacement. A ranking that flips under a uniform rescale is
gauge-fragile and must not drive analyst conclusions alone; pair with probe.
"""
import argparse, json, sys


def rank(values):
    return sorted(values, key=lambda k: (-values[k], k))


def displacement(base_order, new_order):
    pos = {k: i for i, k in enumerate(new_order)}
    moves = {k: abs(i - pos[k]) for i, k in enumerate(base_order)}
    moved = sorted([k for k, d in moves.items() if d], key=lambda k: (-moves[k], k))
    return {"max_move": max(moves.values(), default=0), "moved": moved, "detail": moves}


def rescale_audit(deltas, target, c):
    if target not in deltas:
        print(f"Why: target {target!r} not in deltas. Fix: pick a key from the deltas object.")
        raise SystemExit(2)
    try:
        factor = float(c)
    except ValueError:
        print(f"Why: c must be a number (got {c!r}). Fix: pass --c 2.0.")
        raise SystemExit(2)
    if not factor > 0:
        print(f"Why: c must be positive (got {c!r}). Fix: pass --c 2.0.")
        raise SystemExit(2)
    base = rank(deltas)
    scaled = dict(deltas)
    scaled[target] = scaled[target] * factor
    new = rank(scaled)
    disp = displacement(base, new)
    return {"target": target, "c": factor, "base_ranking": base, "new_ranking": new, **disp}


def main(argv=None):
    ap = argparse.ArgumentParser(prog="gauge.py", add_help=False)
    ap.add_argument("deltas", nargs="?")
    ap.add_argument("--target", default=None)
    ap.add_argument("--c", default="2.0")
    ap.add_argument("--help", "-h", action="store_true")
    a = ap.parse_args(argv)
    if a.help or not a.deltas or not a.target:
        print("Usage: python analysts/gauge.py <deltas.json> --target <layer> [--c 2.0]")
        raise SystemExit(2)
    try:
        with open(a.deltas, encoding="utf-8") as _f:
            deltas = json.load(_f)
    except FileNotFoundError as e:
        print(f"Why: input file not found ({e.filename}). Fix: pass a JSON object file.")
        raise SystemExit(2)
    except json.JSONDecodeError as e:
        print(f"Why: invalid JSON ({e}). Fix: pass a JSON object file.")
        raise SystemExit(2)
    if not isinstance(deltas, dict):
        print("Why: deltas must be a JSON object. Fix: pass a JSON object file.")
        raise SystemExit(2)
    print(json.dumps(rescale_audit({k: float(v) for k, v in deltas.items()}, a.target, a.c), indent=2))


if __name__ == "__main__":
    main()
