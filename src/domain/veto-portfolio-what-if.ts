export interface WhatIfPosition {
  instrumentId: string;
  baseUsd: number;
  proposedUsd: number;
  shockPct: number;
}

function measure(positions: readonly WhatIfPosition[], amount: "baseUsd" | "proposedUsd") {
  const total = positions.reduce((sum, position) => sum + position[amount], 0);
  if (!Number.isFinite(total) || total <= 0) return null;
  const weights = positions.map(position => position[amount] / total * 100);
  const impact = positions.map(position => position[amount] * (position.shockPct / 100));
  const pnl = impact.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(pnl) || !Number.isFinite(total + pnl)) return null;
  return {
    total, weights, impact, pnl, stressedTotal: total + pnl,
    returnPct: pnl / total * 100,
    largestWeightPct: Math.max(...weights),
  };
}

export function portfolioWhatIf(positions: readonly WhatIfPosition[]) {
  const ids = new Set<string>();
  if (!positions.length || positions.length > 30) return null;
  for (const row of positions) {
    if (!row.instrumentId || ids.has(row.instrumentId)
      || ![row.baseUsd, row.proposedUsd, row.shockPct].every(Number.isFinite)
      || row.baseUsd < 0 || row.proposedUsd < 0
      || row.shockPct < -100) return null;
    ids.add(row.instrumentId);
  }
  return { base: measure(positions, "baseUsd"), proposed: measure(positions, "proposedUsd") };
}
