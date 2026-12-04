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
  estimatedRoundTripCostPct?: number; // user's assumed total entry+exit costs, not a live venue quote
};
const inRange = (v: unknown, low: number, high: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= low && v <= high;
const round = (x: number, digits = 4) => Number(x.toFixed(digits));
const KEYS = new Set(["side", "entry", "stop", "target", "positionUsd", "accountEquityUsd", "leverage", "maxAccountRiskPct", "estimatedRoundTripCostPct"]);

export function tradeRiskPreview(value: unknown) {
  if (typeof value !== "object" || !value || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some((key) => !KEYS.has(key))) return null;
  const {side, entry, stop, target, positionUsd, accountEquityUsd, leverage, maxAccountRiskPct, estimatedRoundTripCostPct} = row;
  if ((side !== "LONG" && side !== "SHORT") ||
      !inRange(entry, 0.000000001, 1_000_000_000) ||
      !inRange(stop, 0.000000001, 1_000_000_000) ||
      !inRange(positionUsd, 0.01, 1_000_000_000) ||
      (side === "LONG" ? stop >= entry : stop <= entry) ||
      (target !== undefined && (!inRange(target, 0.000000001, 1_000_000_000) ||
        (side === "LONG" ? target <= entry : target >= entry))) ||
      (accountEquityUsd !== undefined && !inRange(accountEquityUsd, 0.01, 1_000_000_000)) ||
      (leverage !== undefined && !inRange(leverage, 1, 125)) ||
      (maxAccountRiskPct !== undefined && (!inRange(maxAccountRiskPct, 0.01, 100) || accountEquityUsd === undefined)) ||
      (estimatedRoundTripCostPct !== undefined && !inRange(estimatedRoundTripCostPct, 0, 20))) {
    return null;
  }
  const entryPrice = entry as number, stopPrice = stop as number, notionalUsd = positionUsd as number;
  // Linear instrument illustration only; not valid as an inverse-contract liquidation calculator.
  const stopMovePct = Math.abs(entryPrice - stopPrice) / entryPrice * 100;
  const estimatedLossUsd = notionalUsd * stopMovePct / 100;
  const targetMovePct = typeof target === "number" ? Math.abs(target - entryPrice) / entryPrice * 100 : null;
  const accountRiskPct = typeof accountEquityUsd === "number" ? estimatedLossUsd / accountEquityUsd * 100 : null;
  const costUsd = typeof estimatedRoundTripCostPct === "number" ? notionalUsd * estimatedRoundTripCostPct / 100 : null;
  const totalLossUsd = costUsd === null ? null : estimatedLossUsd + costUsd;
  const riskIncludingCostsPct = totalLossUsd === null || typeof accountEquityUsd !== "number" ? null : totalLossUsd / accountEquityUsd * 100;
  const grossTargetProfitUsd = targetMovePct === null ? null : notionalUsd * targetMovePct / 100;
  const netTargetProfitUsd = grossTargetProfitUsd === null || costUsd === null ? null : grossTargetProfitUsd - costUsd;
  // Keep the policy value unrounded. The public display ratio remains rounded.
  const netRatio = netTargetProfitUsd === null || totalLossUsd === null || totalLossUsd === 0 ? null : netTargetProfitUsd / totalLossUsd;
  const limitExceeded = typeof maxAccountRiskPct === "number" && (riskIncludingCostsPct ?? accountRiskPct ?? 0) > maxAccountRiskPct;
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
  if (costUsd === null) warnings.push("ROUND_TRIP_COST_ASSUMPTION_NOT_PROVIDED");
  else warnings.push("ROUND_TRIP_COST_IS_USER_ASSUMPTION_NOT_VENUE_QUOTE");
  if (netTargetProfitUsd !== null && netTargetProfitUsd <= 0) warnings.push("TARGET_PROFIT_NONPOSITIVE_AFTER_ASSUMED_COSTS");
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
      accountEquityUsd: accountEquityUsd ?? null, leverage: leverage ?? null, maxAccountRiskPct: maxAccountRiskPct ?? null,
      estimatedRoundTripCostPct: estimatedRoundTripCostPct ?? null},
    stopDistancePct: round(stopMovePct),
    estimatedStopLossUsd: round(estimatedLossUsd, 2),
    estimatedRoundTripCostUsd: costUsd === null ? null : round(costUsd,2),
    estimatedTotalLossUsd: totalLossUsd === null ? null : round(totalLossUsd,2),
    potentialTargetProfitUsd: targetMovePct === null ? null : round(notionalUsd * targetMovePct / 100, 2),
    riskRewardRatio: targetMovePct === null || stopMovePct === 0 ? null : round(targetMovePct / stopMovePct, 3),
    estimatedNetTargetProfitUsd: netTargetProfitUsd === null ? null : round(netTargetProfitUsd,2),
    netRiskRewardRatio: netRatio === null ? null : round(netRatio,3),
    netRiskRewardRatioUnrounded: netRatio,
    accountRiskPct: accountRiskPct === null ? null : round(accountRiskPct),
    accountRiskIncludingCostsPct: riskIncludingCostsPct === null ? null : round(riskIncludingCostsPct),
    estimatedInitialMarginUsd: typeof leverage === "number" ? round(notionalUsd / leverage, 2) : null,
    liquidationPrice: null,
    warnings,
    nextStep: "Confirm live source data, venue-specific contract terms, risk policy and execution costs independently before any real trade.",
  };
}


/**
 * Reverse planning from a caller-defined risk budget.
 * Illustrative maximum NOTIONAL; includes costs only when supplied.
 * Account risk budget and observed stop distances are not trade authorization.
 */
export function tradeRiskBudgetPreview(value:unknown) {
  if (typeof value!=="object" || value===null || Array.isArray(value)) return null;
  const row=value as Record<string,unknown>;
  const allowed=new Set(["side","entry","stop","accountEquityUsd","riskBudgetPct","maxNotionalUsd","estimatedRoundTripCostPct"]);
  if (Object.keys(row).some(k=>!allowed.has(k))) return null;
  const {side,entry,stop,accountEquityUsd,riskBudgetPct,maxNotionalUsd,estimatedRoundTripCostPct}=row;
  if ((side!=="LONG"&&side!=="SHORT")||
    !inRange(entry,0.000000001,1000000000) || !inRange(stop,0.000000001,1000000000)||
    (side==="LONG"?stop>=entry:stop<=entry)||
    !inRange(accountEquityUsd,0.01,1000000000) ||
    !inRange(riskBudgetPct,0.01,100) ||
    (maxNotionalUsd!==undefined && !inRange(maxNotionalUsd,0.01,1000000000)) ||
    (estimatedRoundTripCostPct!==undefined && !inRange(estimatedRoundTripCostPct,0,20))) return null;
  const move=Math.abs((entry as number)-(stop as number))/(entry as number);
  const riskUsd=(accountEquityUsd as number)*(riskBudgetPct as number)/100;
  const costs=typeof estimatedRoundTripCostPct==="number"?estimatedRoundTripCostPct/100:0;
  const uncapped=riskUsd/(move+costs);
  if (!Number.isFinite(uncapped)||uncapped>1000000000000) return null;
  // The forward preview admits at most 1e9 notional. Never return a
  // suggested ceiling outside its input domain.
  const capped=Math.min(uncapped,typeof maxNotionalUsd==="number"?maxNotionalUsd:Infinity,1_000_000_000);
  let cents=Math.floor(capped*100);
  // Match the forward calculator's operation order at the boundary.
  // Floating-point roundoff must not turn the ceiling into excess risk.
  const exceeds=(notional:number)=>{
    const loss=notional*(move*100)/100+notional*(typeof estimatedRoundTripCostPct==="number"?estimatedRoundTripCostPct:0)/100;
    return loss>riskUsd||loss/(accountEquityUsd as number)*100>(riskBudgetPct as number)||notional>capped;
  };
  if(cents>0&&exceeds(cents/100))cents--;
  if(exceeds(cents/100))return null;
  return {
    kind:"VETO_HYPOTHETICAL_RISK_BUDGET",
    source:"USER_SUPPLIED_VALUES_ONLY",isLive:false,authorizesTrade:false,
    side,stopDistancePct:round(move*100),
    estimatedRoundTripCostPct:estimatedRoundTripCostPct??null,
    costsIncluded:typeof estimatedRoundTripCostPct==="number",
    requestedRiskBudgetUsd:round(riskUsd,2),
    // A rounded-up notional can exceed the stated risk cap.
    hypotheticalNotionalCeilingUsd:cents / 100,
    uncappedNotionalCeilingUsd:round(uncapped,2),
    maxNotionalApplied:typeof maxNotionalUsd==="number",
    modelNotionalLimitApplied:uncapped>1_000_000_000&&!(typeof maxNotionalUsd==="number"&&maxNotionalUsd<1_000_000_000),
    warnings:["NOT_A_POSITION_RECOMMENDATION","USER_ASSUMED_COSTS_OR_MISSING_COST_ESTIMATE","GAPS_FUNDING_LIQUIDATION_NOT_CALCULATED","NOT_A_PERSONAL_ACCOUNT_RISK_GATE"],
    nextStep:"Verify market evidence, actual available margin, venue contract terms and risk policy independently."
  };
}


/** Chart-only buying-power illustration, never an exchange margin check.
 * Spot cannot borrow. A derivative cap is calculated only from explicitly
 * supplied leverage; an unknown leverage is not silently treated as 125x. */
export function chartPositionNotionalCap(equity:number,derivative:boolean,leverage?:number):number|null{
  if(!inRange(equity,0.01,1_000_000_000))return null;
  if(!derivative)return equity;
  if(!inRange(leverage,1,125))return null;
  return Math.min(1_000_000_000,equity*leverage);
}


export type ChartDraftRiskReason =
  | "SOURCE_UNAVAILABLE" | "INVALID_DRAFT" | "COSTS_UNSPECIFIED"
  | "BUYING_POWER_UNKNOWN" | "BUYING_POWER_EXCEEDED"
  | "RISK_LIMIT_EXCEEDED" | "NET_TARGET_NONPOSITIVE";

/** Local draft review only. Passing model checks cannot substitute for the
 * account-bound Risk Firewall, execution permission or venue margin rules. */
export function reviewChartPositionDraft(args:{
  ready:boolean;
  preview:ReturnType<typeof tradeRiskPreview>;
  buyingPowerCap:number|null;
}){
  const reasons:ChartDraftRiskReason[]=[];
  if(!args.ready)reasons.push("SOURCE_UNAVAILABLE");
  const p=args.preview;
  if(!p)reasons.push("INVALID_DRAFT");
  if(p){
    if(p.inputs.estimatedRoundTripCostPct===null)reasons.push("COSTS_UNSPECIFIED");
    if(p.warnings.includes("STATED_ACCOUNT_RISK_LIMIT_EXCEEDED"))reasons.push("RISK_LIMIT_EXCEEDED");
    // Monetary values are rounded for presentation, not policy. The forward
    // preview already flags the exact net profit before rounding to cents.
    if(p.warnings.includes("TARGET_PROFIT_NONPOSITIVE_AFTER_ASSUMED_COSTS"))reasons.push("NET_TARGET_NONPOSITIVE");
  }
  if(args.buyingPowerCap===null||!Number.isFinite(args.buyingPowerCap)||args.buyingPowerCap<=0)
    reasons.push("BUYING_POWER_UNKNOWN");
  else if(p&&p.inputs.positionUsd>args.buyingPowerCap)reasons.push("BUYING_POWER_EXCEEDED");
  return {state:reasons.length?"WAIT":"MODEL_REVIEW_ONLY",reasons,
    firewallAdmission:"NOT_REQUESTED",tradeAuthorized:false,execution:"DISABLED"} as const;
}
