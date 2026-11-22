"""WSP frontier scorer: exact-match capability battery (probe-only, never holdout).
Usage: python eval/wsp_frontier_score.py --gens runs/wsp/frontier-<tag>.json
Rules: numeric expected -> last number in text must equal it; string expected ->
case-insensitive containment. Looped texts never count (loop_flags from wsp_score).
Exit 2 on unknown IDs or missing gens (fail-closed, same discipline as wsp_score).
"""
import argparse, io, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wsp_score import loop_flags  # noqa: E402


def last_number(text):
    nums = re.findall(r"-?\d+(?:\.\d+)?", text.replace(",", ""))
    return nums[-1] if nums else None


def exact_ok(expected, text, looped):
    if looped:
        return None if expected is None else False
    if expected is None:
        return None
    if re.fullmatch(r"[0-9.]+", expected or ""):
        got = last_number(text)
        try:
            return got is not None and float(got) == float(expected)
        except ValueError:
            return False
    return expected.lower() in text.lower()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gens", required=True)
    a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with io.open(os.path.join(root, "eval", "wsp_frontier.json"), encoding="utf-8") as _f:
        frontier = json.load(_f)
    items = {i["id"]: i for i in frontier["items"]}
    try:
        with io.open(a.gens, encoding="utf-8") as _f:
            gens = json.load(_f)
    except (FileNotFoundError, json.JSONDecodeError, UnicodeDecodeError):
        print(f"Why: cannot read gens file {a.gens}. Fix: generate it first (see wsp_frontier.py pattern).")
        raise SystemExit(2)
    rows, exacts = [], 0
    for g in gens.get("gens", []):
        if g.get("id") not in items:
            print(f"Why: unknown frontier ID {g.get('id')!r}. Fix: use IDs from eval/wsp_frontier.json.")
            raise SystemExit(2)
        f = loop_flags(g.get("text", ""), bool(g.get("hit_max", False)))
        em = exact_ok(items[g["id"]].get("answer"), g.get("text", ""), f["loop"])
        exacts += 1 if em else 0
        rows.append({"id": g["id"], "loop": f["loop"], "exact": em})
    n = len(rows)
    print(json.dumps({"gens": a.gens, "n": n,
                      "exact": exacts, "exact_rate": round(exacts / max(1, n) * 100, 1),
                      "loops": sum(1 for r in rows if r["loop"]),
                      "items": rows}, indent=2))


if __name__ == "__main__":
    main()
