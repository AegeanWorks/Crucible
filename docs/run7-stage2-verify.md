# crucible run-7 — Stage 2 VERIFY (skill curriculum, v6)

Status: verified with D13, then Stage 3.

## Re-read findings

- v6 freeze: 20 fresh short code items, all references pass
  `evaluateResponse`, pin6 `crucible-grader-v6`; no v6 ID/prompt overlap with
  train2/corpus/suite (frozen audit).
- v6 base Qwen0.5B: **10/20 (50%), check 65%, q/sec 1.891, q/GB 54.00**.
- Base train2: **37/76 (48.7%), check 63.1%**.
- Synthetic corpus: 200 rows (8 families × 25), all references verified by
  `evaluateResponse`; counts: suffix 25, rle-encode 25, rle-decode 25,
  count-initial 25, initial-words 25, sentence-case 25, factor-sum 25,
  factor-count 25. Combined 276 rows (76 real + 200 synthetic), sha
  `71e00dee986b912e...`; manifest `data/skill-corpus.manifest.json`.
- No v6 item is in the synthetic corpus; the generator uses new names and
  random instances.
- Budget: measured 30.4 s/step, 3.33 GB RSS at micro 2×512. One epoch =
  138 steps ≈ 70 min; two seeds ≈140 min; cap 3 h.
- API train2-only; v6 outside the allowlist. No external calls.

## Wrong assumptions / cheaper alternatives

| Assumption | Reality | Correction |
|---|---|---|
| v5 failure families are learnable by more teacher SFT | v5/run6 adapter lost one item | target synthetic curriculum (D13) |
| 200 synthetic rows need many epochs | base loss is already low; one epoch is 70 min | 1 epoch, lr 5e-5 |
| Synthetic rows could overlap v6 | generator uses new names/cases; v6 frozen first | assert no v6 IDs/prompts in corpus |
| A code check gain is enough | requirement is code item + q/sec + q/GB | require all three; else no claim |
| 0.5B per-GB vs 135M | 0.926 GB vs 0.252 GB | claim only vs same 0.5B base |

Cheaper alternatives rejected: retrain 135M (already failed v3/v4), skip
synthetic data (run6 negative), score multiple candidates on v6 (one-shot).

## D13 binding

Train run7 on the 276-row combined corpus with Qwen0.5B, LoRA r16 qkvo, fp32,
completion-only ChatML, micro 2×512, 1 epoch (138 steps), lr 5e-5, seed
`20261112`; if it beats train2 (37/76), train `20261113` and select on train2.
Score the selected candidate once on v6. Require code item gain and quality/sec
+ per-GB improvement; otherwise no claim.

## Verdict

VERIFIED with D13. Stage 3 may train, score train2, run the triple, and spend
v6 once for the selected candidate.
