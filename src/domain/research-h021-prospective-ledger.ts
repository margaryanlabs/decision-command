/**
 * H021 — DB-clock future-event registration, distinct from H020 retrospective case selection.
 * A public DB receipt is NOT independent exchange attestation or evidence of executed trading.
 */
import {H020_MINUTE,H020_LOOKBACK_MS,H020_COOLDOWN_MS,H020_MAX_PER_SIDE,type H020Event,type H020Symbol} from "./research-h020-event-minute.ts";

export const H021_ID="VETO-H021-PROSPECTIVE-PUBLISHED-TRANSITIONS-V1" as const;
export type H021ProtocolRaw={
 protocol_id?:unknown;registered_at?:unknown;first_eligible_created_at?:unknown;
 captured_source?:unknown;frozen_controls?:unknown;independent_market_capture?:unknown;
 external_source_attested?:unknown;validated_alpha?:unknown;trading_enabled?:unknown;
};
export type H021ReceiptRaw={
 proof_id?:unknown;protocol_id?:unknown;proof_slug?:unknown;symbol?:unknown;
 direction?:unknown;ledger_observed_at?:unknown;ledger_created_at?:unknown;
 captured_at?:unknown;summary_code?:unknown;model_version?:unknown;
 ledger_fingerprint?:unknown;receipt_type?:unknown;
 external_market_capture?:unknown;validated_alpha?:unknown;trading_enabled?:unknown;
};
export type H021Receipt={
 proofId:string;slug:string;symbol:H020Symbol;
 direction:"WAIT_TO_VETO"|"VETO_TO_WAIT";
 observedAt:number;publishedAt:number;capturedAt:number;reason:string;
 fingerprint:string;latencySec:number;
};
export type H021Report={
 status:"NOT_REGISTERED"|"AWAITING_FUTURE_EVENTS"|"CAPTURING_NEW_EVENTS"|"INVALID_PROTOCOL"|"INVALID_RECEIPTS";
 registeredAt:number|null;firstEligibleAt:number|null;
 received:number;accepted:number;rejected:number;duplicates:number;
 eligibleFor60m:number;stillMaturing:number;outsideMarketHistory:number;
 receipts:H021Receipt[];cases:H020Event[];
 externalMarketAttested:false;executedTrades:false;independentHoldout:false;validatedAlpha:false;
};
const isRecord=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const time=(x:unknown)=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}[T ]/.test(x)&&Number.isFinite(Date.parse(x))?Date.parse(x):null;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SAFE=/^[a-z0-9-]{5,120}$/;
const HEX=/^[a-f0-9]{64}$/;
const SAFE_REASON=/^[A-Z0-9_]{2,120}$/;
const SYMBOLS=["BTC","ETH","SOL"];
const ORDERED_DIRECTIONS=["WAIT_TO_VETO","VETO_TO_WAIT"];
export function validateH021Protocol(v:unknown){
 if(!isRecord(v)||v["protocol_id"]!==H021_ID||v["captured_source"]!=="VETO_PUBLIC_LEDGER_UNATTESTED"||
 v["independent_market_capture"]!==false||v["external_source_attested"]!==false||
 v["validated_alpha"]!==false||v["trading_enabled"]!==false||
 !isRecord(v["frozen_controls"]))return null;
 const reg=time(v["registered_at"]),first=time(v["first_eligible_created_at"]);
 const frozen=v["frozen_controls"];
 if(reg===null||first===null||first<reg+120_000||first>reg+300_000||
 frozen["event_source"]!=="public.veto_live_decision_history"||
 frozen["event_kind"]!=="DECISION_CHANGED"||
 JSON.stringify(frozen["universe"])!==JSON.stringify(SYMBOLS)||
 JSON.stringify(frozen["directions"])!==JSON.stringify(ORDERED_DIRECTIONS)||
 frozen["capture"]!=="ALL_MATCHING_NEW_EVENTS_NOT_SAMPLED"||
 frozen["first_eligible_delay_seconds"]!==120||
 frozen["max_db_receipt_lag_seconds"]!==120||
 frozen["max_observation_to_publication_seconds"]!==120||
 frozen["min_age_before_db_receipt_seconds"]!==15||
 frozen["external_market_capture"]!==false||
 frozen["statistically_validated"]!==false||
 frozen["source_attested"]!==false||
 frozen["live_trading_enabled"]!==false||
 frozen["paper_trading_enabled"]!==false)return null;
 return{registeredAt:reg,firstEligibleAt:first};
}
export function parseH021Receipt(v:H021ReceiptRaw,first:number,now=Date.now()):H021Receipt|null{
 const pub=time(v?.ledger_created_at),source=time(v?.ledger_observed_at),captured=time(v?.captured_at);
 if(!v||v.protocol_id!==H021_ID||
 typeof v.proof_id!=="string"||!UUID.test(v.proof_id)||
 typeof v.proof_slug!=="string"||!SAFE.test(v.proof_slug)||
 !SYMBOLS.includes(String(v.symbol))||
 !ORDERED_DIRECTIONS.includes(String(v.direction))||
 typeof v.summary_code!=="string"||!SAFE_REASON.test(v.summary_code)||
 typeof v.ledger_fingerprint!=="string"||!HEX.test(v.ledger_fingerprint)||
 v.receipt_type!=="DB_CLOCK_NEW_PUBLIC_LEDGER_EVENT"||
 v.external_market_capture!==false||v.validated_alpha!==false||v.trading_enabled!==false||
 pub===null||source===null||captured===null||
 pub<first||pub>now||source>pub||pub-source>120_000||
 captured<pub+15_000||captured-pub>120_000||captured>now+30_000)return null;
 return{proofId:v.proof_id,slug:v.proof_slug,symbol:v.symbol as H020Symbol,
  direction:v.direction as H021Receipt["direction"],observedAt:source,publishedAt:pub,
  capturedAt:captured,reason:v.summary_code,fingerprint:v.ledger_fingerprint,
  latencySec:(captured-pub)/1000};
}
export function projectH021(protocol:unknown,raw:readonly H021ReceiptRaw[],now=Date.now()):H021Report{
 const base:H021Report={status:"NOT_REGISTERED",registeredAt:null,firstEligibleAt:null,
  received:raw.length,accepted:0,rejected:0,duplicates:0,eligibleFor60m:0,
  stillMaturing:0,outsideMarketHistory:0,receipts:[],cases:[],
  externalMarketAttested:false,executedTrades:false,independentHoldout:false,validatedAlpha:false};
 if(protocol===null||protocol===undefined)return base;
 const check=validateH021Protocol(protocol);
 if(!check)return{...base,status:"INVALID_PROTOCOL"};
 const seenIds=new Set<string>(),seenSlugs=new Set<string>();
 const accepted:H021Receipt[]=[];let rejected=0,duplicates=0;
 for(const value of raw.slice(0,500)){
  const parsed=parseH021Receipt(value,check.firstEligibleAt,now);
  if(!parsed){rejected++;continue;}
  if(seenIds.has(parsed.proofId)||seenSlugs.has(parsed.slug)){duplicates++;continue;}
  seenIds.add(parsed.proofId);seenSlugs.add(parsed.slug);accepted.push(parsed);
 }
 accepted.sort((a,b)=>b.publishedAt-a.publishedAt||a.slug.localeCompare(b.slug));
 const mature=accepted.filter(x=>now>=Math.ceil(x.publishedAt/60_000)*60_000+61*60_000+5000);
 // 70h rolling provider availability applies to all venues for comparability;
 // older DB receipts remain auditable but are NOT silently treated as price observations.
 const selectable:H020Event[]=[];
 for(const r of mature){
  // H021 is already server-validated against its immutable prospective DB
  // receipt; H020's *historical publisher* parser is a different input contract.
  // Repeat H020's exact time bounds without making a second claim of provenance.
  const entryMinute=(Math.floor(r.publishedAt/H020_MINUTE)+1)*H020_MINUTE;
  if(r.publishedAt<now-H020_LOOKBACK_MS||
     entryMinute+60*H020_MINUTE+5000>now)continue;
  selectable.push({
   slug:r.slug,symbol:r.symbol,publishedMs:r.publishedAt,
   observedMs:r.observedAt,direction:r.direction,
   decision:r.direction==="WAIT_TO_VETO"?"VETO":"WAIT",
   reason:r.reason,entryMinute,
  });
 }
 const countBySymbol:Record<H020Symbol,Record<"WAIT_TO_VETO"|"VETO_TO_WAIT",number>>={
  BTC:{WAIT_TO_VETO:0,VETO_TO_WAIT:0},ETH:{WAIT_TO_VETO:0,VETO_TO_WAIT:0},SOL:{WAIT_TO_VETO:0,VETO_TO_WAIT:0},
 };
 const selected:H020Event[]=[];
 for(const e of selectable){
  if(countBySymbol[e.symbol][e.direction]>=H020_MAX_PER_SIDE)continue;
  if(selected.some(y=>y.symbol===e.symbol&&Math.abs(e.entryMinute-y.entryMinute)<H020_COOLDOWN_MS))continue;
  selected.push(e);countBySymbol[e.symbol][e.direction]++;
 }
 selected.sort((a,b)=>a.publishedMs-b.publishedMs);
 const truncated=raw.length>500?raw.length-500:0;
 return{...base,...check,received:raw.length,
  status:rejected>0?"INVALID_RECEIPTS":accepted.length?"CAPTURING_NEW_EVENTS":"AWAITING_FUTURE_EVENTS",
  accepted:accepted.length,rejected:rejected+truncated,duplicates,
  receipts:accepted,eligibleFor60m:selectable.length,
  stillMaturing:accepted.length-mature.length,
  outsideMarketHistory:mature.length-selectable.length,
  cases:selected};
}
export function serializeH021(report:H021Report,createdAt=new Date().toISOString()){
 return{schema:"veto-h021-forward-transition-db-receipts-v1",createdAt,
  researchStatus:"FUTURE_DB_EVENT_CAPTURE_ONLY__MARKET_DATA_FETCHED_LATER_UNATTESTED",
  safeguards:{
   receiptClock:"database clock, immutable append-only after preregistration; 15-120 sec following event publication",
   eventUniverse:"BTC ETH SOL, all new direct WAIT↔VETO changes (not hindsight winners)",
   sourceIntegrity:"VETO publisher event fingerprint, NOT independent exchange signature",
   laterMarketJoin:"optional user-initiated fresh 60x 1m public candles; NOT captured at event time",
   executionAuthority:"NONE",validatedAlpha:false,
  },report};
}
