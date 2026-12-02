/**
 * VETO public MCP: bounded, deterministic, caller-provided EDUCATIONAL previews.
 * No exchange sessions, private portfolio reads, historical price downloads,
 * live forecasts, order execution or liquidation prediction.
 */
const finite=(value:unknown,min:number,max:number):value is number=>
  typeof value==="number"&&Number.isFinite(value)&&value>=min&&value<=max;
const obj=(value:unknown):value is Record<string,unknown>=>
  typeof value==="object"&&value!==null&&!Array.isArray(value);
const only=(v:Record<string,unknown>,keys:readonly string[])=>
  Object.keys(v).every(k=>keys.includes(k));
const fmt=(n:number,d=4)=>Number(n.toFixed(d));
type Side="LONG"|"SHORT";
type Closed={netPnlUsd:number;initialRiskUsd?:number};

/** Summarize PnL of the exact closed trades the caller supplied, no inference. */
export function publicTradeJournalPreview(input:unknown) {
  if(!obj(input)||!only(input,["trades","initialEquityUsd"])||
    !Array.isArray(input["trades"])||input["trades"].length<1||input["trades"].length>100||
    (input["initialEquityUsd"]!==undefined&&!finite(input["initialEquityUsd"],0.01,1e9)))
    return null;
  const entries:Closed[]=[];
  for(const item of input["trades"]) {
    if(!obj(item)||!only(item,["netPnlUsd","initialRiskUsd"])||
      !finite(item["netPnlUsd"],-1e9,1e9)||
      (item["initialRiskUsd"]!==undefined&&!finite(item["initialRiskUsd"],0.01,1e9)))
      return null;
    entries.push({
      netPnlUsd:item["netPnlUsd"],
      ...(item["initialRiskUsd"]!==undefined?{initialRiskUsd:item["initialRiskUsd"] as number}:{})
    });
  }
  let grossProfit=0,grossLoss=0,wins=0,losses=0,flats=0,riskCount=0,rSum=0;
  let streakWin=0,streakLoss=0,maxWin=0,maxLoss=0;
  const startingEquity=input["initialEquityUsd"] as number|undefined;
  let equity=startingEquity??0,peak=startingEquity??0,maxDrawdown=0,negativeEquity=false;
  const equityPath:number[]=[];
  for(const item of entries) {
    const pnl=item.netPnlUsd;
    if(pnl>0){grossProfit+=pnl;wins++;streakWin++;streakLoss=0;maxWin=Math.max(maxWin,streakWin);}
    else if(pnl<0){grossLoss-=pnl;losses++;streakLoss++;streakWin=0;maxLoss=Math.max(maxLoss,streakLoss);}
    else {flats++;streakWin=0;streakLoss=0;}
    if(typeof item.initialRiskUsd==="number"){riskCount++;rSum+=pnl/item.initialRiskUsd;}
    if(startingEquity!==undefined){
      equity+=pnl;
      peak=Math.max(peak,equity);
      if(equity<0)negativeEquity=true;
      if(peak>0)maxDrawdown=Math.max(maxDrawdown,(peak-equity)/peak*100);
      equityPath.push(fmt(equity,2));
    }
  }
  const n=entries.length,total=grossProfit-grossLoss;
  const fullRiskCoverage=riskCount===n;
  const ddVerified=startingEquity!==undefined&&!negativeEquity;
  return {
    kind:"VETO_USER_SUPPLIED_CLOSED_TRADE_JOURNAL",
    dataSource:"USER_SUPPLIED_NET_PNL_ONLY",isLive:false,readsAccount:false,
    isBacktest:false,establishesTradingEdge:false,authorizesTrade:false,
    inputOrder:"CALLER_SUPPLIED_CLOSE_SEQUENCE_NOT_INDEPENDENTLY_VERIFIED",
    tradeCount:n,wins,losses,breakevens:flats,
    winRatePct:fmt(wins/n*100),
    grossProfitUsd:fmt(grossProfit,2),grossLossMagnitudeUsd:fmt(grossLoss,2),
    netPnlUsd:fmt(total,2),expectancyUsdPerTrade:fmt(total/n,2),
    averageWinUsd:wins?fmt(grossProfit/wins,2):null,
    averageLossMagnitudeUsd:losses?fmt(grossLoss/losses,2):null,
    profitFactor:losses?fmt(grossProfit/grossLoss):null,
    maxConsecutiveWins:maxWin,maxConsecutiveLosses:maxLoss,
    tradesWithInitialRisk:riskCount,allInitialRiskValuesProvided:fullRiskCoverage,
    averageRMultiple:fullRiskCoverage?fmt(rSum/n):null,
    initialEquityUsd:startingEquity??null,
    closeToCloseMaxDrawdownPct:ddVerified?fmt(maxDrawdown):null,
    closeToCloseEndingEquityUsd:startingEquity!==undefined?fmt(equity,2):null,
    closeToCloseEquityPathUsd:ddVerified?equityPath:null,
    warnings:[
      "NET_PNL_MUST_ALREADY_INCLUDE_ALL_FEES_FUNDING_AND_FINANCING_IF_APPLICABLE",
      "CLOSED_TRADES_ONLY_OPEN_POSITIONS_NOT_INCLUDED",
      "USER_SUPPLIED_SEQUENCE_MAY_OMIT_LOSING_TRADES_OR_PERIODS",
      "STATISTICS_ARE_DESCRIPTIVE_NOT_PREDICTIVE",
      ...(n<30?["SMALL_SAMPLE_LOW_CONFIDENCE"]:[]),
      ...(losses===0?["PROFIT_FACTOR_UNDEFINED_WITH_ZERO_GROSS_LOSS"]:[]),
      ...(!fullRiskCoverage?["AVERAGE_R_UNAVAILABLE_WITH_MISSING_INITIAL_RISK"]:[]),
      ...(startingEquity===undefined?["DRAWDOWN_REQUIRES_INITIAL_EQUITY_AND_ORDERED_CLOSES"]:[]),
      ...(negativeEquity?["DRAWDOWN_UNAVAILABLE_AFTER_NEGATIVE_MODELED_EQUITY"]:[]),
      ...(ddVerified?["DRAWDOWN_CLOSE_TO_CLOSE_ONLY_OMITS_INTRATRADE_AND_OPEN_EQUITY"]:[])
    ],
  };
}

/** Simple linear perpetual futures economics: never a venue liquidation model. */
export function publicPerpetualRiskPreview(input:unknown) {
  if(!obj(input)||!only(input,[
    "side","entry","stop","positionUsd","leverage","marginMode","accountEquityUsd",
    "estimatedRoundTripCostPct","assumedFundingRatePctPerInterval","fundingIntervals"
  ])) return null;
  const {side,entry,stop,positionUsd,leverage,marginMode,accountEquityUsd,
    estimatedRoundTripCostPct,assumedFundingRatePctPerInterval,fundingIntervals}=input;
  if((side!=="LONG"&&side!=="SHORT")||
    !finite(entry,1e-9,1e9)||!finite(stop,1e-9,1e9)||
    (side==="LONG"?stop>=entry:stop<=entry)||
    !finite(positionUsd,0.01,1e9)||!finite(leverage,1,125)||
    (marginMode!==undefined&&marginMode!=="ISOLATED"&&marginMode!=="CROSS")||
    (accountEquityUsd!==undefined&&!finite(accountEquityUsd,0.01,1e9))||
    (estimatedRoundTripCostPct!==undefined&&!finite(estimatedRoundTripCostPct,0,20))||
    ((assumedFundingRatePctPerInterval===undefined)!==(fundingIntervals===undefined))||
    (assumedFundingRatePctPerInterval!==undefined&&
      !finite(assumedFundingRatePctPerInterval,-5,5))||
    (fundingIntervals!==undefined&&(!Number.isInteger(fundingIntervals)||
      !finite(fundingIntervals,0,1000))))return null;
  const E=entry as number,S=stop as number,N=positionUsd as number,L=leverage as number;
  const grossStopLoss=N*Math.abs(E-S)/E;
  const indicativeInitialMargin=N/L;
  const cost=typeof estimatedRoundTripCostPct==="number"?N*estimatedRoundTripCostPct/100:null;
  // Positive assumed funding rate: LONG pays, SHORT receives, each interval.
  // Rate path and mark notional are assumed constant solely for this example.
  const fundingNet=typeof assumedFundingRatePctPerInterval==="number"?
    (side==="LONG"?-1:1)*N*assumedFundingRatePctPerInterval/100*(fundingIntervals as number):null;
  const allKnown=cost!==null&&fundingNet!==null;
  const modeledStopPnl=allKnown?-grossStopLoss-cost+fundingNet:null;
  const warnings=[
    "LINEAR_PERPETUAL_ILLUSTRATION_ONLY_NOT_INVERSE_CONTRACT",
    "LIQUIDATION_PRICE_UNAVAILABLE_WITHOUT_EXCHANGE_MAINTENANCE_AND_COLLATERAL_RULES",
    "MARK_PRICE_MARGIN_MODE_FEES_AND_GAPS_MAY_CAUSE_LOSS_BEFORE_STOP",
    "NOT_AUTHORIZED_TRADE_NOT_VETO_SIGNAL",
    ...(marginMode==="CROSS"?["CROSS_MARGIN_CAN_USE_COLLATERAL_FROM_OTHER_POSITIONS"]:[]),
    ...(grossStopLoss>=indicativeInitialMargin?["MODELED_STOP_LOSS_AT_OR_ABOVE_INDICATIVE_INITIAL_MARGIN"]:[]),
    ...(cost===null?["ROUND_TRIP_COST_UNKNOWN"]:["COST_IS_USER_ASSUMPTION_NOT_VENUE_QUOTE"]),
    ...(fundingNet===null?["FUNDING_UNKNOWN"]:["FUNDING_IS_CONSTANT_RATE_ASSUMPTION_NOT_LIVE_RATE"])
  ];
  return {
    kind:"VETO_HYPOTHETICAL_LINEAR_PERPETUAL_RISK",
    source:"CALLER_PROVIDED_VALUES_ONLY",isLive:false,readsAccount:false,
    authorizesTrade:false,execution:"DISABLED",
    side,marginMode:marginMode??"UNSPECIFIED",leverage:L,
    positionUsd:N,entry:E,stop:S,accountEquityUsd:accountEquityUsd??null,
    stopDistancePct:fmt(Math.abs(E-S)/E*100),
    indicativeInitialMarginUsd:fmt(indicativeInitialMargin,2),
    hypotheticalGrossStopLossUsd:fmt(grossStopLoss,2),
    grossStopLossAsMarginPct:fmt(grossStopLoss/indicativeInitialMargin*100),
    hypotheticalGrossStopLossAsEquityPct:typeof accountEquityUsd==="number"?
      fmt(grossStopLoss/accountEquityUsd*100):null,
    estimatedRoundTripCostUsd:cost===null?null:fmt(cost,2),
    estimatedFundingPnlUsd:fundingNet===null?null:fmt(fundingNet,2),
    modeledStopPnlAfterAllAssumedCostsUsd:modeledStopPnl===null?null:fmt(modeledStopPnl,2),
    liquidationPrice:null,
    warnings,
    nextStep:"Confirm instrument is linear, collateral and maintenance rules, actual funding and realistic stop execution on chosen venue."
  };
}
