/**
 * Voluntary, local-only peer comparison for VETO PAPER research.
 *
 * No owner/run IDs, credentials, balances or raw fills leave the owner view.
 * A copied receipt is self-attested and editable: never a verified result.
 */
import type {ResearchCohort} from "./paper-research-lab.ts";

export type PaperPeerReceipt = {
  kind:"VETO_PAPER_PEER_V1"; version:1;
  symbol:string; strategy:string;
  firstCloseUtc:string; lastCloseUtc:string;
  closedTrades:number; retainedFills:number; capped:boolean;
  meanReturnPct:number|null; medianReturnPct:number|null;
  winRatePct:number|null; profitFactor:number|null;
};
const KNOWN_KEYS=[
  "kind","version","symbol","strategy","firstCloseUtc","lastCloseUtc",
  "closedTrades","retainedFills","capped","meanReturnPct",
  "medianReturnPct","winRatePct","profitFactor",
];
const finite=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n);
const metric=(n:unknown,min:number,max:number)=>n===null||(finite(n)&&n>=min&&n<=max);
const symbols=new Set(["BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"]);
const strategies=new Set(["MOMENTUM","MEAN_REVERSION","BREAKOUT"]);

/** The owner explicitly copies this aggregate; never auto-publish or send. */
export function createPaperPeerReceipt(
  cohort:ResearchCohort,
):PaperPeerReceipt|null {
  const {stats,quality}=cohort;
  if(!symbols.has(cohort.symbol)||!strategies.has(cohort.strategy)||
      stats.count<1||stats.count>50||quality.sourceFills<2||quality.sourceFills>100||
      !quality.earliest||!quality.latest||quality.earliest>quality.latest)
    return null;
  const receipt:PaperPeerReceipt={
    kind:"VETO_PAPER_PEER_V1",version:1,
    symbol:cohort.symbol,strategy:cohort.strategy,
    firstCloseUtc:new Date(quality.earliest).toISOString(),
    lastCloseUtc:new Date(quality.latest).toISOString(),
    closedTrades:stats.count,retainedFills:quality.sourceFills,
    capped:quality.truncated,
    meanReturnPct:stats.meanReturnPct,
    medianReturnPct:stats.medianReturnPct,
    winRatePct:stats.winRatePct,profitFactor:stats.profitFactor,
  };
  return validatePaperPeerReceipt(receipt);
}

/** Strict shape/size guards. Imported values are observations, not proof. */
export function parsePaperPeerReceipt(source:string):PaperPeerReceipt|null {
  if(typeof source!=="string"||source.length>2500||source.length<20)return null;
  try{return validatePaperPeerReceipt(JSON.parse(source));}catch{return null;}
}
function validatePaperPeerReceipt(value:unknown):PaperPeerReceipt|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  if(Object.keys(v).length!==KNOWN_KEYS.length||KNOWN_KEYS.some(k=>!(k in v)))return null;
  if(v["kind"]!=="VETO_PAPER_PEER_V1"||v["version"]!==1||
      typeof v["symbol"]!=="string"||!symbols.has(v["symbol"])||
      typeof v["strategy"]!=="string"||!strategies.has(v["strategy"])||
      typeof v["capped"]!=="boolean"||!Number.isInteger(v["closedTrades"])||
      !Number.isInteger(v["retainedFills"])||
      !finite(v["closedTrades"])||v["closedTrades"]<1||v["closedTrades"]>50||
      !finite(v["retainedFills"])||v["retainedFills"]<2||v["retainedFills"]>100||
      v["closedTrades"]*2>v["retainedFills"]||
      !metric(v["meanReturnPct"],-100,1000)||v["meanReturnPct"]===null||
      !metric(v["medianReturnPct"],-100,1000)||v["medianReturnPct"]===null||
      !metric(v["winRatePct"],0,100)||!metric(v["profitFactor"],0,1e5)||
      (v["closedTrades"]<5&&v["winRatePct"]!==null)||
      (v["closedTrades"]<10&&v["profitFactor"]!==null))
    return null;
  if(typeof v["firstCloseUtc"]!=="string"||typeof v["lastCloseUtc"]!=="string"||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v["firstCloseUtc"])||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v["lastCloseUtc"]))
    return null;
  const from=Date.parse(v["firstCloseUtc"]),to=Date.parse(v["lastCloseUtc"]);
  if(!finite(from)||!finite(to)||from<=0||to<from||
      new Date(from).toISOString()!==v["firstCloseUtc"]||
      new Date(to).toISOString()!==v["lastCloseUtc"])return null;
  return v as PaperPeerReceipt;
}

export function comparePaperPeerReceipts(
  owner:PaperPeerReceipt|null, peer:PaperPeerReceipt|null,
):{comparable:boolean;reason:string;from:number|null;to:number|null}{
  if(!owner||!peer)return {comparable:false,reason:"RECEIPTS_REQUIRED",from:null,to:null};
  if(owner.symbol!==peer.symbol)return {comparable:false,reason:"DIFFERENT_ASSETS",from:null,to:null};
  if(owner.strategy!==peer.strategy)return {comparable:false,reason:"DIFFERENT_STRATEGIES",from:null,to:null};
  const from=Math.max(Date.parse(owner.firstCloseUtc),Date.parse(peer.firstCloseUtc));
  const to=Math.min(Date.parse(owner.lastCloseUtc),Date.parse(peer.lastCloseUtc));
  if(!(from<to))return {comparable:false,reason:"NON_OVERLAPPING_CLOSE_WINDOWS",from:null,to:null};
  if(owner.closedTrades<5||peer.closedTrades<5)
    return {comparable:false,reason:"TOO_FEW_CLOSES",from,to};
  return {comparable:true,reason:"DESCRIPTIVE_ONLY_NOT_AUTHENTICATED",from,to};
}
