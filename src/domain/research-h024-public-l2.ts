/**
 * H024: first-party DB-clock receipts of public-perpetual L2 snapshots AFTER
 * previously published H021 signals. NOT actual execution quotes/fills.
 */
import type {H021Report} from "./research-h021-prospective-ledger.ts";
export const H024_ID="VETO-H024-POST-EVENT-PUBLIC-L2-V1" as const;
export type H024ProtocolRow={protocol_id:unknown;registered_at:unknown;first_eligible_created_at:unknown;frozen_rules:unknown;independent_exchange_signature:unknown;executed_order:unknown;validated_alpha:unknown};
export type H024RawQuote={
  proof_id:unknown;protocol_id:unknown;venue:unknown;symbol:unknown;
  provider_time:unknown;captured_at:unknown;bid_price:unknown;ask_price:unknown;
  bid_quantity:unknown;ask_quantity:unknown;spread_bps:unknown;body_sha256:unknown;
  evidence_label:unknown;exchange_signed:unknown;executed_order:unknown;validated_alpha:unknown;
};
export type H024Venue="BINANCE_USDM"|"HYPERLIQUID";
export type H024Witness={
 proofId:string;symbol:"BTC"|"ETH"|"SOL";venue:H024Venue;
 providerTime:number;capturedTime:number;eventPublicationTime:number;lagSeconds:number;
 bid:number;ask:number;bidQuantity:number;askQuantity:number;spreadBps:number;sha256:string;
};
export type H024Report={
 status:"NOT_REGISTERED"|"INVALID_REGISTRATION"|"NO_NEW_FUTURE_EVENTS"|"AWAITING_QUOTES"|"OBSERVED"|"BAD_RECEIPTS";
 registeredAt:number|null;firstEligibleAt:number|null;eligibleSignals:number;possibleVenues:number;
 captured:number;invalid:number;missing:number;quoteCountByVenue:Record<H024Venue,number>;
 medianSpreadBps:Record<H024Venue,number|null>;witnesses:H024Witness[];
 signedByExchange:false;atDecisionTime:false;executedTrades:false;validatedAlpha:false;
};
const validStamp=(x:unknown)=>typeof x==="string"&&Number.isFinite(Date.parse(x))?Date.parse(x):null;
const number=(x:unknown)=>typeof x==="number"||typeof x==="string"?Number(x):Number.NaN;
const ID=/^[0-9a-f]{8}-[0-9a-f-]{27,}$/;
const HASH=/^[a-f0-9]{64}$/;
const VENUES=["BINANCE_USDM","HYPERLIQUID"] as const;
const symbols=["BTC","ETH","SOL"];
const med=(x:number[]):number|null=>{if(!x.length)return null;const arr=[...x].sort((a,b)=>a-b),k=Math.floor(arr.length/2);return arr.length%2?arr[k]!:(arr[k-1]!+arr[k]!)/2;};
export function parseH024Protocol(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const r=raw as H024ProtocolRow;
 const a=validStamp(r.registered_at),b=validStamp(r.first_eligible_created_at);
 const rules=r.frozen_rules;
 if(r.protocol_id!==H024_ID||a===null||b===null||b<a+120_000||b>a+300_000||
  r.independent_exchange_signature!==false||r.executed_order!==false||r.validated_alpha!==false||
  !rules||typeof rules!=="object"||Array.isArray(rules)||
  JSON.stringify((rules as Record<string,unknown>)["assetUniverse"])!==JSON.stringify(symbols)||
  JSON.stringify((rules as Record<string,unknown>)["publicVenues"])!==JSON.stringify(VENUES)||
  (rules as Record<string,unknown>)["postEventAgeMaxSeconds"]!==180||
  (rules as Record<string,unknown>)["providerFreshnessMaxSeconds"]!==15||
  (rules as Record<string,unknown>)["venueIndependentSignature"]!==false)return null;
 return {registeredAt:a,firstEligibleAt:b};
}
export function projectH024(protocol:unknown,rows:readonly H024RawQuote[],h021:H021Report|null,now=Date.now()):H024Report{
 const base:H024Report={
  status:"NOT_REGISTERED",registeredAt:null,firstEligibleAt:null,eligibleSignals:0,
  possibleVenues:0,captured:0,invalid:0,missing:0,
  quoteCountByVenue:{BINANCE_USDM:0,HYPERLIQUID:0},
  medianSpreadBps:{BINANCE_USDM:null,HYPERLIQUID:null},
  witnesses:[],signedByExchange:false,atDecisionTime:false,executedTrades:false,validatedAlpha:false,
 };
 if(protocol===null||protocol===undefined)return base;
 const registered=parseH024Protocol(protocol);
 if(!registered)return{...base,status:"INVALID_REGISTRATION"};
 if(!h021||h021.status==="INVALID_PROTOCOL"||h021.status==="INVALID_RECEIPTS")
  return{...base,...registered,status:"AWAITING_QUOTES"};
 const eligible=h021.receipts.filter(x=>x.publishedAt>=registered.firstEligibleAt);
 const byId=new Map(eligible.map(x=>[x.proofId,x]));
 const found=new Set<string>();let invalid=0;
 const witnesses:H024Witness[]=[];
 for(const raw of rows.slice(0,500)){
  const src=byId.get(String(raw.proof_id));
  const venue=raw.venue as H024Venue;
  const provider=validStamp(raw.provider_time),captured=validStamp(raw.captured_at);
  const bid=number(raw.bid_price),ask=number(raw.ask_price);
  const bidQuantity=number(raw.bid_quantity),askQuantity=number(raw.ask_quantity);
  const spread=number(raw.spread_bps);
  const key=String(raw.proof_id)+"_"+venue;
  if(!src||!VENUES.includes(venue)||raw.protocol_id!==H024_ID||
   !ID.test(String(raw.proof_id))||raw.symbol!==src.symbol||
   provider===null||captured===null||captured>now+5000||
   provider<src.publishedAt||captured<src.publishedAt+5000||
   captured-src.publishedAt>180_000||captured-provider>15_000||provider-captured>3000||
   ![bid,ask,bidQuantity,askQuantity,spread].every(Number.isFinite)||
   bid<=0||ask<bid||bidQuantity<=0||askQuantity<=0||
   spread<0||spread>1000||Math.abs(10000*(ask-bid)/((ask+bid)/2)-spread)>0.000001||
   typeof raw.body_sha256!=="string"||!HASH.test(raw.body_sha256)||
   raw.evidence_label!=="POST_EVENT_PUBLIC_BOOK_NOT_FILL"||
   raw.exchange_signed!==false||raw.executed_order!==false||raw.validated_alpha!==false||
   found.has(key)){
    invalid++;continue;
  }
  found.add(key);witnesses.push({proofId:src.proofId,symbol:src.symbol,venue,
    providerTime:provider,capturedTime:captured,eventPublicationTime:src.publishedAt,
    lagSeconds:(captured-src.publishedAt)/1000,
    bid,ask,bidQuantity,askQuantity,spreadBps:spread,sha256:raw.body_sha256});
 }
 witnesses.sort((a,b)=>b.capturedTime-a.capturedTime);
 const quoteCountByVenue={BINANCE_USDM:witnesses.filter(x=>x.venue==="BINANCE_USDM").length,
  HYPERLIQUID:witnesses.filter(x=>x.venue==="HYPERLIQUID").length};
 const possible=eligible.length*2;
 return{...base,...registered,eligibleSignals:eligible.length,possibleVenues:possible,
  captured:witnesses.length,missing:Math.max(0,possible-witnesses.length),invalid,
  quoteCountByVenue,
  medianSpreadBps:{BINANCE_USDM:med(witnesses.filter(x=>x.venue==="BINANCE_USDM").map(x=>x.spreadBps)),
   HYPERLIQUID:med(witnesses.filter(x=>x.venue==="HYPERLIQUID").map(x=>x.spreadBps))},
  witnesses,
  status:invalid?"BAD_RECEIPTS":!eligible.length?"NO_NEW_FUTURE_EVENTS":witnesses.length?"OBSERVED":"AWAITING_QUOTES",
 };
}
