/**
 * VETO Charts V56 — read-only observation chain.
 *
 * Three DIFFERENT sources:
 *  - verified closed-candle research in THIS chart,
 *  - ephemeral executed trades + L2 resting orders on Hyperliquid,
 *  - optional public VETO processing-lane health (not the decision engine).
 *
 * Pipeline freshness NEVER means a trading decision is admitted and its
 * instrument is not treated as the same venue as Hyperliquid.
 */
import type { VetoNowSnapshot } from "./veto-charts-now.ts";
import type { VetoLivePulse } from "./veto-live-pulse.ts";
import type { VetoMarket } from "./veto-market-catalog.ts";
import { PRODUCTION_DECISION_SYMBOLS } from "./instrument-identity.ts";

export type VetoPublicChainStatus="CURRENT"|"PARTIAL"|"UNAVAILABLE";
export type VetoPublicChainEvidence={
  status:VetoPublicChainStatus;
  symbol:string;
  checkedAt:number|null;
  reason:string;
  observedStages:number;
};
export type VetoDecisionChain={
  state:"WITHHELD"|"CONFLICT"|"OBSERVED";
  label:"SOURCE_UNVERIFIED"|"MIXED_OBSERVATIONS"|"CONTEXT_ONLY";
  chartVerified:boolean;
  flowVerified:boolean;
  pipelineVerified:boolean;
  boundary:{direction:"ABOVE"|"BELOW";price:number;phase:string}|null;
  sourceCount:number;
  tradingAuthorized:false;
};
const supported:ReadonlySet<string>=new Set(PRODUCTION_DECISION_SYMBOLS);
const stages=["orderbook","features","market","decision"] as const;
const isObj=(v:unknown):v is Record<string,unknown> =>
  typeof v==="object"&&v!==null&&!Array.isArray(v);
const finiteAge=(n:unknown,max:number) =>
  typeof n==="number"&&Number.isFinite(n)&&n>=0&&n<=max;
export const DECISION_CHAIN_MAX_AGE_MS=15_000;

/**
 * Validates public HTTP projection on the client, despite the server's
 * validation. A different symbol, stale receipt, success-shaped HTML,
 * trade-authorizing value or incomplete pipeline fails closed.
 */
export function parseVetoPublicChainEvidence(
  input:unknown,symbol:string,now:number
):VetoPublicChainEvidence|null{
  const fallback=isObj(input)&&input["source"]==="HYPERLIQUID_MARKET_FALLBACK";
  if(!supported.has(symbol)||!isObj(input)||input["kind"]!=="VETO_PUBLIC_PIPELINE_HEALTH_V1"||
    (!fallback&&input["source"]!=="PUBLIC_VETO_DATA_HEALTH_LATEST")||
    (fallback&&input["status"]!=="PARTIAL")||
    input["authorizesTrade"]!==false||input["liveExchangeQuoteVerified"]!==false||
    !Number.isFinite(now)||typeof input["checkedAt"]!=="string")return null;
  const checkedAt=Date.parse(input["checkedAt"]);
  if(!Number.isFinite(checkedAt)||checkedAt>now+1_000||
    now-checkedAt>DECISION_CHAIN_MAX_AGE_MS)return null;
  if(!Array.isArray(input["assets"])||input["assets"].length!==1)return null;
  const asset=input["assets"][0];
  if(!isObj(asset)||asset["symbol"]!==symbol||asset["authorizesTrade"]!==false||
    !isObj(asset["stages"])||typeof asset["diagnosis"]!=="string")return null;
  let observedStages=0,allCurrent=true;
  for(const stage of stages){
    const cell=asset["stages"][stage];
    if(!isObj(cell)||typeof cell["status"]!=="string"||
      !["LIVE","PENDING","DEGRADED","UNAVAILABLE","MISSING"].includes(cell["status"]))return null;
    if(cell["status"]==="LIVE"){
      if(fallback&&stage!=="market")return null;
      if(!finiteAge(cell["projectionAgeMs"],DECISION_CHAIN_MAX_AGE_MS)||
         !finiteAge(cell["evidenceAgeMs"],3_600_000))return null;
      observedStages++;
    }else allCurrent=false;
  }
  if(fallback&&observedStages!==1)return null;
  const isCurrent=input["status"]==="CURRENT"&&asset["diagnosis"]==="CURRENT"&&allCurrent;
  // Source inconsistencies cannot appear as healthy; never promote PARTIAL.
  if(input["status"]==="CURRENT"&&!isCurrent)return null;
  return {
    status:isCurrent?"CURRENT":"PARTIAL",symbol,checkedAt,
    reason:fallback?"HYPERLIQUID_MARKET_FALLBACK":
      isCurrent?"ALL_STAGES_CURRENT":asset["diagnosis"].slice(0,70),
    observedStages,
  };
}

/** Different instrument kinds and stale chart snapshots must not be bridged. */
export function deriveVetoDecisionChain({
  market,chart,pulse,pipeline,replaying,
}:{
  market:VetoMarket|null;chart:VetoNowSnapshot|null;
  pulse:VetoLivePulse;pipeline:VetoPublicChainEvidence|null;replaying:boolean;
}):VetoDecisionChain{
  const eligible=!!market&&market.kind==="perp"&&market.coin===market.base&&
    supported.has(market.coin)&&market.venue==="Hyperliquid";
  const chartVerified=eligible&&!replaying&&chart?.state==="LIVE"&&chart.reason==="READY"&&
    Number.isFinite(chart.lastCloseTime)&&Number.isFinite(chart.latestClose)&&
    (chart.latestClose??0)>0&&chart.lastCloseTime!==null;
  const flowVerified=eligible&&!replaying&&pulse.kind!=="UNAVAILABLE";
  const pipelineVerified=eligible&&!replaying&&pipeline?.symbol===market?.coin&&
    pipeline?.status==="CURRENT";
  const boundary=chartVerified&&chart?.nearest &&
    Number.isFinite(chart.nearest.trigger)&&chart.nearest.trigger>0?
    {direction:chart.nearest.direction,price:chart.nearest.trigger,phase:chart.nearest.phase}:null;
  const sourceCount=Number(chartVerified)+Number(flowVerified)+Number(pipelineVerified);
  const state= !chartVerified||!flowVerified?"WITHHELD" :
    pulse.kind==="DIVERGENT"?"CONFLICT":"OBSERVED";
  return {
    state,label:state==="WITHHELD"?"SOURCE_UNVERIFIED":
      state==="CONFLICT"?"MIXED_OBSERVATIONS":"CONTEXT_ONLY",
    chartVerified,flowVerified,pipelineVerified,boundary,sourceCount,tradingAuthorized:false,
  };
}
