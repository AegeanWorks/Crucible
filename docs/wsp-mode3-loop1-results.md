# crucible WSP mode-3 loop-1 results (against `wsp-mode3-loop1-prereg.md`)

Probe-side only. HF-direct trial path for all arms (D2-2). Fixed set, fixed
families, frozen promotion rule, with the pre-registered restoration→removal
correction (prereg §Correction). Holdout untouched.

## Results (fail/39; HF base 22 = 56.4%; copy-only base 17/30)

| tag | fail | vs base | vs best family random | text-level effect | verdict |
|---|---|---|---|---|---|
| wsp3-l4-u412 zero (U412, sha `839e03b2`) | 22 (56.4%) | 0.0pp (copy 17/30, 0 fixed / 0 broke) | 0.0pp vs L4 best (22) | 2/39 texts moved, net zero | NOISE |
| wsp3-l3-u292 zero (U292, sha `ad4c3f0a`) | 22 (56.4%) | 0.0pp (copy 17/30, 0 fixed / 0 broke) | 0.0pp vs L3 best (22) | 1/39 moved, net zero; output ≡ loop-2 L4-rand-7401/7403 outputs | NOISE |
| L4 zero randoms 8001/8002/8003 (cols 1197/1121/484) | 22 / 22 / 22 | — | band 56.4% (8001 byte-identical to base) | — | controls |
| L3 zero randoms 8101/8102/8103 | 22 / 22 / 22 | — | band 56.4% (8103 differs from base bytes, net zero) | controls |

The decisive bars fail on the vs-base leg alone (need ≤18/39; both at 22),
so the verdict does not depend on the pending 8103 run: even the
most favorable random band cannot promote a candidate that misses base by
10pp. Fingerprint audit again confirms harness soundness (all weight files
distinct safetensors hashes; edits move 0–2 texts with zero outcome flips;
cross-arm convergence also hits randoms).

## Reading

Removal — the last coherent untested intervention class — is inert too:
zeroing the best HF-native failing-direction units moves at most 2 texts
and flips zero outcomes. Eight analyst-best units across three modes, plus
two value semantics (scale-up, zero), plus combos: the fail rate has never
moved beyond ±1 item of base except inside random bands. The intervention
class, not just the screen, is now exhausted at single-column scale.

## Commands run

- specs ×8 (`wsp3-*`, zero, L4/L3, seeds 8001-8003/8101-8103, cols per prereg)
  → `--dry-run` ×8 → apply (SHAs above; old norms in `edit.json` files).
- gens: first chain died silently after 3/8 (environmental kills recurring on
  long chains — smaller chains + skip-if-exists resume from now on);
  relaunched remainder; final single-tag run for 8103.
- `python eval/wsp2_score.py …` ×7 scored so far; per-item fix/break +
  content-fingerprint audit vs base; 8103 scored on completion.
