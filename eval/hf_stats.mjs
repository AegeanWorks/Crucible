/** Quality-normalized efficiency for HF generations. Rate is percentage points. */
export function qualityStats({ rate, tokPerSec, modelGB }) {
  const okRate = Number.isFinite(rate) ? rate : null;
  const okTok = Number.isFinite(tokPerSec) && tokPerSec > 0 ? tokPerSec : null;
  const okGB = Number.isFinite(modelGB) && modelGB > 0 ? modelGB : null;
  return {
    qualityPerSec: okRate !== null && okTok !== null ? Number((okRate / okTok).toFixed(3)) : null,
    qualityPerGB: okRate !== null && okGB !== null ? Number((okRate / okGB).toFixed(2)) : null,
  };
}
