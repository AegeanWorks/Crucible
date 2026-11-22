"""Reviewer-blindness framing-stability probe (IDEA-1348).

There is no LLM reviewer in the loop; this probe creates the surface the first
one must satisfy: the same items graded under two framings (e.g. different
author labels or rubric orders) must yield the same verdicts. Feed it two JSON
verdict files (id -> pass/fail); it reports agreement and flags the
framing-sensitive items. A future reviewer integration runs this probe as its
admission gate.
"""
import argparse, json, sys


def framing_stability(a, b):
    ids = sorted(set(a) | set(b))
    agree = sum(1 for i in ids if a.get(i) == b.get(i) and i in a and i in b)
    sensitive = sorted([i for i in ids if i in a and i in b and a.get(i) != b.get(i)])
    missing = sorted([i for i in ids if i not in a or i not in b])
    total = len(ids)
    return {"total": total, "agreement": round(agree / total, 3) if total else 1.0,
            "verdict": "stable" if not sensitive and not missing else "framing-sensitive",
            "sensitive": sensitive, "missing": missing}


def main(argv=None):
    ap = argparse.ArgumentParser(prog="reviewer_framing.py", add_help=False)
    ap.add_argument("first", nargs="?")
    ap.add_argument("second", nargs="?")
    ap.add_argument("--help", "-h", action="store_true")
    a = ap.parse_args(argv)
    if a.help or not a.first or not a.second:
        print("Usage: python analysts/reviewer_framing.py <verdicts-a.json> <verdicts-b.json>")
        raise SystemExit(2)
    try:
        with open(a.first, encoding="utf-8") as _f:
            va = json.load(_f)
        with open(a.second, encoding="utf-8") as _f:
            vb = json.load(_f)
    except FileNotFoundError as e:
        print(f"Why: input file not found ({e.filename}). Fix: pass two JSON verdict files.")
        raise SystemExit(2)
    except json.JSONDecodeError as e:
        print(f"Why: invalid JSON ({e}). Fix: pass two JSON verdict files.")
        raise SystemExit(2)
    if not isinstance(va, dict) or not isinstance(vb, dict):
        print("Why: verdict files must be JSON objects. Fix: pass id->bool maps.")
        raise SystemExit(2)
    print(json.dumps(framing_stability(va, vb), indent=2))


if __name__ == "__main__":
    main()
