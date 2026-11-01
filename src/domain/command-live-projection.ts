/**
 * VETO COMMAND read-only market and risk presentation.
 * Quote freshness is independent of the much stricter trading-admission gate.
 * Never infer a quote from stored data and never compute a trade instruction.
 */
export type CommandSourceQuote = {
  state: "LIVE" | "UNAVAILABLE";
  price: number | null;
  change24h: number | null;
  observedAt: number | null;
};
type SnapshotQuote = {
  priceState: string;
  price: number | null;
  change24h: number | null;
  priceUpdatedAt: number | null;
};
export function commandSourceQuote(snapshot: SnapshotQuote, now: number): CommandSourceQuote {
  const observedAt = snapshot.priceUpdatedAt;
  const goodClock = typeof observedAt === "number" && Number.isFinite(observedAt) &&
    Number.isFinite(now) && observedAt > 0 && observedAt <= now + 1_000 && now - observedAt <= 15_000;
  const goodPrice = typeof snapshot.price === "number" && Number.isFinite(snapshot.price) && snapshot.price > 0;
  if (!goodClock || !goodPrice || snapshot.priceState !== "LIVE")
    return { state: "UNAVAILABLE", price: null, change24h: null, observedAt: null };
  const change = typeof snapshot.change24h === "number" && Number.isFinite(snapshot.change24h) &&
    snapshot.change24h >= -100 ? snapshot.change24h : null;
  return { state: "LIVE", price: snapshot.price, change24h: change, observedAt };
}
export type CommandRiskMeasure = { key: string; value: number; labelRu: string; labelEn: string };
type SafetyEvidence = {
  integrity_risk?: unknown; liquidity_risk?: unknown; crowding_risk?: unknown;
  liquidation_risk?: unknown; volatility_risk?: unknown; flow_risk?: unknown;
  venue_risk?: unknown;
};
const RISK_ROWS = [
  ["liquidity_risk", "Ликвидность", "Liquidity"],
  ["volatility_risk", "Волатильность", "Volatility"],
  ["crowding_risk", "Перегруженность позиций", "Crowding"],
  ["liquidation_risk", "Ликвидации", "Liquidations"],
  ["venue_risk", "Биржевой риск", "Venue risk"],
  ["flow_risk", "Поток ордеров", "Order flow"],
  ["integrity_risk", "Качество данных", "Evidence integrity"],
] as const;
export function commandRiskMeasures(evidence: SafetyEvidence | null, trusted: boolean): CommandRiskMeasure[] {
  if (!trusted || !evidence) return [];
  return RISK_ROWS.flatMap(([key, labelRu, labelEn]) => {
    const raw = evidence[key];
    return typeof raw === "number" && Number.isFinite(raw) && raw >= 0 && raw <= 100
      ? [{ key, labelRu, labelEn, value: raw }] : [];
  });
}
export type CommandEdge = { netBps: number; requiredBps: number; surplusBps: number };
export function commandAdmissionEdge(
  admission: { net_edge_bps?: unknown; required_edge_bps?: unknown } | null, trusted: boolean,
): CommandEdge | null {
  if (!trusted || !admission) return null;
  const net = admission.net_edge_bps, required = admission.required_edge_bps;
  if (typeof net !== "number" || !Number.isFinite(net) ||
      typeof required !== "number" || !Number.isFinite(required) || required < 0) return null;
  return { netBps: net, requiredBps: required, surplusBps: net - required };
}
