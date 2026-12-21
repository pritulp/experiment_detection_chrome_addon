// Evidence scoring → signal bars.

const WEIGHT = { strong: 3, medium: 1.5, weak: 0.5 };
const ASSIGNED_EXPERIMENT_BONUS = 1;

/** Sum of distinct signal kinds, each at its strongest weight, plus a bonus for a concrete assignment. */
export function scoreSignals(signals, hasAssignedExperiment) {
  const best = new Map();
  for (const s of signals || []) {
    const w = WEIGHT[s.strength] || 0;
    if (w > (best.get(s.kind) || 0)) best.set(s.kind, w);
  }
  let score = 0;
  for (const w of best.values()) score += w;
  if (hasAssignedExperiment && score > 0) score += ASSIGNED_EXPERIMENT_BONUS;
  return score;
}

export function barsFor(score) {
  if (score >= 6) return 5;
  if (score >= 4.5) return 4;
  if (score >= 3) return 3;
  if (score >= 1.5) return 2;
  if (score > 0) return 1;
  return 0;
}

export function labelFor(bars) {
  if (bars >= 4) return 'Strong evidence';
  if (bars === 3) return 'Good evidence';
  if (bars === 2) return 'Some evidence';
  if (bars === 1) return 'Weak signal';
  return '';
}

/** May this platform appear in the hero? */
export function passesGate(c) {
  if (!c || c.bars < 2) return false;
  if (c.kind === 'inhouse') return (c.signals || []).some((s) => s.strength === 'strong');
  return true;
}
