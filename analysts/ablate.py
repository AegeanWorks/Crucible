"""Zero-out-and-rescore on the train split only. Attributes gain to layer groups."""
import json, sys

def attribute(deltas, scores):
    # deltas: {group: abs_delta}, scores: {group: train_item_rate_drop_when_zeroed}
    ranked = sorted(scores, key=lambda g: scores[g], reverse=True)
    return {"ranking": ranked, "detail": {g: {"drop": scores[g], "delta": deltas.get(g, 0)} for g in ranked}}

if __name__ == "__main__":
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
    print(json.dumps(attribute(d, s), indent=2))
