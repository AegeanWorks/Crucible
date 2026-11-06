// WSP improvement verdict: pure decision logic, no model, no I/O.
// Mirrors configs/wsp.yaml win rule; thresholds passed in (tests assert parity
// with the committed config so the rule cannot drift silently).
// Returns { status, reasons[] } with status one of WIN | NOISE | DAMAGE | REJECT.
export function verdict(r, t) {
  const reasons = [];
  const loopCut = r.baseLoop - r.editLoop;
  const bestRand = Math.min(...r.randLoops);
  const randCut = bestRand - r.editLoop;
  if (r.exactEdit < r.exactBase) {
    reasons.push(`correctness regressed ${r.exactBase}% -> ${r.exactEdit}%`);
    return { status: "REJECT", reasons };
  }
  if (r.sanityDrop > t.sanityDropPp) {
    reasons.push(`sanity dropped ${r.sanityDrop}pp > ${t.sanityDropPp}pp cap`);
    return { status: "DAMAGE", reasons };
  }
  if (loopCut < t.vsBasePp) reasons.push(`vs-base cut ${loopCut.toFixed(1)}pp < ${t.vsBasePp}pp`);
  if (randCut < t.vsBestRandomPp) reasons.push(`vs-best-random cut ${randCut.toFixed(1)}pp < ${t.vsBestRandomPp}pp`);
  if (reasons.length === 0) {
    reasons.push(`cut ${loopCut.toFixed(1)}pp vs base, ${randCut.toFixed(1)}pp vs best random; correctness held; sanity ok`);
    return { status: "WIN", reasons };
  }
  return { status: "NOISE", reasons };
}

export const RECORDED = {
  // hf-full probe, 30 math, greedy-256 (this session, committed runs are gitignored; numbers kept for audit)
  baseLoop: 60.0, editedLoop: 56.7, randLoops: [66.7, 63.3, 63.3],
  lateMeanLoop: 53.3, lateRandLoop: 56.7,
};
