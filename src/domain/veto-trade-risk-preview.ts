/**
 * Anonymous, deterministic PRE-TRADE MATH ONLY.
 * No quote feeds, recommendations, account access, exchange API, order write,
 * approval/admission or portfolio data. Inputs are supplied by the caller.
 */
export type TradePreviewInput = {
  side: "LONG" | "SHORT";
  entry: number;
  stop: number;
  target?: number;
  positionUsd: number; // NOTIONAL, not margin or number of coins
  accountEquityUsd?: number;
  leverage?: number;
  maxAccountRiskPct?: number;
};
const inRange = (v: unknown, low: number, high: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= low && v <= high;
const round = (x: number, digits = 4) => Number(x.toFixed(digits));
const KEYS = new Set(["side", "entry", "stop", "target", "positionUsd", "accountEquityUsd", "leverage", "maxAccountRiskPct"]);

export function tradeRiskPreview(value: unknown) {
  if (typeof value !== "object" || !value || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some((key) => !KEYS.has(key))) return null;
  const {side, entry, stop, target, positionUsd, accountEquityUsd, leverage, maxAccountRiskPct} = row;
  if ((side !== "LONG" && side !== "SHORT") ||
      !inRange(entry, 0.000000001, 1_000_000_000) ||
      !inRange(stop, 0.000000001, 1_000_000_000) ||
      !inRange(positionUsd, 0.01, 1_000_000_000) ||
      (side === "LONG" ? stop >= entry : stop <= entry) ||
      (target !== undefined && (!inRange(target, 0.000000001, 1_000_000_000) ||
        (side === "LONG" ? target <= entry : target >= entry))) ||
      (accountEquityUsd !== undefined && !inRange(accountEquityUsd, 0.01, 1_000_000_000)) ||
      (leverage !== undefined && !inRange(leverage, 1, 125)) ||
      (maxAccountRiskPct !== undefined && (!inRange(maxAccountRiskPct, 0.01, 100) || accountEquityUsd === undefined))) {
    return null;
  }
  const entryPrice = entry as number, stopPrice = stop as number, notionalUsd = positionUsd as number;
  // Linear instrument illustration only; not valid as an inverse-contract liquidation calculator.
  const stopMovePct = Math.abs(entryPrice - stopPrice) / entryPrice * 100;
  const estimatedLossUsd = notionalUsd * stopMovePct / 100;
  const targetMovePct = typeof target === "number" ? Math.abs(target - entryPrice) / entryPrice * 100 : null;
  const accountRiskPct = typeof accountEquityUsd === "number" ? estimatedLossUsd / accountEquityUsd * 100 : null;
  const limitExceeded = accountRiskPct !== null && typeof maxAccountRiskPct === "number" && accountRiskPct > maxAccountRiskPct;
  const insufficientMargin = typeof accountEquityUsd === "number" && typeof leverage === "number" &&
    notionalUsd / leverage > accountEquityUsd;
  const warnings = [
    "HYPOTHETICAL_LINEAR_POSITION_ONLY",
    "EXCLUDES_FEES_FUNDING_SLIPPAGE_GAPS_AND_LIQUIDATION_RULES",
    "NOT_EXCHANGE_EXECUTION_OR_MARKET_ADMISSION",
  ];
  if (limitExceeded) warnings.push("STATED_ACCOUNT_RISK_LIMIT_EXCEEDED");
  if (insufficientMargin) warnings.push("ESTIMATED_MARGIN_EXCEEDS_STATED_EQUITY");
  if (typeof leverage === "number" && leverage >= 10) warnings.push("HIGH_LEVERAGE_REQUIRES_ADDITIONAL_REVIEW");
  if (accountRiskPct === null) warnings.push("ACCOUNT_EQUITY_NOT_PROVIDED");
  if (typeof maxAccountRiskPct !== "number") warnings.push("ACCOUNT_RISK_LIMIT_NOT_PROVIDED");
  return {
    kind: "VETO_DETERMINISTIC_TRADE_RISK_PREVIEW",
    dataSource: "USER_PROVIDED_VALUES_ONLY",
    isLive: false,
    authorizesTrade: false,
    execution: "DISABLED",
    assessment: limitExceeded || insufficientMargin ? "REVIEW_RISK_LIMIT_OR_MARGIN" : "REVIEW_REQUIRED",
    inputs: {side, entry: entryPrice, stop: stopPrice, target: target ?? null, positionUsd: notionalUsd,
      accountEquityUsd: accountEquityUsd ?? null, leverage: leverage ?? null, maxAccountRiskPct: maxAccountRiskPct ?? null},
    stopDistancePct: round(stopMovePct),
    estimatedStopLossUsd: round(estimatedLossUsd, 2),
    potentialTargetProfitUsd: targetMovePct === null ? null : round(notionalUsd * targetMovePct / 100, 2),
    riskRewardRatio: targetMovePct === null || stopMovePct === 0 ? null : round(targetMovePct / stopMovePct, 3),
    accountRiskPct: accountRiskPct === null ? null : round(accountRiskPct),
    estimatedInitialMarginUsd: typeof leverage === "number" ? round(notionalUsd / leverage, 2) : null,
    liquidationPrice: null,
    warnings,
    nextStep: "Confirm live source data, venue-specific contract terms, risk policy and execution costs independently before any real trade.",
  };
}
