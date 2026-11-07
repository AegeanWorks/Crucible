# crucible WSP mode-4 — Stage 2 VERIFY (revised, then stop)

Status: Stage 2 verification of `docs/wsp-mode4-stage1-plan.md`. Read-only
plus the allowed Stage-2 probes (GGUF reproducer via throwaway manifest,
HF load smoke, edit dry-run, seal checks). No analyst runs, no edits, no
holdout freeze. Verdict: REVISE (D4-1–D4-4 binding), then Stage 3. The plan's
core (pair-removal, HF-native, win bars, new seal) survives; the contrast
design does not.

## Re-read findings (plan vs model/tooling)

1. Hooks can read those activations: YES. HF `from_pretrained` rev
   `12fd25f7` loads cached (~seconds), 134,515,008 params, 30 layers x 576
   hidden confirmed live; `output_hidden_states[1..30]` mean-pooled
   17280-dim vector is exactly the `analysts/wsp_diff.py:60-69` pattern.
   No new tooling needed; torch 2.15.0+cpu + transformers 5.22.1 present.
2. Edit applied exactly and reversed: YES (tooling). Pair-zero spec
   `[{layer 13, mlp.down_proj, cols [239,59], zero}]` passes
   `eval/wsp_edit.py --dry-run` (2 cols, within 16-col cap); `--show/--diff`
   and spec+hash reproduce path already exercised by 15 prior edits
   (provenance ledger in mode verdicts). Reversal = re-run spec from base
   (specs retained, weight dirs pruned per disk lesson).
3. Failure real and reproducible, or cherry-picked: REAL, but STRONGER than
   planned. Throwaway GGUF probe (10 §2 templates, `/tmp`-equivalent under
   gitignored `runs/wsp/`, deleted after scoring): exact 0/10 (exact-fail
   100%), loops 3/10 (30%). Outputs show genuine collapse (58*64=3720
   then magnitude loop; 2847+3956 computed by subtraction; step-7 list
   emitted as 11..31; LCM(12,18)=180), not scorer artifact — though the
   last-number rule is harsh on list/GCD formats (D4-4). Kill-band verdict:
   the planned 70–95% band FAILS on the ceiling side — 100% fail leaves
   n_pass=0 and the diff screen exits 3 (no contrast). Revise, do not
   proceed (D4-1).
4. Analyst capable, or noise with confidence: CAPABLE only with the D4-1
   contrast fix. At n=30 with ~5 passes, Welch t is weak by construction;
   the screen is honestly a nominator (top-100 |d| + univariate AUC>0.70
   with shuffle<0.60, positive-d only) and the PATCH gate (>=10pp probe
   exact-fail drop, p<0.05, shuffle<5pp) plus best-of-3 randoms are the
   arbiters. Same-layer pair existence is plausible from committed
   artifacts (mode-1 L13 hosted passers U239/U59/U523) but unproven until
   the native screen runs — pre-registration carries a NO-GO fallback (D4-3).
5. Holdout truly locked (who/when/how — not by promise): YES by mechanism.
   Freeze script (human-run) writes `.sealed/` (gitignored) + committed hash,
   asserts overlap 0 vs ALL prior ID spaces or exits 1, refuses re-freeze
   without `WSP4_ALLOW_REFREEZE=human`. Analyst CLIs assert probe-only
   (exit 2 + audit). Holdout scorer requires `WSP4_APPROVER=human`, once per
   tag, audit-logged. `payload_audit --since 0` violations=0. Freeze
   timestamp must precede edit timestamp or the run is void. No promises.
6. Sanity covers what the edit might break: ADEQUATE for pair-zero. 9-item
   battery (code/recall/comprehension) + frontier 10 exact (base 7/10, zero
   regressions allowed) + probe perplexity delta <10% triangulate fluency,
   factuality, and instruction-following; grammar collapse from zeroing
   trips frontier/sanity first. Mean fallback pre-registered (D4-1 keeps it).
7. Mode-1 freeze CLI gap (wrong assumption): `freeze_wsp_split.mjs` has NO
   `--check/--help` (exits non-zero with the re-freeze guard even for
   `--help`); only `--dry-run` verifies. `freeze_wsp2_split.mjs` HAS the
   contract (`--dry-run/--check/--help` never write, unknown exit 2).
   Mode-1 seal re-verified via `--dry-run` (overlap 0) + manual SHA256
   (`5A51CFB9...` matches committed hash, case-insensitive). New
   `freeze_wsp4_split.mjs` MUST implement the wsp2 contract (D4-2).

## Wrong assumptions and cheaper alternatives

- W1 (load-bearing): 10 hard templates yield 70–95% exact-fail WITH passes.
  Measured 100% fail / 0 passes. Fix D4-1, not vibes.
- W2: mode-1 freeze `--check` exists. It does not (see 7). Fix D4-2.
- W3: any layer will host 2 positive-d passers. Plausible, unproven. Fix D4-3.
- W4: last-number exact rule is fair on all 10 templates. Harsh on
  list/GCD/fraction formats. Fix D4-4 (boxing instruction + anchor formats).
- Cheaper alternatives rejected with reasons: reuse mode-1 probe (saw 9
  edits — fishing); loop-primary metric (proved inert, mode verdict);
  single-col again (exhausted, ADR-036); Qwen-0.5B now (download+pin risk
  before testing the cheapest 135M cell); lower bars (would price in the
  ~9pp noise the bars exist to exclude).

## Revisions D4-1–D4-4 (binding for Stage 3, nothing else changes)

- D4-1 (contrast): probe 30 = 25 hard (§2 templates re-rolled) + 5 EASY
  anchors (single-step, single-number-answer format base gets right, e.g.
  `What is 7 + 8? Show one step, then the final number only.` style, answers
  pinned at freeze). Kill rule becomes: exact-fail >= 70% AND n_pass >= 3 on
  the frozen probe (anchors guarantee the pass side). Holdout mirrors 40 =
  34 hard + 6 anchors, counted per category. Win bars, randoms (9001-9003),
  HF-native screen+trial, single human-gated scoring, seals all unchanged.
- D4-2 (freeze CLI): `freeze_wsp4_split.mjs` implements the wsp2 contract
  (`--dry-run/--check/--help` never write; unknown flags exit 2; re-freeze
  needs `WSP4_ALLOW_REFREEZE=human`; overlap 0 vs mode-1 + mode-2 +
  ModelDuck train/holdout or exit 1). Tests pin the contract.
- D4-3 (pair fallback): pre-registration names ONE same-layer top-2
  positive-d pair; fallback order fixed (next same-layer pair by rank);
  if NO layer hosts 2 passers, the loop is NO-GO (report, no fishing, no
  holdout spend).
- D4-4 (scorer fairness): hard templates keep the boxing instruction
  (`then the final number only`); anchors use single-number-answer format;
  fraction tolerance stays as committed. No threshold changes mid-loop.

## Exact commands run and results (Stage 2)

- `node scripts/freeze_wsp_split.mjs --dry-run` → probe=30+3cal+9san
  holdout=40 overlap=0. Manual SHA256 of `.sealed/wsp-holdout.ids.json`
  `5A51CFB9...` matches `data/wsp-holdout.sha256` (case-insensitive). Seal ok.
- `node scripts/freeze_wsp2_split.mjs --check` → probe=30+0cal+9san
  holdout=40 overlap=0 hash=ok. Seal ok.
- `node scripts/freeze_wsp_split.mjs --check` / `--help` → BOTH exit
  non-zero with the re-freeze guard (no --check/--help in mode-1 script).
  Documented limitation (see 7).
- `node --test tests/` → 72/72 pass (2026-11-07, pre-plan baseline).
- `python analysts/payload_audit.py --since 0` → violations=0.
- `python ../../scripts/check_secrets.py` → no credentials/high-entropy. OK.
- `eval/wsp_edit.py --dry-run` pair-zero spec (L13 down [239,59]) →
  validates (total_cols 2). Edit path ok.
- HF smoke (`from_pretrained` + 1 forward, no capture) → 134,515,008 params,
  30 layers, hidden (1,12,576). Hooks ok.
- GGUF reproducer (throwaway 10-item manifest, deleted after) →
  `{"n":10,"loops":3,"loop_rate":30.0,"exact":0,"exact_n":10,
  "exact_rate":0.0}`. Per-item all exact=False, loops on m4-03/m4-05/m4-08.
  Failure real; contrast missing (D4-1).
- Detector unit gates (in-suite, green): textbook repeat flagged, clean math
  not flagged; degenerate copy flagged, clean repeat not flagged.

## Stage 2 verdict

REVISED plan (D4-1–D4-4) is verifiable with existing tooling: seals intact,
hooks proven, edit path validates, failure real, analysts fenced, sanity
adequate, win bars unchanged. No analysis runs, no edits, no freeze, no
holdout access in this stage. Stage 3 implements exactly D4-1–D4-4, nothing
more — presented here before any implementation.
