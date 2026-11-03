"""Zero-out-and-rescore on the train split only. Attributes gain to layer groups."""
import json, sys

def attribute(deltas, scores):
    # deltas: {group: abs_delta}, scores: {group: train_item_rate_drop_when_zeroed}
    ranked = sorted(scores, key=lambda g: scores[g], reverse=True)
    return {"ranking": ranked, "detail": {g: {"drop": scores[g], "delta": deltas.get(g, 0)} for g in ranked}}

if __name__ == "__main__":
    if "--help" in sys.argv or "-h" in sys.argv:
        print("Usage: python analysts/ablate.py <deltas.json> <scores.json>")
        raise SystemExit(2)
    try:
        if len(sys.argv) > 1:
            with open(sys.argv[1], encoding="utf-8") as _f:
                d = json.load(_f)
        else:
            d = {}
        if len(sys.argv) > 2:
            with open(sys.argv[2], encoding="utf-8") as _f:
                s = json.load(_f)
        else:
            s = {}
    except FileNotFoundError as e:
        print(f"Why: input file not found ({e.filename}). Fix: pass two JSON object files.")
        raise SystemExit(2)
    except json.JSONDecodeError as e:
        print(f"Why: invalid JSON ({e}). Fix: pass two JSON object files.")
        raise SystemExit(2)
    if not isinstance(d, dict) or not isinstance(s, dict):
        print("Why: inputs must be JSON objects. Fix: pass two JSON object files.")
        raise SystemExit(2)
    print(json.dumps(attribute(d, s), indent=2))
