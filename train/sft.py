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


DEFAULT_SYSTEM = ("You are a precise assistant. Follow the requested output format exactly. "
                  "Do not explain unless the user asks for an explanation.")


def suite_prompts(root):
    # The resolver lives beside this module, so locate it from __file__ rather
    # than from `root`: a caller-supplied bad root must still fail with Why/Fix.
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
    from duck_root import suite_path
    suite = suite_path(root)
    if not os.path.isfile(suite):
        print(f"Why: the pinned grader suite is missing at {suite}.")
        print("Fix: materialize the pinned tree (scripts/materialize_grader.mjs) or set CRUCIBLE_MODELDUCK.")
        raise SystemExit(2)
    url = "file:///" + suite.replace("\\", "/")
    js = ("import('" + url + "').then(m=>console.log(JSON.stringify("
          "{system:m.SYSTEM_PROMPT,prompts:m.PROMPTS.map(p=>[p.id,p.prompt])})))")
    try:
        out = subprocess.run(["node", "-e", js], capture_output=True,
                             text=True, check=True, timeout=120)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError) as e:
        print(f"Why: suite bridge failed ({e}). Fix: ensure node runs and the pinned grader tree exists (scripts/materialize_grader.mjs).")
        raise SystemExit(2)
    try:
        bridge = json.loads(out.stdout)
        return {"system": bridge["system"], "prompts": dict(bridge["prompts"])}
    except (ValueError, KeyError, TypeError) as e:
        print(f"Why: suite bridge returned invalid JSON ({e}). Fix: ensure node runs and the pinned grader tree exists (scripts/materialize_grader.mjs).")
        raise SystemExit(2)


def build_example(tok, system, prompt, completion, maxlen):
    """Chat-template example with completion-only labels (-100 before it)."""
    prompt_text = tok.apply_chat_template(
        [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
        tokenize=False, add_generation_prompt=True)
    prompt_ids = tok(prompt_text, add_special_tokens=False)["input_ids"]
    completion_ids = tok(completion + tok.eos_token, add_special_tokens=False)["input_ids"]
    truncated = False
    if len(prompt_ids) >= maxlen:
        prompt_ids = prompt_ids[-(maxlen // 2):]
        truncated = True
    room = max(1, maxlen - len(prompt_ids))
    if len(completion_ids) > room:
        completion_ids = completion_ids[:room]
        truncated = True
    ids = prompt_ids + completion_ids
    labels = [-100] * len(prompt_ids) + completion_ids
    return ids, labels, truncated


def pad_batch(examples, pad_id):
    import torch
    width = max(len(ids) for ids, _ in examples)
    input_ids = torch.full((len(examples), width), pad_id, dtype=torch.long)
    attention = torch.zeros_like(input_ids)
    labels = torch.full_like(input_ids, -100)
    for i, (ids, labs) in enumerate(examples):
        input_ids[i, :len(ids)] = torch.tensor(ids, dtype=torch.long)
        attention[i, :len(ids)] = 1
        labels[i, :len(labs)] = torch.tensor(labs, dtype=torch.long)
    return {"input_ids": input_ids, "attention_mask": attention, "labels": labels}


def epoch_order(n, seed, epoch):
    import random
    order = list(range(n))
    random.Random(seed + epoch).shuffle(order)
    return order


def peak_rss_gb():
    try:
        import psutil
        return round(psutil.Process().memory_info().rss / 1024**3, 2)
    except Exception:
        return None


def file_sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def base_revision(model_id, revision=None):
    if revision:
        return revision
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
    ap.add_argument("--steps", type=int, default=0,
                    help="Explicit optimizer-step override; 0 derives from --epochs")
    ap.add_argument("--epochs", type=int, default=3, help="Passes over the corpus (true mini-batches)")
    ap.add_argument("--maxlen", type=int, default=1024, help="Per-example token cap")
    ap.add_argument("--micro", type=int, default=4, help="Examples per optimizer step")
    ap.add_argument("--seed", type=int, default=20261102)
    ap.add_argument("--model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    ap.add_argument("--revision", default=None, help="Pinned HF revision for --model")
    ap.add_argument("--run", default="train-run1")
    ap.add_argument("--resume-from", default=None)
    ap.add_argument("--corpus-file", default=None,
                    help="Train on a filtered subset file (IDs asserted against train manifest). Default: runs/corpus/teacher.completions.json")
    ap.add_argument("--allow-synthetic", action="store_true",
                    help="Allow syn-* rows with embedded prompts in --corpus-file (verified synthetic training data)")
    ap.add_argument("--lr", type=float, default=2e-4, help="Base AdamW learning rate (IDEA-1417 joint LR-WD grid axis)")
    ap.add_argument("--wd", type=float, default=0.01, help="AdamW weight decay (IDEA-1417 joint LR-WD grid axis)")
    ap.add_argument("--lr-mult", default="", help="Per-module LR multipliers, e.g. q_proj:1.0,k_proj:0.5 (IDEA-1593)")
    ap.add_argument("--init", default="default", choices=("default", "nora"), help="LoRA init: default peft or NoRA column-norm plus frozen B (IDEA-1633)")
    ap.add_argument("--dtype", default="float32", choices=("float32", "fp16"), help="Compute dtype; ladder top-K runs fp16 (IDEA-1634)")
    ap.add_argument("--grader-pin", default=None,
                    help="Grader pin file recorded in the report (default: newest data/grader.pinN.json, not the legacy v1 pin)")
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
        split_path = os.path.join(root, "data", "train2.manifest.json")
        if not os.path.isfile(split_path):
            raise SystemExit("Why: data/train2.manifest.json missing; v2 split required (ADR-044).")
        with open(split_path, encoding="utf-8") as _f:
            split_meta = json.load(_f)
        train_ids = set(sum(split_meta["trainIds"].values(), []))
        real_rows = [c for c in corpus if not c["id"].startswith("syn-")]
        syn_rows = [c for c in corpus if c["id"].startswith("syn-")]
        assert all(c["id"] in train_ids for c in real_rows), "non-train ID in corpus"
        if syn_rows and not a.allow_synthetic:
            print("Why: synthetic syn-* rows require --allow-synthetic.")
            raise SystemExit(2)
        if syn_rows:
            assert all(c.get("prompt") for c in syn_rows), "synthetic row missing prompt"
        bridge = suite_prompts(root)
        prompts = bridge["prompts"]
        system_prompt = bridge["system"]
        pair_texts = [(c.get("prompt") or prompts[c["id"]], c["text"]) for c in corpus]
        tag, ckpt_dir, report_path = a.run, os.path.join(root, "checkpoints", a.run), os.path.join(root, "runs", f"{a.run}.json")
        canonical = json.dumps([[c["id"], c["text"]] for c in corpus],
                               separators=(",", ":"), ensure_ascii=False)
        actual_sha = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
        if actual_sha != tman["sha256"] and not a.corpus_file:
            print(f"Why: corpus file drifted from teacher manifest ({actual_sha[:16]} != {tman['sha256'][:16]}).")
            print("Fix: re-run train/build_corpus.mjs (or extend/ref) to re-freeze, or pass --corpus-file for a filtered subset.")
            raise SystemExit(2)
        corpus_manifest_path = os.path.join(root, "data", "corpus.manifest.json")
        if a.corpus_file:
            corpus_sha, extra = actual_sha, {"corpus": actual_sha, "corpus_items": len(corpus),
                                             "corpus_excluded": 0,
                                             "corpus_file": os.path.basename(corpus_path),
                                             "corpus_actual": actual_sha,
                                             "corpus_manifest_sha": None,
                                             "synthetic": bool(syn_rows),
                                             "synthetic_items": len(syn_rows)}
        else:
            if not os.path.isfile(corpus_manifest_path):
                print("Why: data/corpus.manifest.json is missing; the corpus is not frozen.")
                print("Fix: node train/freeze_corpus.mjs after the teacher/ref build.")
                raise SystemExit(2)
            with open(corpus_manifest_path, encoding="utf-8") as _f:
                cman = json.load(_f)
            if cman.get("sha256") != tman["sha256"] or cman.get("count") != len(corpus):
                print("Why: corpus manifest does not match the teacher manifest or corpus count.")
                print("Fix: re-run node train/freeze_corpus.mjs; do not train on an unfrozen corpus.")
                raise SystemExit(2)
            corpus_sha, extra = tman["sha256"], {"corpus": tman["sha256"], "corpus_items": len(corpus),
                                                 "corpus_excluded": len(tman["excluded"]),
                                                 "corpus_file": os.path.basename(corpus_path),
                                                 "corpus_actual": actual_sha,
                                                 "corpus_manifest_sha": file_sha256(corpus_manifest_path),
                                                 "synthetic": False,
                                                 "synthetic_items": 0}
    else:
        tag, ckpt_dir, report_path = "sft-smoke", os.path.join(root, "checkpoints", "sft-smoke"), os.path.join(root, "runs", "sft-smoke.json")
        corpus_sha, extra = None, {"simulator": True}
        pair_texts = list(SYNTHETIC)
        system_prompt = DEFAULT_SYSTEM

    print(f"[sft] loading {a.model} (CPU)...", flush=True)
    tok = AutoTokenizer.from_pretrained(a.model, revision=a.revision, trust_remote_code=True)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    raw_template = tok.chat_template
    if not isinstance(raw_template, str):
        raw_template = json.dumps(raw_template, sort_keys=True)
    chat_template_sha = hashlib.sha256(raw_template.encode("utf-8")).hexdigest()
    torch_dtype = torch.float16 if a.dtype == "fp16" else torch.float32
    base = AutoModelForCausalLM.from_pretrained(a.model, revision=a.revision,
                                                trust_remote_code=True,
                                                torch_dtype=torch_dtype)
    cfg = LoraConfig(r=16, lora_alpha=32, lora_dropout=0.1,
                     target_modules=["q_proj", "k_proj", "v_proj", "o_proj"],
                     task_type="CAUSAL_LM")
    rdir = os.path.join(root, "checkpoints", a.resume_from) if a.resume_from else None
    if rdir:
        rprog = os.path.join(rdir, "progress.pt")
        if not os.path.isfile(rprog):
            print(f"Why: resume checkpoint missing {rprog}. Fix: check --resume-from name or run without resume.")
            raise SystemExit(2)
        model = PeftModel.from_pretrained(base, rdir, is_trainable=True)
    else:
        model = get_peft_model(base, cfg)
    nora = {"normalized": [], "frozen": []}
    if a.init == "nora":
        nora = apply_nora_init(model)
        print(f"[sft] NoRA init: normalized {len(nora['normalized'])}, froze {len(nora['frozen'])} B projectors", flush=True)
    model.train()
    mults = parse_lr_mults(a.lr_mult)
    opt = torch.optim.AdamW(build_param_groups(model, a.lr, a.wd, mults))

    examples, truncated_examples = [], 0
    for prompt, completion in pair_texts:
        ids, labs, cut = build_example(tok, system_prompt, prompt, completion, a.maxlen)
        examples.append((ids, labs))
        truncated_examples += int(cut)
    n = len(examples)
    if n == 0:
        print("Why: empty training corpus. Fix: rebuild the teacher corpus for train IDs.")
        raise SystemExit(2)
    micro = max(1, a.micro)
    batches_per_epoch = (n + micro - 1) // micro
    total_steps = a.steps if a.steps > 0 else a.epochs * batches_per_epoch
    if total_steps < 1:
        print("Why: --steps/--epochs produce zero optimizer steps. Fix: use --epochs >= 1.")
        raise SystemExit(2)
    print(f"[sft] examples {n} micro {micro} batches/epoch {batches_per_epoch} "
          f"steps {total_steps} truncated {truncated_examples}", flush=True)

    fixed_batch = pad_batch(examples[:micro], tok.pad_token_id)

    def fixed_loss():
        model.eval()
        with torch.no_grad():
            result = model(input_ids=fixed_batch["input_ids"],
                           attention_mask=fixed_batch["attention_mask"],
                           labels=fixed_batch["labels"])
        model.train()
        return float(result.loss.item())

    fixed_first = fixed_loss()

    first = None
    losses = []
    start = 0
    prog = os.path.join(ckpt_dir, "progress.pt")
    if rdir:
        state = torch.load(os.path.join(rdir, "progress.pt"), weights_only=True)
        if state.get("micro") != micro or state.get("n") != n:
            print("Why: resume checkpoint was trained with a different corpus or micro-batch.")
            print("Fix: run without --resume-from, or match --micro and the corpus.")
            raise SystemExit(2)
        opt.load_state_dict(state["opt"])
        start = state["step"] + 1
        if start >= total_steps:
            print("Why: resume step exceeds requested total_steps. Fix: raise --steps or --epochs.")
            raise SystemExit(2)
        first = state.get("first")
        losses = list(state.get("losses", []))
        print(f"[sft] resumed {a.resume_from} at step {start}", flush=True)

    SAVE_EVERY = 5
    last = None
    step_seconds = []
    for step in range(start, total_steps):
        step_started = __import__("time").time()
        epoch = step // batches_per_epoch
        batch_index = step % batches_per_epoch
        order = epoch_order(n, a.seed, epoch)
        batch = [examples[i] for i in order[batch_index * micro:(batch_index + 1) * micro]]
        padded = pad_batch(batch, tok.pad_token_id)
        opt.zero_grad()
        out = model(input_ids=padded["input_ids"], attention_mask=padded["attention_mask"],
                    labels=padded["labels"])
        loss = out.loss
        loss.backward()
        opt.step()
        step_seconds.append(round(__import__("time").time() - step_started, 3))
        value = float(loss.item())
        if step == 0:
            first = value
        last = value
        losses.append(round(value, 4))
        if (step + 1) % 5 == 0 or step == 0:
            print(f"[sft] step {step + 1}/{total_steps} epoch {epoch + 1} loss {value:.4f}", flush=True)
        if (step + 1) % SAVE_EVERY == 0 or step + 1 == total_steps:
            os.makedirs(ckpt_dir, exist_ok=True)
            model.save_pretrained(ckpt_dir)
            torch.save({"opt": opt.state_dict(), "step": step, "first": first,
                        "losses": losses, "micro": micro, "n": n,
                        "epochs": a.epochs, "batches_per_epoch": batches_per_epoch,
                        "total_steps": total_steps}, prog)
            print(f"[sft] progress saved at step {step + 1}", flush=True)
    fixed_last = fixed_loss()
    os.makedirs(ckpt_dir, exist_ok=True)
    model.save_pretrained(ckpt_dir)
    tok.save_pretrained(ckpt_dir)
    adapter_path = os.path.join(ckpt_dir, "adapter_model.safetensors")
    adapter_sha = file_sha256(adapter_path) if os.path.isfile(adapter_path) else None

    deltas = {}
    live = {}
    for name, p in model.state_dict().items():
        if "lora_" in name:
            live[name] = p.detach().cpu()
            m = re.search(r"layers\.(\d+)\..*?([qkvo]_proj)\.(lora_[AB])", name)
            key = f"layers.{m.group(1)}.{m.group(2)}.{m.group(3)}" if m else name
            deltas[key] = round(float(p.detach().norm().item()), 6)

    def state_hash(state):
        h = hashlib.sha256()
        for key in sorted(state):
            h.update(key.encode("utf-8"))
            h.update(state[key].numpy().tobytes())
        return h.hexdigest()

    trained_hash = state_hash(live)
    del model, opt, base
    import gc
    gc.collect()
    reload_base = AutoModelForCausalLM.from_pretrained(a.model, revision=a.revision,
                                                       trust_remote_code=True,
                                                       torch_dtype=torch_dtype)
    reloaded = PeftModel.from_pretrained(reload_base, ckpt_dir, is_trainable=False)
    reloaded_state = {k: v.detach().cpu() for k, v in reloaded.state_dict().items() if "lora_" in k}
    roundtrip = state_hash(reloaded_state) == trained_hash
    del reloaded, reload_base
    gc.collect()

    def config_sha():
        h = hashlib.sha256()
        for rel in ("configs/base.yaml", "configs/lora.yaml", "configs/budget.yaml"):
            with open(os.path.join(root, rel), "rb") as f:
                h.update(f.read())
        return h.hexdigest()

    report_split_path = os.path.join(root, "data", "train2.manifest.json")
    if not os.path.isfile(report_split_path):
        raise SystemExit("Why: data/train2.manifest.json missing; v2 split required (ADR-044).")
    with open(report_split_path, encoding="utf-8") as f:
        split_meta = json.load(f)
    sys.path.insert(0, os.path.join(root, "eval"))
    from grader_pin_select import describe as describe_pin, resolve as resolve_pin
    grader_pin_path = resolve_pin(root, a.grader_pin)
    grader_pin = describe_pin(root, grader_pin_path)
    report = {"run": tag, "steps": total_steps, "epochs": a.epochs,
              "batches_per_epoch": batches_per_epoch, "micro": micro, "maxlen": a.maxlen,
              "seed": a.seed, "model": a.model,
              "base_revision": base_revision(a.model, a.revision),
              "splitVersion": split_meta.get("splitVersion", "crucible-split-v1"),
              "suiteVersion": split_meta.get("suiteVersion"),
              "taskHash": split_meta.get("taskHash"),
              "testHash": split_meta.get("testHash"),
              "lora": {"r": 16, "alpha": 32, "dropout": 0.1,
                       "targets": ["q_proj", "k_proj", "v_proj", "o_proj"]},
              "optim": {"lr": a.lr, "wd": a.wd, "lr_mult": mults or None,
                        "init": a.init, "dtype": a.dtype, "nora": nora},
              "first_loss": round(first, 4) if first is not None else None,
              "last_loss": round(last, 4) if last is not None else None,
              "fixed_first_loss": round(fixed_first, 4),
              "fixed_last_loss": round(fixed_last, 4),
              "moved": fixed_last < fixed_first,
              "losses": losses, "truncated_examples": truncated_examples,
              "step_seconds": step_seconds,
              "median_step_seconds": round(__import__("statistics").median(step_seconds), 2) if step_seconds else None,
              "peak_rss_gb": peak_rss_gb(),
              "simulator": False, "deltas": deltas,
              "sha256": hashlib.sha256(json.dumps(deltas, sort_keys=True).encode()).hexdigest(),
              "adapter_sha": adapter_sha, "roundtrip": roundtrip,
              "chat_template_sha": chat_template_sha,
              "system_prompt_sha": hashlib.sha256(system_prompt.encode("utf-8")).hexdigest(),
              "grader_pin_sha": grader_pin["sha256"],
              "grader_pin_name": grader_pin["name"],
              "grader_pin_file": grader_pin["file"],
              "config_sha": config_sha(),
              "cli": sys.argv[1:],
              **extra}
    os.makedirs(os.path.join(root, "runs"), exist_ok=True)
    with open(os.path.join(root, report_path), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    with open(os.path.join(root, report_path), encoding="utf-8") as f:
        back = json.load(f)
    assert back["sha256"] == report["sha256"], "report round-trip failed"
    if not back["moved"]:
        print("[sft] WARNING: loss did not move; this checkpoint is not a candidate.", flush=True)
    print(json.dumps({k: back.get(k) for k in ("run", "steps", "epochs", "first_loss",
                                               "last_loss", "fixed_first_loss",
                                               "fixed_last_loss", "moved", "roundtrip",
                                               "adapter_sha", "base_revision")}, indent=2))


if __name__ == "__main__":
    main()
