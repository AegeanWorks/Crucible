// Dual-rule grader audit, placeholder guard and collapse gate (IDEA-1411, IDEA-1409, IDEA-1557).
// Pure helpers imported by eval/score_train.mjs; unit-tested in tests/guards.test.mjs.
// Rule A (strict): every check passes. Rule B (fallback): majority of checks pass
// with something readable (unreadable responses never pass B). The scorer keeps
// rule A as the published rate and records rule B plus agreement as audit columns.
export function strictPass(ev) {
  return Number(ev?.passed ?? 0) === Number(ev?.total ?? 0) && Number(ev?.total ?? 0) > 0;
}

export function fallbackPass(ev) {
  const passed = Number(ev?.passed ?? 0);
  const total = Number(ev?.total ?? 0);
  if (total <= 0 || ev?.unreadable) return false;
  return passed * 2 >= total;
}

// Solver-like-behavior guard: responses that pass while carrying template filler
// (IDEA-1409). Patterns are intentionally narrow to avoid flagging real code.
const PLACEHOLDER_RES = [
  /TODO|FIXME|XXX/i,
  /\.\.\./,
  /_{3,}/,
  /your code here/i,
  /placeholder/i,
  /^\s*pass\s*$/m,
  /\[\s*(code|solution|answer)[^\]]*\]/i,
];
export function scanPlaceholders(text) {
  const hits = [];
  for (const re of PLACEHOLDER_RES) {
    if (re.test(String(text ?? ""))) hits.push(re.source.slice(0, 32));
  }
  return hits;
}

// Collapse gate (IDEA-1557): a win is damage when the strict rate is propped up
// by parse-fragile items (large A/B gap) or template filler. Returns a verdict
// object; the scorer records it but never fails the run (measurement stays
// fail-open, the gate output is the audit).
export function collapseVerdict({ rate, fallbackRate, agreementRate, placeholderPassed }) {
  const reasons = [];
  if (Number(fallbackRate ?? 0) - Number(rate ?? 0) > 20) {
    reasons.push(`parse-fragile: fallback ${fallbackRate} exceeds strict ${rate} by >20pp`);
  }
  if ((placeholderPassed ?? []).length > 0) {
    reasons.push(`template-win: ${placeholderPassed.length} strict-passed items carry placeholder filler`);
  }
  if (Number(agreementRate ?? 100) < 80) {
    reasons.push(`dual-rule disagreement: agreement ${agreementRate}% below 80%`);
  }
  return { gate: reasons.length ? "review" : "pass", reasons };
}
