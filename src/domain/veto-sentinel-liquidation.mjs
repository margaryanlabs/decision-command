// Research only: normalized source adapter contract, not proof of raw bytes or coverage.
import {admit} from "./veto-sentinel-research.mjs";
function int(x){return Number.isSafeInteger(x)&&x>0}

function pos(x){return typeof x==="number"&&Number.isFinite(x)&&x>0}

function str(x){return typeof x==="string"&&x.trim().length>0}

function fail(reason){return {state:"INSUFFICIENT_DATA",reason,score:null,cascadeConfirmed:false,tradeAuthorized:false,modelVersion:"sentinel-liquidation-research-v0.2"}}

function matches(a,b){return ["instrumentId","venue","profile","assetClass","marketType","quoteCurrency","contractSpecId","sourceId","session","calendar","rightsReceiptId"].every(k=>a[k]===b[k])}

function liquidationResearch(manifest,events,policy){
 // Upstream must verify archived source bytes, source-specific semantics, rights and manifest membership.
 // A transport-complete window is not a complete exchange liquidation census.
 if(!manifest||!policy||!Array.isArray(events)||events.length>10000)return fail("INVALID_BATCH");
 const {cutoff,maxAgeMs,windowMs,priceBinTicks}=policy;
 if(!int(windowMs)||windowMs>3600000||!int(priceBinTicks)||priceBinTicks>100000)return fail("INVALID_POLICY");
 const e=manifest.receipt;
 if(admit(e,cutoff,maxAgeMs)!=="ADMITTED")return fail("MANIFEST_NOT_ADMITTED");
 if(e.observationKind!=="LIQUIDATION_EXECUTION_WINDOW"||["HYPERLIQUID_L2","HYPERLIQUID_TRADES","BINANCE_USDM_TRADE_KLINE"].includes(e.sourceId)||manifest.sourceSemantics?.executionIdentity!=="STABLE_EXECUTION_ID"||manifest.sourceSemantics?.quantityMeaning!=="INCREMENTAL_FILLED_BASE"||manifest.sourceSemantics?.sideMeaning!=="LIQUIDATED_POSITION_SIDE"||!str(manifest.sourceSemantics?.approvalReceiptId)||manifest.sourceSemantics?.sourceId!==e.sourceId)return fail("SOURCE_SEMANTICS_NOT_ADMITTED");
 if(!["CRYPTO_PERPETUAL","CRYPTO_FUTURE"].includes(e.profile)||manifest.contractModel!=="LINEAR_BASE_QUANTITY"||!pos(manifest.tickSize)||manifest.kind!=="OBSERVED_LIQUIDATION_EXECUTIONS"||!str(manifest.streamEpoch)||manifest.transportContinuous!==true||e.coverage!=="PARTIAL")return fail("UNSUPPORTED_OR_UNVERIFIED_MANIFEST");
 const end=e.eventAt,start=end-2*windowMs,mid=end-windowMs;
 if(!int(start)||manifest.startAt!==start||manifest.endAt!==end||manifest.eventCount!==events.length||!Array.isArray(manifest.eventEvidenceIds)||manifest.eventEvidenceIds.length!==events.length)return fail("WINDOW_MISMATCH");
 const membership=new Set(manifest.eventEvidenceIds);
 if(membership.size!==events.length||membership.has(e.evidenceId))return fail("INVALID_MEMBERSHIP");
 const seen=new Set(),ids=new Set(),bins=new Map();
 const windows=[{longQuote:0,shortQuote:0,count:0},{longQuote:0,shortQuote:0,count:0}];
 for(const row of events){
  if(!row||admit(row.receipt,cutoff,maxAgeMs)!=="ADMITTED")return fail("EVENT_NOT_ADMITTED");
  const q=row.receipt;
  if(q.observationKind!=="LIQUIDATION_EXECUTION"||row.sourceSemanticsReceiptId!==manifest.sourceSemantics.approvalReceiptId||!matches(e,q)||q.coverage!=="PARTIAL"||row.streamEpoch!==manifest.streamEpoch||row.kind!=="OBSERVED_LIQUIDATION_EXECUTION"||row.quantityUnit!=="BASE_FILLED"||!["LONG","SHORT"].includes(row.liquidatedPositionSide)||!str(row.executionId)||!membership.has(q.evidenceId)||q.availableAt>e.availableAt||q.eventAt<start||q.eventAt>=end||!int(row.priceTicks)||!pos(row.filledBaseQuantity))return fail("EVENT_CONTRACT_MISMATCH");
  if(seen.has(row.executionId)||ids.has(q.evidenceId))return fail("DUPLICATE_EXECUTION");
  seen.add(row.executionId);ids.add(q.evidenceId);
  const price=row.priceTicks*manifest.tickSize,notional=price*row.filledBaseQuantity;
  if(!pos(price)||!pos(notional))return fail("INVALID_NOTIONAL");
  const w=windows[q.eventAt<mid?0:1],side=row.liquidatedPositionSide==="LONG"?"longQuote":"shortQuote";
  w[side]+=notional;w.count++;
  const bin=Math.floor(row.priceTicks/priceBinTicks)*priceBinTicks;
  if(!Number.isSafeInteger(bin+priceBinTicks)||!Number.isFinite((bin+priceBinTicks)*manifest.tickSize))return fail("INVALID_PRICE_BIN");
  const b=bins.get(bin)||{lowerTickInclusive:bin,upperTickExclusive:bin+priceBinTicks,longQuote:0,shortQuote:0,count:0};
  b[side]+=notional;b.count++;bins.set(bin,b);
  if(!Number.isFinite(w.longQuote+w.shortQuote)||!Number.isFinite(b.longQuote+b.shortQuote))return fail("NONFINITE_AGGREGATE");
 }
 const seconds=windowMs/1000;
 const summaries=windows.map(w=>({...w,observedQuote:w.longQuote+w.shortQuote,velocityQuotePerSecond:(w.longQuote+w.shortQuote)/seconds}));
 const acceleration=(summaries[1].velocityQuotePerSecond-summaries[0].velocityQuotePerSecond)/seconds;
 if(!summaries.every(w=>Number.isFinite(w.velocityQuotePerSecond))||!Number.isFinite(acceleration))return fail("NONFINITE_DYNAMICS");
 return {state:events.length?"OBSERVED_SAMPLE":"NO_OBSERVED_EXECUTIONS_IN_FEED",reason:"PARTIAL_SOURCE_NOT_MARKET_TOTAL",modelVersion:"sentinel-liquidation-research-v0.2",instrumentId:e.instrumentId,venue:e.venue,sourceId:e.sourceId,quoteCurrency:e.quoteCurrency,coverage:"PARTIAL",evidenceId:e.evidenceId,eventEvidenceIds:[...ids].sort(),startAt:start,endAt:end,windowMs,previous:summaries[0],current:summaries[1],accelerationQuotePerSecondSquared:acceleration,observedPriceBins:[...bins.values()].sort((a,b)=>a.lowerTickInclusive-b.lowerTickInclusive),tickSize:manifest.tickSize,estimatedPressureZones:null,score:null,cascadeConfirmed:false,tradeAuthorized:false};
}
export {liquidationResearch};
