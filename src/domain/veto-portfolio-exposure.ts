/** Descriptive concentration and explicit stress attribution, not covariance risk. */
export function summarizeScenarioExposure(weightsPct: readonly number[], impactsUsd: readonly number[]) {
  if (!Array.isArray(weightsPct) || !Array.isArray(impactsUsd) || !weightsPct.length ||
      weightsPct.length > 30 || weightsPct.length !== impactsUsd.length ||
      weightsPct.some(w => !Number.isFinite(w) || w < 0 || w > 100) ||
      impactsUsd.some((v,i) => !Number.isFinite(v) || (weightsPct[i] === 0 && v !== 0))) return null;
  const sum = weightsPct.reduce((a,b) => a+b,0);
  if (Math.abs(sum-100) > 1e-8) return null;
  const weights = weightsPct.filter(w => w > 0).sort((a,b) => b-a);
  const hhi = weights.reduce((a,w) => a+(w/sum)**2,0);
  const losses = impactsUsd.map(v => Math.max(0,-v));
  const grossLossUsd = losses.reduce((a,b) => a+b,0);
  const grossGainUsd = impactsUsd.reduce((a,v) => a+Math.max(0,v),0);
  if (![hhi,grossLossUsd,grossGainUsd].every(Number.isFinite) || hhi <= 0) return null;
  return {
    basis: "RECONCILED_SCENARIO_POSITIONS" as const,
    positivePositionCount: weights.length,
    topThreeWeightPct: weights.slice(0,3).reduce((a,b) => a+b,0),
    hhi, effectivePositionCount: 1/hhi,
    grossLossUsd, grossGainUsd,
    largestLossSharePct: grossLossUsd > 0 ? Math.max(...losses)/grossLossUsd*100 : null,
    covarianceRiskAttribution: false as const,
  };
}
