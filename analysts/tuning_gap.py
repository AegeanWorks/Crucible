"""Joint LR-WD tuning-gap guard (IDEA-1417).

Reads one baseline run report plus candidate run reports (runs/<run>.json as
written by train/sft.py, which records optim.lr/wd) and checks whether the
tuning gap survives: a candidate must beat the baseline's last_loss by more
than --margin to count, otherwise the grid point is declared dead and the gap
is reported as erased. Fail-open measurement: exit 0 with a verdict object;
CI gates on the JSON, not the exit code.
"""
import argparse, json, sys


def tuning_gap(baseline, candidates, margin=0.0):
    rows = []
    for name, rep in candidates.items():
        gap = round(baseline["last_loss"] - rep.get("last_loss", baseline["last_loss"]), 4)
        rows.append({"run": name, "lr": (rep.get("optim") or {}).get("lr"),
                     "wd": (rep.get("optim") or {}).get("wd"),
                     "last_loss": rep.get("last_loss"), "gap_vs_baseline": gap,
                     "alive": gap > margin})
    alive = sum(1 for r in rows if r["alive"])
    return {"baseline_loss": baseline["last_loss"], "margin": margin,
            "verdict": "gap-survives" if alive else "gap-erased",
            "alive": alive, "cells": len(rows), "rows": rows}


def main(argv=None):
    ap = argparse.ArgumentParser(prog="tuning_gap.py", add_help=False)
    ap.add_argument("--baseline", default=None)
    ap.add_argument("--candidate", action="append", default=[])
    ap.add_argument("--margin", default="0.0")
    ap.add_argument("--help", "-h", action="store_true")
    a = ap.parse_args(argv)
    if a.help or not a.baseline or not a.candidate:
        print("Usage: python analysts/tuning_gap.py --baseline <run.json> --candidate <run.json> [--margin 0.01]")
        raise SystemExit(2)
    try:
        margin = float(a.margin)
    except ValueError:
        print(f"Why: margin must be a number (got {a.margin!r}). Fix: --margin 0.01")
        raise SystemExit(2)
    try:
        with open(a.baseline, encoding="utf-8") as _f:
            base = json.load(_f)
        cands = {}
        for path in a.candidate:
            with open(path, encoding="utf-8") as _f:
                rep = json.load(_f)
            cands[path] = rep
    except FileNotFoundError as e:
        print(f"Why: report file not found ({e.filename}). Fix: pass runs/<run>.json paths.")
        raise SystemExit(2)
    except json.JSONDecodeError as e:
        print(f"Why: invalid JSON ({e}). Fix: pass runs/<run>.json paths.")
        raise SystemExit(2)
    print(json.dumps(tuning_gap(base, cands, margin), indent=2))


if __name__ == "__main__":
    main()
