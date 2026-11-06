"""WSP mode-2 diffs: fail-vs-pass per-unit means from HF forward passes (no generation).
Input: mode-2 probe gens traces + wsp2 probe manifest. Labels are the UNION fail
(loop flags OR not-verbatim vs the manifest answer) — loops alone have no
contrast on copy tasks (Stage 2: 1/30). Failing direction = exact non-compliance.
Captures mean-pooled hidden states for ALL layers via forward passes only,
computes Cohen d per unit, ranks, writes top-100 prefilter for the probe stage.
Usage: python analysts/wsp2_diff.py --gens runs/wsp/wsp2-probe-base.json --probe data/wsp2-probe.manifest.json --out runs/wsp/wsp2-diffs.json [--copy-only]
--copy-only restricts to copy math items (sanity battery excluded from contrast).
Guards: asserts every gens id in the wsp2 probe manifest; exit 2 otherwise.
"""
import argparse, json, os, re, sys, collections, math

def loop_of(text, max_tokens_hit=False):
    toks = text.split()
    grams = collections.Counter(tuple(toks[i:i+8]) for i in range(max(0, len(toks)-7)))
    rep8 = max(grams.values()) if grams else 0
    bigrams = [tuple(toks[i:i+2]) for i in range(max(0, len(toks)-1))]
    d2 = len(set(bigrams))/max(1, len(bigrams))
    sents = [s.strip() for s in re.split(r'[.\n]+', text) if len(s.strip().split()) >= 6]
    sentrep = max(collections.Counter(sents).values()) if sents else 0
    return (rep8 >= 3) or max_tokens_hit or (d2 < 0.15 and len(toks) > 40) or (sentrep >= 3)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gens", required=True)
    ap.add_argument("--probe", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    ap.add_argument("--copy-only", action="store_true",
                    help="restrict contrast to copy math items (default: all probe gens)")
    a = ap.parse_args()
    try:
        import torch
        from transformers import AutoTokenizer, AutoModelForCausalLM
    except Exception as e:
        print(f"Why: training stack missing ({e}). Fix: pip install -r requirements.txt");
        raise SystemExit(2)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    def rp(p): return p if os.path.isabs(p) else os.path.join(root, p)
    with open(rp(a.gens), encoding="utf-8") as _f:
        gens = json.load(_f)
    with open(rp(a.probe), encoding="utf-8") as _f:
        probe = json.load(_f)
    if probe.get("kind") != "verbatim-copy":
        print(f"Why: manifest kind is {probe.get('kind')!r}, expected 'verbatim-copy'.");
        raise SystemExit(2)
    allowed = set([m["id"] for m in probe.get("math", [])] + [s["id"] for s in probe.get("sanity", [])])
    copy_ids = set([m["id"] for m in probe.get("math", [])])
    bad = [g.get("id") for g in gens.get("gens", []) if g.get("id") not in allowed]
    if bad:
        print(f"Why: non-wsp2-probe IDs {bad[:5]}. Analysts never see holdout.");
        raise SystemExit(2)
    ans = {m["id"]: m.get("answer") for m in probe.get("math", [])}
    rows = []
    for g in gens.get("gens", []):
        gid, text = g.get("id"), g.get("text", "")
        if a.copy_only and gid not in copy_ids:
            continue
        exp = ans.get(gid)
        is_fail = loop_of(text, bool(g.get("hit_max", False))) or (exp is not None and exp not in (text or ""))
        rows.append((gid, text, bool(is_fail)))
    n_fail = sum(1 for _, _, l in rows if l); n_pass = len(rows) - n_fail
    print(f"[diff:wsp2] {len(rows)} traces fail={n_fail} pass={n_pass}", flush=True)
    if n_fail == 0 or n_pass == 0:
        print("Why: no contrast (need both fail and pass traces). Revise prompts before editing.");
        raise SystemExit(3)
    tok = AutoTokenizer.from_pretrained(a.model, trust_remote_code=True)
    if tok.pad_token is None: tok.pad_token = tok.eos_token
    model = AutoModelForCausalLM.from_pretrained(a.model, trust_remote_code=True, torch_dtype=torch.float32)
    model.eval()
    import torch as T
    sums_f, sums_p, sq_f, sq_p = None, None, None, None
    cf = cp = 0
    with T.no_grad():
        for gid, text, is_fail in rows:
            b = tok(text, return_tensors="pt", truncation=True, max_length=512)
            h = model(**b, output_hidden_states=True).hidden_states  # 1 + 30 layers
            layers = []
            for li in range(1, len(h)):
                last = h[li][0]
                mask = b["attention_mask"][0].unsqueeze(-1)
                v = (last * mask).sum(0) / mask.sum()
                layers.append(v)
            vec = T.cat(layers).float()  # 30*576 = 17280
            if sums_f is None:
                sums_f = T.zeros_like(vec); sums_p = T.zeros_like(vec)
                sq_f = T.zeros_like(vec); sq_p = T.zeros_like(vec)
            if is_fail: sums_f += vec; sq_f += vec*vec; cf += 1
            else: sums_p += vec; sq_p += vec*vec; cp += 1
    mf, mp = sums_f/cf, sums_p/cp
    vf, vp = sq_f/cf - mf*mf, sq_p/cp - mp*mp
    vf.clamp_(min=1e-12); vp.clamp_(min=1e-12)
    pooled = (((cf-1)*vf + (cp-1)*vp)/max(1, cf+cp-2)).sqrt()
    d = (mf - mp)/pooled
    order = sorted(range(d.numel()), key=lambda i: abs(d[i].item()), reverse=True)
    top = []
    L, H = 30, 576
    for rank, idx in enumerate(order[:100]):
        li, ui = divmod(idx, H)
        top.append({"rank": rank+1, "layer": li, "unit": ui, "idx": idx,
                    "d": round(d[idx].item(), 4),
                    "mean_fail": round(mf[idx].item(), 6), "mean_pass": round(mp[idx].item(), 6)})
    out = {"model": a.model, "n": len(rows), "n_fail": n_fail, "n_pass": n_pass,
           "units": L*H, "layers": L, "hidden": H, "top100": top}
    os.makedirs(os.path.dirname(rp(a.out)), exist_ok=True)
    with open(rp(a.out), "w", encoding="utf-8") as _f:
        json.dump(out, _f, indent=2)
    print(f"[diff:wsp2] top unit L{top[0]['layer']} U{top[0]['unit']} d={top[0]['d']} n_fail={n_fail} n_pass={n_pass}")

if __name__ == "__main__":
    main()
