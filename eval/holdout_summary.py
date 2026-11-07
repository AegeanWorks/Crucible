"""Write the human-gated holdout summary and audit line. Called only after
`train/gen_hf.py --split holdout` and `eval/eval_gens.mjs` have produced the
one-shot score. Refuses to overwrite an existing summary."""
import datetime, hashlib, json, os, subprocess, sys

if len(sys.argv) != 3:
    print("Usage: python eval/holdout_summary.py <tag> <model>")
    raise SystemExit(2)
tag, model = sys.argv[1], sys.argv[2]
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(root)
summary_path = os.path.join(root, "runs", f"holdout-{tag}.json")
if os.path.exists(summary_path):
    print(f"Why: {summary_path} already exists; repeated holdout scoring invalidates the run.")
    raise SystemExit(1)
score_path = os.path.join(root, "runs", "gens", f"{tag}-holdout.score.json")
try:
    with open(score_path, encoding="utf-8") as f:
        score = json.load(f)
except FileNotFoundError:
    print(f"Why: missing holdout score {score_path}.")
    raise SystemExit(2)


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


adapter = os.path.join(root, "checkpoints", model, "adapter_model.safetensors")
if os.path.isfile(adapter):
    model_hash = sha(adapter)
elif os.path.isfile(model):
    model_hash = sha(model)
else:
    model_hash = f"hf:{model}"
try:
    git_rev = subprocess.run(["git", "rev-parse", "HEAD"], capture_output=True, text=True,
                             check=True, timeout=10).stdout.strip()
except Exception:
    git_rev = None
pin_path = os.path.join(root, "data", "grader.pin.json")
with open(pin_path, encoding="utf-8") as f:
    pin = json.load(f)
summary = {
    "tag": tag,
    "model": model,
    "model_sha256": model_hash,
    "split": "holdout",
    "items": score.get("total"),
    "passed": score.get("passed"),
    "rate": score.get("rate"),
    "checkRate": score.get("checkRate"),
    "qualityPerSec": score.get("qualityPerSec"),
    "qualityPerGB": score.get("qualityPerGB"),
    "stats": score.get("stats"),
    "grader_pin": pin.get("pinName"),
    "grader_pin_sha": sha(pin_path),
    "holdout_sha": pin.get("holdoutSha256"),
    "git_rev": git_rev,
    "scored_at": datetime.datetime.now(datetime.timezone.utc).isoformat(),
}
with open(summary_path, "w", encoding="utf-8") as f:
    json.dump(summary, f, indent=2)
with open(os.path.join(root, "runs", "holdout_audit.jsonl"), "a", encoding="utf-8") as f:
    f.write(json.dumps({"tag": tag, "model": model, "items": summary["items"],
                        "rate": summary["rate"], "git_rev": git_rev,
                        "scored_at": summary["scored_at"]}) + "\n")
print(json.dumps({k: summary[k] for k in ("tag", "items", "passed", "rate", "checkRate",
                                          "qualityPerSec", "qualityPerGB")}, indent=2))
