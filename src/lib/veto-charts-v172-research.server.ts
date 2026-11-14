import "@tanstack/react-start/server-only";
import {fetchCandles} from "../data/market/market-intelligence.ts";
import {makeV169ResearchInput} from "../domain/veto-charts-v169-research-source.ts";
import {
  isV172SupportedInstrument,projectV172ServerResearch,
  type V172SupportedInstrument,type V172ServerResearchView,
} from "../domain/veto-charts-v172-server-research.ts";
import type {VetoMarket} from "../domain/veto-market-catalog.ts";
import {issueV173ServerSourceProof,type V173ServerSourceProof} from "./veto-charts-v173-proof.server.ts";
import {issueV175OwnerProspectiveAnchor} from "./veto-charts-v175-anchor.server.ts";
import type {V175ServerAnchor} from "../domain/veto-charts-v175-server-price-path.ts";
import {registerV176ServerDecision} from "./veto-charts-v176-memory.server.ts";
import type {V176MemoryAck} from "../domain/veto-charts-v176-memory-contract.ts";

/**
 * The existing Charts SSR process is the ONLY boundary.
 * No user-provided OHLCV, timestamp, AI response, strategy output or URL
 * enters this source call; only canonical native Hyperliquid BTC/ETH perps.
 * Binance remains excluded until source-data rights and SSR QA are approved.
 */
const COOLDOWN_MS=30_000;
const MAX_KEYS=256;
const ownerNextAllowed=new Map<string,number>();
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type V172ResearchServerResponse=
 |{status:"DISABLED"|"INVALID_REQUEST"|"RATE_LIMITED"|"SOURCE_UNAVAILABLE"}
 |{status:"READ_ONLY"|"WITHHELD";view:V172ServerResearchView;
   sourceProof:V173ServerSourceProof|null;
   prospectiveAnchor:V175ServerAnchor|null;
   memoryRegistration:V176MemoryAck|null};

const marketFor=(id:V172SupportedInstrument):VetoMarket=>{
 const symbol=id.endsWith(":BTC")?"BTC":"ETH";
 return {
  coin:symbol,base:symbol,quote:"USD",kind:"perp",venue:"Hyperliquid",
  label:symbol==="BTC"?"Bitcoin":"Ethereum",assetClass:"crypto",
 };
};

/** Uses only a bounded in-process anti-abuse guard (not a durable quota).
 * Higher-scale rollout requires a centralized limiter and abuse controls. */
function allowOwner(ownerId:string,now:number):boolean{
 for(const [id,until] of ownerNextAllowed){
  if(until<=now)ownerNextAllowed.delete(id);
 }
 if((ownerNextAllowed.get(ownerId)??0)>now)return false;
 if(ownerNextAllowed.size>=MAX_KEYS)return false;
 ownerNextAllowed.set(ownerId,now+COOLDOWN_MS);
 return true;
}

export async function readV172OwnerServerResearch(
 ownerId:string,instrumentId:string,
):Promise<V172ResearchServerResponse>{
 if(process.env["VETO_CHARTS_V172_RESEARCH_READ_ENABLED"]!=="true")
  return {status:"DISABLED"};
 if(!UUID.test(ownerId)||!isV172SupportedInstrument(instrumentId))
  return {status:"INVALID_REQUEST"};
 const start=Date.now();
 if(!allowOwner(ownerId,start))return {status:"RATE_LIMITED"};
 const symbol=instrumentId.endsWith(":BTC")?"BTC":"ETH";
 try{
  const get=async(interval:"1d"|"4h",limit:number)=>{
   const rows=await fetchCandles(symbol,interval,limit,AbortSignal.timeout(12_000));
   return {rows,fetchedAt:Date.now()};
  };
  // Separately timestamp both responses to prevent partial-candle lookahead.
  const [daily,fourHour]=await Promise.all([get("1d",240),get("4h",96)]);
  const asOf=Date.now();
  const receipt=makeV169ResearchInput({
   selectedCoin:symbol,verifiedMarket:marketFor(instrumentId),
   dailyRows:daily.rows,fourHourRows:fourHour.rows,
   dailyFetchedAt:daily.fetchedAt,fourHourFetchedAt:fourHour.fetchedAt,asOf,
  });
  const view=projectV172ServerResearch(instrumentId,receipt,Date.now());
  // Only this server's fresh, validated source input can be signed.
  // Missing dedicated key => null; never reuse a public/Supabase secret.
  const sourceProof=view.status==="READ_ONLY"&&receipt.input
    ?issueV173ServerSourceProof(ownerId,receipt.input,view,Date.now())
    :null;
  // Independent 14-day owner-bound prospective reference can be retained
  // locally and checked against LATER server-fetched candles. Neither HMAC
  // creates a Paper/Live action or an append-only decision database record.
  const prospectiveAnchor=process.env["VETO_CHARTS_V175_FOLLOWUP_ENABLED"]==="true"&&
    view.status==="READ_ONLY"&&receipt.input
    ?issueV175OwnerProspectiveAnchor(ownerId,receipt.input,view,Date.now())
    :null;
  // V176 records only prospectively issued server anchors and only after
  // a successful Charts-only DB insert. Unverified local V170 JSON never
  // becomes durable authority. Missing QA flags => no write.
  const memoryRegistration=prospectiveAnchor
    ?await registerV176ServerDecision(ownerId,prospectiveAnchor)
    :null;
  return {status:view.status,view,sourceProof,prospectiveAnchor,memoryRegistration};
 }catch{
  return {status:"SOURCE_UNAVAILABLE"};
 }
}
