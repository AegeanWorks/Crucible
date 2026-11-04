"""Real LoRA smoke/train runs (torch-gated).
Corpus rule: --smoke trains on a tiny built-in synthetic set (NOT ModelDuck
items, so leakage is impossible) to prove the loop; --train uses only
runs/corpus/teacher.completions.json rows whose IDs are all in
data/train.manifest.json (asserted before the engine loads) with completions
verified against the suite's own checks (see data/teacher.manifest.json,
ADR-004). Train IDs never include holdout.
Usage:
  python train/sft.py --smoke --steps 20 --seed 20261102
  python train/sft.py --train --steps 100 --seed 20261102 --run train-run1
"""
import argparse, hashlib, json, os, re, subprocess, sys


def need():
    try:
        import torch, transformers, peft  # noqa: F401
        return True
    except Exception as e:
        print(f"Why: training stack missing ({e}).")
        print("Fix: pip install -r requirements.txt, pin HF revision in configs/base.yaml, re-run.")
        return False


SYNTHETIC = [
    ("Write a JavaScript function named double that takes a number and returns twice its value. Reply with code only.",
     "function double(x) { return x * 2; }"),
    ("Write a JavaScript function named isEven that takes an integer and returns true when it is even. Reply with code only.",
     "function isEven(n) { return n % 2 === 0; }"),
    ("Write a JavaScript function named greet that takes a name and returns 'hello ' plus the name. Reply with code only.",
     "function greet(name) { return 'hello ' + name; }"),
]


def masked_labels(chunks):
    labs = [c["input_ids"].clone() for c in chunks]
    for lab, c in zip(labs, chunks):
        lab[c["attention_mask"] == 0] = -100
    return labs


def parse_lr_mults(spec):
    """Parse 'q_proj:1.0,k_proj:0.5' into {module: multiplier} (IDEA-1593)."""
    mults = {}
    for item in (spec or "").split(","):
        item = item.strip()
        if not item:
            continue
        try:
            mod, val = item.split(":")
            mults[mod.strip()] = float(val)
        except ValueError:
            print(f"Why: bad --lr-mult entry {item!r}. Fix: --lr-mult q_proj:1.0,k_proj:0.5")
            raise SystemExit(2)
    return mults


def build_param_groups(model, base_lr, weight_decay, mults):
    """One AdamW group per target module with its multiplier; a single group
    when no multipliers are given, preserving the pre-1593 update exactly."""
    import torch
    if not mults:
        return [{"params": [p for p in model.parameters() if p.requires_grad],
                 "lr": base_lr, "weight_decay": weight_decay}]
    groups, rest = [], []
    for name, param in model.named_parameters():
        if not param.requires_grad:
            continue
        hit = next((m for m in mults if m in name), None)
        if hit is None:
            rest.append(param)
        else:
            groups.append({"params": [param], "lr": base_lr * mults[hit],
                           "weight_decay": weight_decay})
    if rest:
        groups.append({"params": rest, "lr": base_lr, "weight_decay": weight_decay})
    return groups


def apply_nora_init(model):
    """NoRA-style init (IDEA-1633): column-normalize LoRA A matrices and freeze
    the B projectors so only the normalized encoders train."""
    import torch
    touched, frozen = [], []
    for name, param in model.named_parameters():
        if "lora_A" in name and param.dim() == 2:
            with torch.no_grad():
                col = param.data.norm(p=2, dim=0, keepdim=True).clamp_min(1e-12)
                param.data.div_(col)
            touched.append(name)
        if "lora_B" in name:
            param.requires_grad_(False)
            frozen.append(name)
    return {"normalized": touched, "frozen": frozen}


def suite_prompts(root):
    suite = os.path.join(os.path.dirname(root), "modelduck", "benchmarks", "suite.mjs")
    url = "file:///" + suite.replace("\\", "/")
    js = "import('" + url + "').then(m=>console.log(JSON.stringify(m.PROMPTS.map(p=>[p.id,p.prompt]))))"
    try:
        out = subprocess.run(["node", "-e", js], capture_output=True,
                             text=True, check=True, timeout=120)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError) as e:
        print(f"Why: suite bridge failed ({e}). Fix: ensure node runs and projects/modelduck/benchmarks/suite.mjs exists.")
        raise SystemExit(2)
    try:
        return dict(json.loads(out.stdout))
    except ValueError as e:
        print(f"Why: suite bridge returned invalid JSON ({e}). Fix: ensure node runs and projects/modelduck/benchmarks/suite.mjs exists.")
        raise SystemExit(2)


def base_revision(model_id):
    try:
        from huggingface_hub import HfApi
        return HfApi().model_info(model_id).sha
    except Exception as e:
        print(f"[sft] base revision lookup failed ({e}); recording null")
        return None


def build_parser():
    ap = argparse.ArgumentParser()
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--train", action="store_true")
    ap.add_argument("--steps", type=int, default=20)
    ap.add_argument("--seed", type=int, default=20261102)
    ap.add_argument("--model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    ap.add_argument("--run", default="train-run1")
    ap.add_argument("--resume-from", default=None)
    ap.add_argument("--corpus-file", default=None,
                    help="Train on a filtered subset file (IDs asserted against train manifest). Default: runs/corpus/teacher.completions.json")
    ap.add_argument("--lr", type=float, default=2e-4, help="Base AdamW learning rate (IDEA-1417 joint LR-WD grid axis)")
    ap.add_argument("--wd", type=float, default=0.01, help="AdamW weight decay (IDEA-1417 joint LR-WD grid axis)")
    ap.add_argument("--lr-mult", default="", help="Per-module LR multipliers, e.g. q_proj:1.0,k_proj:0.5 (IDEA-1593)")
    ap.add_argument("--init", default="default", choices=("default", "nora"), help="LoRA init: default peft or NoRA column-norm plus frozen B (IDEA-1633)")
    ap.add_argument("--dtype", default="float32", choices=("float32", "fp16"), help="Compute dtype; ladder top-K runs fp16 (IDEA-1634)")
    return ap


def main():
    import tempfile
    if "--help" in sys.argv or "-h" in sys.argv:
        build_parser().print_help()
        return 0
    lock = os.path.join(tempfile.gettempdir(), "crucible-sft.lock")
    try:
        fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    except FileExistsError:
        try:
            with open(lock, encoding="utf-8") as _lf:
                raw = _lf.read().strip()
            import psutil
            alive = psutil.pid_exists(int(raw))
        except Exception:
            raw, alive = "?", True  # fail closed: never run two trainers
        if alive:
            print(f"Why: another sft run holds {lock} (one trainer at a time on 16 GB).")
            print("Fix: wait for it to exit; delete the lock only when no python trains.")
            raise SystemExit(3)
        print(f"[sft] removing stale lock from dead PID {raw}", flush=True)
        os.remove(lock)
        fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
    with os.fdopen(fd, "w", encoding="utf-8") as _lf:
        _lf.write(str(os.getpid()))
        _lf.flush()
        os.fsync(_lf.fileno())
    try:
        _run()
    finally:
        try:
            os.remove(lock)
        except OSError as e:
            print(f"[sft] lock release failed ({e}); continuing")


def _run():
    a = build_parser().parse_args()
    if not a.smoke and not a.train:
        print("Need --smoke or --train.")
        raise SystemExit(2)
    if not need():
        raise SystemExit(2)
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer
    from peft import LoraConfig, PeftModel, get_peft_model

    torch.manual_seed(a.seed)
    import random
    import numpy as np
    random.seed(a.seed)
    np.random.seed(a.seed)
    try:
        from transformers import set_seed
        set_seed(a.seed)
    except Exception as e:
        print(f"[sft] transformers.set_seed unavailable ({e}); stdlib+numpy+torch seeds still set")
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if a.train:
        corpus_path = a.corpus_file or os.path.join(root, "runs", "corpus", "teacher.completions.json")
        with open(corpus_path, encoding="utf-8") as _f:
            corpus = json.load(_f)
        with open(os.path.join(root, "data", "teacher.manifest.json"), encoding="utf-8") as _f:
            tman = json.load(_f)
        with open(os.path.join(root, "data", "train.manifest.json"), encoding="utf-8") as _f:
            train_ids = set(sum(json.load(_f)["trainIds"].values(), []))
        assert all(c["id"] in train_ids for c in corpus), "non-train ID in corpus"
        prompts = suite_prompts(root)
        pair_texts = [(prompts[c["id"]], c["text"]) for c in corpus]
        tag, ckpt_dir, report_path = a.run, os.path.join(root, "checkpoints", a.run), os.path.join(root, "runs", f"{a.run}.json")
        actual_sha = hashlib.sha256(json.dumps([[c["id"], c["text"]] for c in corpus]).encode()).hexdigest()
        if actual_sha != tman["sha256"] and not a.corpus_file:
            print(f"Why: corpus file drifted from teacher manifest ({actual_sha[:16]} != {tman['sha256'][:16]}).")
            print("Fix: re-run train/build_corpus.mjs (or extend/ref) to re-freeze, or pass --corpus-file for a filtered subset.")
            raise SystemExit(2)
        corpus_sha, extra = tman["sha256"], {"corpus": tman["sha256"], "corpus_items": len(corpus),
                                             "corpus_excluded": len(tman["excluded"]),
                                             "corpus_file": os.path.basename(corpus_path),
                                             "corpus_actual": actual_sha}
    else:
        tag, ckpt_dir, report_path = "sft-smoke", os.path.join(root, "checkpoints", "sft-smoke"), os.path.join(root, "runs", "sft-smoke.json")
        corpus_sha, extra = None, {"simulator": True}
        pair_texts = list(SYNTHETIC)

    print(f"[sft] loading {a.model} (CPU)...", flush=True)
    tok = AutoTokenizer.from_pretrained(a.model, trust_remote_code=True)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    torch_dtype = torch.float16 if a.dtype == "fp16" else torch.float32
    model = AutoModelForCausalLM.from_pretrained(a.model, trust_remote_code=True,
                                                 torch_dtype=torch_dtype)
    cfg = LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05,
                     target_modules=["q_proj", "k_proj", "v_proj", "o_proj"],
                     task_type="CAUSAL_LM")
    model = get_peft_model(model, cfg)
    nora = {"normalized": [], "frozen": []}
    if a.init == "nora":
        nora = apply_nora_init(model)
        print(f"[sft] NoRA init: normalized {len(nora['normalized'])}, froze {len(nora['frozen'])} B projectors", flush=True)
    model.train()
    mults = parse_lr_mults(a.lr_mult)
    opt = torch.optim.AdamW(build_param_groups(model, a.lr, a.wd, mults))
    # Micro-batch with full accumulation: same gradient as the full batch.
    # MICRO=4 / len 512 is the run1 recipe (100 steps fit one quiet turn);
    # one trainer at a time (see lock guard). Truncation noted in the report.
    MICRO = 4
    MAXLEN = 512
    texts = [f"### Instruction:\n{i}\n\n### Response:\n{o}{tok.eos_token}" for i, o in pair_texts]
    enc = tok(texts, return_tensors="pt", padding=True, truncation=True, max_length=MAXLEN)
    chunks = []
    for s in range(0, len(texts), MICRO):
        e = min(s + MICRO, len(texts))
        chunks.append({k: v[s:e] for k, v in enc.items()})
    labels = masked_labels(chunks)
    first = None
    start = 0
    prog = os.path.join(ckpt_dir, "progress.pt")
    if a.resume_from:
        rdir = os.path.join(root, "checkpoints", a.resume_from)
        rprog = os.path.join(rdir, "progress.pt")
        if not os.path.isfile(rprog):
            print(f"Why: resume checkpoint missing {rprog}. Fix: check --resume-from name or run without resume.")
            raise SystemExit(2)
        model = PeftModel.from_pretrained(model, rdir)
        state = torch.load(rprog, weights_only=True)
        opt.load_state_dict(state["opt"])
        start = state["step"] + 1
        first = state["first"]
        print(f"[sft] resumed {a.resume_from} at step {start}", flush=True)
    SAVE_EVERY = 5  # CPU-box chunking: bank progress every 5 steps so 30-min turns survive; learning identical
    for step in range(start, a.steps):
        opt.zero_grad()
        total = 0.0
        for c, lab in zip(chunks, labels):
            out = model(input_ids=c["input_ids"], attention_mask=c["attention_mask"], labels=lab)
            (out.loss / len(chunks)).backward()
            total += out.loss.item()
        mean_loss = total / len(chunks)
        if step == 0:
            first = mean_loss
        opt.step()
        if (step + 1) % 5 == 0 or step == 0:
            print(f"[sft] step {step + 1}/{a.steps} loss {mean_loss:.4f}", flush=True)
        if (step + 1) % SAVE_EVERY == 0:
            os.makedirs(ckpt_dir, exist_ok=True)
            model.save_pretrained(ckpt_dir)
            torch.save({"opt": opt.state_dict(), "step": step, "first": first}, prog)
            print(f"[sft] progress saved at step {step + 1}", flush=True)
    last = mean_loss
    os.makedirs(ckpt_dir, exist_ok=True)
    model.save_pretrained(ckpt_dir)
    tok.save_pretrained(ckpt_dir)
    deltas = {}
    for n, p in model.named_parameters():
        if "lora_" in n:  # no requires_grad filter: resumed adapters load frozen
            m = re.search(r"layers\.(\d+)\..*?([qkvo]_proj)\.(lora_[AB])", n)
            key = f"layers.{m.group(1)}.{m.group(2)}.{m.group(3)}" if m else n
            deltas[key] = round(float(p.detach().norm().item()), 6)
    os.makedirs(os.path.join(root, "runs"), exist_ok=True)
    report = {"run": tag, "steps": a.steps, "seed": a.seed, "model": a.model,
              "base_revision": base_revision(a.model),
              "lora": {"r": 16, "alpha": 32, "dropout": 0.05,
                       "targets": ["q_proj", "k_proj", "v_proj", "o_proj"]},
              "optim": {"lr": a.lr, "wd": a.wd, "lr_mult": mults or None,
                        "init": a.init, "dtype": a.dtype, "nora": nora},
              "first_loss": round(first, 4), "last_loss": round(last, 4),
              "moved": last < first, "simulator": False,
              "deltas": deltas,
              "sha256": hashlib.sha256(json.dumps(deltas, sort_keys=True).encode()).hexdigest(),
              **extra}
    with open(os.path.join(root, report_path), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    with open(os.path.join(root, report_path), encoding="utf-8") as f:
        back = json.load(f)
    assert back["sha256"] == report["sha256"], "report round-trip failed"
    assert back["moved"], "loss did not move"
    print(json.dumps({k: back[k] for k in ("run", "steps", "first_loss", "last_loss", "moved",
                                           "base_revision")}, indent=2))


if __name__ == "__main__":
    main()
