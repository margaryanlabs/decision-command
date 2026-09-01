export function decisionImpactFromWatch(eventCode: string, rawDelta: number) {
  const code = eventCode.toUpperCase();
  // Penalty families move opposite to directional-support families: rising
  // liquidity/event risk hurts the thesis, while easing risk helps it.
  if (code === "LIQUIDITY_RISK_RISING" || code === "EVENT_RISK_RISING") return -Math.abs(rawDelta);
  if (code === "LIQUIDITY_RISK_EASING" || code === "EVENT_RISK_EASING") return Math.abs(rawDelta);
  return rawDelta;
}
