/**
 * Public MCP risk desk: deterministic educational accounting on caller-provided
 * hypothetical positions. It never reads user holdings, market quotes or trades.
 */
type Side = "LONG" | "SHORT";
type Position = {
  symbol: string;
  side: Side;
  entry: number;
  stop: number;
  positionUsd: number;
  estimatedRoundTripCostPct?: number;
};
type Preview = {
  side: Side;
  entry: number;
  positionUsd: number;
  shocksPct: number[];
  accountEquityUsd?: number;
  estimatedRoundTripCostPct?: number;
};
const MAX_VALUE=1_000_000_000;
const keysOnly=(row:Record<string,unknown>,names:readonly string[])=>Object.keys(row).every(k=>names.includes(k));
const record=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const amount=(v:unknown,min=0.000000001,max=MAX_VALUE):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
const rounded=(v:number,places=4)=>Number(v.toFixed(places));
const POS_KEYS=["symbol","side","entry","stop","positionUsd","estimatedRoundTripCostPct"] as const;
function parsePosition(value:unknown):Position|null {
  if(!record(value)||!keysOnly(value,POS_KEYS)) return null;
  const {symbol,side,entry,stop,positionUsd,estimatedRoundTripCostPct}=value;
  if(typeof symbol!=="string"||! /^[A-Z0-9][A-Z0-9/_-]{1,19}$/.test(symbol) ||
    (side!=="LONG"&&side!=="SHORT")||!amount(entry)||!amount(stop)||
    !amount(positionUsd,0.01)||
    (side==="LONG"?stop>=entry:stop<=entry) ||
    (estimatedRoundTripCostPct!==undefined&&!amount(estimatedRoundTripCostPct,0,20)))return null;
  return {symbol,side,entry,stop,positionUsd,
    ...(typeof estimatedRoundTripCostPct==="number"?{estimatedRoundTripCostPct}:{})};
}
export function publicPortfolioRiskPreview(value:unknown) {
  if(!record(value)||!keysOnly(value,["positions","accountEquityUsd","maxAccountRiskPct"])||
    !Array.isArray(value["positions"])||value["positions"].length<1||value["positions"].length>15)return null;
  const {accountEquityUsd,maxAccountRiskPct}=value;
  if(accountEquityUsd!==undefined&&!amount(accountEquityUsd,0.01)||
     maxAccountRiskPct!==undefined&&(!amount(maxAccountRiskPct,0.01,100)||accountEquityUsd===undefined))return null;
  const positions=value["positions"].map(parsePosition);
  if(positions.some(p=>p===null))return null;
  const seenBySymbol=new Map<string,{symbol:string;grossNotionalUsd:number;signedNotionalUsd:number}>();
  let totalGross=0,totalSigned=0,totalStopLoss=0,totalCost=0;
  let allCostsKnown=true;
  const rows=(positions as Position[]).map(p=>{
    const distance=Math.abs(p.entry-p.stop)/p.entry;
    const grossLoss=p.positionUsd*distance;
    const cost=typeof p.estimatedRoundTripCostPct==="number"?p.positionUsd*p.estimatedRoundTripCostPct/100:null;
    const signed=p.side==="LONG"?p.positionUsd:-p.positionUsd;
    const prior=seenBySymbol.get(p.symbol)??{symbol:p.symbol,grossNotionalUsd:0,signedNotionalUsd:0};
    prior.grossNotionalUsd+=p.positionUsd;prior.signedNotionalUsd+=signed;
    seenBySymbol.set(p.symbol,prior);
    totalGross+=p.positionUsd;totalSigned+=signed;totalStopLoss+=grossLoss;
    if(cost===null)allCostsKnown=false;
    else totalCost+=cost;
    return {
      symbol:p.symbol,side:p.side,entry:p.entry,stop:p.stop,positionUsd:p.positionUsd,
      signedNotionalUsd:signed,stopDistancePct:rounded(distance*100),
      hypotheticalGrossStopLossUsd:rounded(grossLoss,2),
      hypotheticalLossWithAssumedCostsUsd:cost===null?null:rounded(grossLoss+cost,2),
      equityRiskGrossPct:typeof accountEquityUsd==="number"?rounded(grossLoss/accountEquityUsd*100):null,
      costAssumptionPresent:cost!==null,
    };
  });
  const riskGrossPct=typeof accountEquityUsd==="number"?totalStopLoss/accountEquityUsd*100:null;
  const modeledLoss=allCostsKnown?totalStopLoss+totalCost:null;
  const riskWithCosts=modeledLoss!==null&&typeof accountEquityUsd==="number"?modeledLoss/accountEquityUsd*100:null;
  const limit=typeof maxAccountRiskPct==="number"?maxAccountRiskPct:null;
  // Never report a budget as passed when any trade costs remain unspecified.
  const exceeds=limit!==null && (riskWithCosts??riskGrossPct??0)>limit;
  const warnings=["HYPOTHETICAL_USER_INPUT_ONLY","SIMULTANEOUS_STOP_SUM_IS_NOT_VAR_OR_MAXIMUM_LOSS",
    "STOPS_ARE_NOT_GUARANTEED_FILLS","CORRELATIONS_LIQUIDITY_GAPS_FUNDING_LIQUIDATION_NOT_MODELED"];
  if(!allCostsKnown)warnings.push("ONE_OR_MORE_ROUND_TRIP_COSTS_UNKNOWN");
  if(limit!==null&&!allCostsKnown)warnings.push("BUDGET_CANNOT_BE_CERTIFIED_WITHOUT_COST_ESTIMATES");
  if(exceeds)warnings.push("USER_RISK_BUDGET_EXCEEDED");
  if((positions as Position[]).some(p=>p.side==="SHORT"))warnings.push("SHORT_LOSSES_CAN_EXCEED_STOP_ESTIMATE");
  return {
    kind:"VETO_HYPOTHETICAL_PORTFOLIO_RISK",
    source:"CALLER_PROVIDED_VALUES_ONLY",isLive:false,readsAccount:false,authorizesTrade:false,
    execution:"DISABLED",
    assessment:exceeds?"USER_BUDGET_EXCEEDED":"REVIEW_REQUIRED",
    accountEquityUsd:accountEquityUsd??null,maxAccountRiskPct:limit,
    grossNotionalUsd:rounded(totalGross,2),signedDirectionalNotionalUsd:rounded(totalSigned,2),
    hypotheticalGrossSimultaneousStopLossUsd:rounded(totalStopLoss,2),
    hypotheticalSimultaneousStopLossWithCostsUsd:modeledLoss===null?null:rounded(modeledLoss,2),
    accountGrossStopRiskPct:riskGrossPct===null?null:rounded(riskGrossPct),
    accountStopRiskWithCostsPct:riskWithCosts===null?null:rounded(riskWithCosts),
    allRoundTripCostsProvided:allCostsKnown,
    positions:rows,
    concentrationBySymbol:Array.from(seenBySymbol.values()).map(x=>({
      symbol:x.symbol,grossNotionalUsd:rounded(x.grossNotionalUsd,2),
      signedNotionalUsd:rounded(x.signedNotionalUsd,2),
      shareOfGrossExposurePct:rounded(x.grossNotionalUsd/totalGross*100)
    })).sort((a,b)=>b.grossNotionalUsd-a.grossNotionalUsd),
    warnings,
    nextStep:"Check correlations, collateral, venue margin mechanics, liquidity and actual fills independently.",
  };
}
export function publicScenarioStressPreview(value:unknown) {
  if(!record(value)||!keysOnly(value,["side","entry","positionUsd","shocksPct","accountEquityUsd","estimatedRoundTripCostPct"]))return null;
  const {side,entry,positionUsd,shocksPct,accountEquityUsd,estimatedRoundTripCostPct}=value;
  if((side!=="LONG"&&side!=="SHORT")||!amount(entry)||!amount(positionUsd,0.01)||
    !Array.isArray(shocksPct)||shocksPct.length<1||shocksPct.length>12||
    !shocksPct.every(q=>amount(q,-99.99,1000))||
    new Set(shocksPct).size!==shocksPct.length ||
    (accountEquityUsd!==undefined&&!amount(accountEquityUsd,0.01))||
    (estimatedRoundTripCostPct!==undefined&&!amount(estimatedRoundTripCostPct,0,20)))return null;
  const p={side,entry,positionUsd,shocksPct,accountEquityUsd,estimatedRoundTripCostPct} as Preview;
  const isCostKnown=typeof p.estimatedRoundTripCostPct==="number";
  const cost=isCostKnown?p.positionUsd*p.estimatedRoundTripCostPct!/100:null;
  return {
    kind:"VETO_HYPOTHETICAL_PRICE_SHOCK_TABLE",source:"CALLER_PROVIDED_VALUES_ONLY",
    isLive:false,isBacktest:false,isPriceForecast:false,authorizesTrade:false,execution:"DISABLED",
    accountEquityUsd:p.accountEquityUsd??null,estimatedRoundTripCostPct:p.estimatedRoundTripCostPct??null,
    scenarios:p.shocksPct.map(shift=>{
      const change=shift/100;
      const gross=(p.side==="LONG"?1:-1)*p.positionUsd*change;
      const net=cost===null?null:gross-cost;
      return {
        shockFromEntryPct:shift,scenarioPrice:rounded(p.entry*(1+change),8),
        grossPnlUsd:rounded(gross,2),netPnlWithAssumedCostsUsd:net===null?null:rounded(net,2),
        grossPnlAsEquityPct:typeof p.accountEquityUsd==="number"?rounded(gross/p.accountEquityUsd*100):null,
        netPnlAsEquityPct:net!==null&&typeof p.accountEquityUsd==="number"?rounded(net/p.accountEquityUsd*100):null,
      };
    }),
    warnings:["SHOCK_TABLE_NOT_PRICE_PATH_OR_PROBABILITY","ASSUMES_LINEAR_CONSTANT_QUANTITY_POSITION",
      "EXCLUDES_MARGIN_LIQUIDATION_FUNDING_GAPS_AND_EXECUTION_LIMITS",
      ...(isCostKnown?["USER_ASSUMED_COSTS_NOT_VENUE_QUOTE"]:["COST_ASSUMPTION_MISSING_NET_RESULTS_UNKNOWN"])],
    nextStep:"Validate contract type, liquidity, actual fees and margin limits before relying on these scenarios.",
  };
}
