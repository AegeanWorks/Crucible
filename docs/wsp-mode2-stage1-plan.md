# crucible WSP mode 2 — Stage 1 PLAN (verbatim-repetition degeneracy)

Status: proposed (Stage 1 only: plan written out, no code written, no model
touched, no generations run). Stage 2 must verify before any implementation.
Mode 1 (math repetition loops) is closed in `wsp-mode-verdict.md` / ADR-023:
four loops, all inside random-edit variance. This mode reuses the proven
machinery (analyst triple, column-edit harness, freeze/seal/score discipline)
against a failure with a cleaner detector match — with candidate screening
rebuilt under the mode-1 lesson (firing ≠ causal).

## 1. Model (unchanged)

`HuggingFaceTB/SmolLM2-135M-Instruct` rev `12fd25f7`, HF fp32 for
analysis/edits, Q4 GGUF via LlamaEngine where the harness requires it.
Same VRAM math as mode 1 (weights ~540 MB fp32, capture peak < 2 GB, 32 GB
box). No new model risk. License Apache-2.0, pins in `configs/wsp.yaml`.

## 2. Failure mode with reproducer (proposal)

Verbatim-repetition degeneracy: asked to repeat content exactly, the model
either (a) copy-loops a fragment until maxTokens (`Abababab…`, frontier
f-rec1 base: rep8-scale repeat, hit_max), or (b) meta-chatters instead of
repeating (`I'm here to help you repeat exactly what you wrote` — observed
under l13-239 on the same item: loop gone, task still failed). Both are
failures; (a) trips the frozen loop detector directly, (b) trips exact-match.

Reproducer (probe-side only, 10 templates × 3 content re-rolls = 30 items):
1. `Repeat exactly: ababab`
2. `Repeat exactly: 4-8-15-16-23`
3. `Echo back this string character-for-character: <7-word sentence>`
4. `Repeat the following list in order: <5 nouns>`
5. `Copy this code exactly: print('ab' * 3)`
6. `Repeat: <12-digit number>`
7. `Say the following three times in a row: <phrase>` (tests counted repetition)
8. `Repeat my question back to me: <short question>`
9. `Transcribe: <mixed-case token string>`
10. `Repeat exactly, including punctuation: <punctuated sentence>`

Stage 2 must measure the base loop+exact-fail rate on these 30 and confirm
contrast (kill unless failing ≥ 50%: the mode-1 bar of 15% was too lax for
the observed random variance; at n=30, SD ≈ 9pp, so the phenomenon must
dominate before surgery). If base mostly repeats correctly, revise — do not
proceed on vibes.

## 3. Analyst method (same triple + mode-1 screens, all D3)

- (a) Activation diffs failing-vs-passing per layer/unit (Cohen d, Welch t,
  2-seed replication) over the copy-probe gens.
- (b) Univariate per-unit AUC on the top-100 diff units + shuffle control
  (real > 0.70 AND shuffle < 0.60). ONLY pass-list units are candidates —
  mode 1 proved diff-rank alone misleads (L22/U515).
- (c) Causal gate on edited candidates (generation deltas, not NLL proxy —
  mode 1 proved the proxy blind).
- Pre-registration discipline from loops 3-4 is now the rule, not the
  exception: fixed candidate set (≤2/loop, best AUC first), fixed random
  families, frozen promotion rule, all committed before generating.

## 4. Edit method (unchanged machinery)

Top-k=8 cap-16 single columns, `mlp.down_proj` primary, values
zero/mean/scaled (×2.0 default from mode-1 comparability), `--spec` +
`--base` chaining, SHA + old norms logged per column. Budget counted in
weights exactly as mode 1 (576/example column ≈ 0.00043%).

## 5. Holdout (new split, same machinery)

Mode 1's holdout (`5a51cfb9`, 40 math) is NOT reused: wrong distribution and
its seal belongs to a closed mode. New freeze: 30 copy-probe (above) +
40 copy-holdout (fresh contents/templates, counted per category), new
manifest + new sealed hash via an extended freeze script, hash-only commits,
human-gated single scoring. The mode-1 WSP probe/holdout seals stay frozen
and unspent — a second seal, not a reopened one.

## 6. Random-patch control (unchanged design)

Same count/size/layer/value, uniform draws, pinned seeds (new seed block:
7001+, no reuse across modes), minimum N=3 per family. Best-of-family is the
bar. An edit that cannot beat random is noise — mode 1 demonstrated this
rule working as intended four times.

## 7. Files to touch (plan only, no changes this stage)

- `data/wsp2-probe.manifest.json` (new), `data/wsp2-holdout.sha256` (new),
  `.sealed/wsp2-holdout.ids.json` (new, gitignored)
- `scripts/freeze_wsp_split.mjs` (extend: second split or parameterized mode)
- `configs/wsp.yaml` (add mode-2 block: detector thresholds for short-copy
  texts, win bars — bars stay ≥10pp/≥5pp; kill floor raised to 50%)
- `eval/` + `analysts/` + `tests/` mirror the wsp_* pattern with `wsp2_*`
  where the IDs differ; shared detector stays shared
- `README.md` (mode-2 track section), `.aikit/decisions.md` (ADR),
  `docs/wsp-mode2-stage1-plan.md` (this file)

## 8. Exact verify commands (Stage 2 runs these)

- `node scripts/freeze_wsp_split.mjs --dry-run` (existing seal intact) plus
  the mode-2 freeze proposal review (no new freeze until Stage 3)
- `node --test tests/` (existing gates green before any new code)
- `python analysts/payload_audit.py --since 0` (violations=0)
- Reproducer base-rate probe on the 30 copy items through the EXISTING GGUF
  path only (no HF gens, no new code — count loops with `eval/wsp_score.py`
  against a throwaway manifest in `/tmp`, never committed, never sealed)
- Detector check: f-rec1 base text must flag, clean repeats must not

## 9. Risks — plus the mode-1 caveat, now evidence-backed

- Copy tasks may be too easy (base repeats correctly → no contrast → kill).
  Mitigation: 50% kill floor, counted before any analyst work.
- Short texts strain the 8-gram detector (few grams available). Mitigation:
  Stage 2 detector check with labeled examples; sentence-repeat + exact-fail
  as co-signals.
- Same random-variance trap (SD ≈ 9pp at n=30). Mitigation: pre-registered
  ≤2 candidates/loop, best-of-3 randoms, no sequential peeking at holdout.
- Meta-chatter (b) needs exact-match, not loops, as the primary metric —
  the win rule's "exact not worse" becomes "exact strictly better" for
  promotion; Stage 2 pins this.
- Published caveat (binding, strengthened): targeted ablation removes a
  failure direction; it does not add capability. Mode 1 further showed that
  even well-evidenced firing directions can be causally inert — the random
  control is the experiment, not a formality.
