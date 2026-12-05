// Research only; no feed, calendar verification, authorization, calibrated score or trade authority.
import {admit} from "./veto-sentinel-research.mjs";
function finite(x){return typeof x==="number"&&Number.isFinite(x)}

function pos(x){return finite(x)&&x>0}

function str(x){return typeof x==="string"&&x.trim().length>0}

function stamp(x){return Number.isSafeInteger(x)&&x>0}

function fail(reason){return {state:"INSUFFICIENT_DATA",reason,score:null,tradeAuthorized:false,modelVersion:"sentinel-multiasset-research-v0.3"}}

function same(a,b){return ["profile","instrumentId","assetClass","marketType","venue","sourceId","quoteCurrency","contractSpecId","calendar","rightsReceiptId"].every(k=>a[k]===b[k])}

function priceFeature(a,b,policy){
 // A trusted upstream calendar and raw observation adapter are mandatory.
 if(!a||!b||!policy||admit(a.receipt,policy.cutoff,policy.maxAgeMs)!=="ADMITTED"||admit(b.receipt,policy.cutoff,policy.maxAgeMs)!=="ADMITTED")return fail("RECEIPT_NOT_ADMITTED");
 const x=a.receipt,y=b.receipt;
 if(!same(x,y)||x.evidenceId===y.evidenceId||x.eventAt>=y.eventAt||!str(a.calendarReceiptId)||a.calendarReceiptId!==b.calendarReceiptId||!str(a.seriesId)||a.seriesId!==b.seriesId||!stamp(a.slot)||!stamp(b.slot)||b.slot-a.slot!==1||a.closed!==true||b.closed!==true||a.kind!==b.kind||a.unit!==b.unit||a.basis!==b.basis)return fail("INCOMPATIBLE_SERIES");
 const p=x.profile;
 let metric,value;
 if(["EQUITY","ETF","EQUITY_INDEX","FX_SPOT","PRECIOUS_METAL","CRYPTO_SPOT","CRYPTO_PERPETUAL"].includes(p)){
  const basis={EQUITY:"POINT_IN_TIME_SPLIT_ADJUSTED_PRICE",ETF:"POINT_IN_TIME_SPLIT_ADJUSTED_PRICE",EQUITY_INDEX:"PRICE_INDEX",FX_SPOT:"SPOT_QUOTE_PER_BASE",PRECIOUS_METAL:"SPOT_QUOTE_PER_UNIT",CRYPTO_SPOT:"SPOT_TRADE_PRICE",CRYPTO_PERPETUAL:"SAME_CONTRACT_MARK_PRICE"}[p];
  if(a.kind!=="CLOSED_PRICE"||a.unit!=="QUOTE_PER_UNIT"||a.basis!==basis||!pos(a.value)||!pos(b.value))return fail("INVALID_PRICE_BASIS");
  if(p==="FX_SPOT"&&(!str(a.baseCurrency)||a.baseCurrency!==b.baseCurrency||a.baseCurrency===x.quoteCurrency))return fail("FX_CONVENTION_MISMATCH");
  metric="logPriceReturn";value=Math.log(b.value)-Math.log(a.value);
 }else if(["FX_FUTURE","INDEX_FUTURE","COMMODITY_FUTURE","CRYPTO_FUTURE"].includes(p)){
  if(a.kind!=="CLOSED_PRICE"||a.unit!=="QUOTE_PER_UNIT"||a.basis!=="SAME_EXPIRY_SETTLEMENT"||!stamp(a.expiryAt)||a.expiryAt!==b.expiryAt||y.eventAt>=b.expiryAt||!finite(a.value)||!finite(b.value))return fail("INVALID_FUTURES_CONTRACT");
  // Absolute price change remains defined for zero and negative settlements.
  metric="settlementPriceChange";value=b.value-a.value;
 }else if(p==="FIXED_INCOME"||p==="RATE_DERIVATIVE"){
  if(a.kind!=="OBSERVED_YIELD"||a.unit!=="DECIMAL_RATE"||a.basis!=="SAME_INSTRUMENT_YIELD"||!finite(a.value)||!finite(b.value)||a.value<=-1||b.value<=-1)return fail("INVALID_RATE_BASIS");
  metric="yieldChangeBps";value=(b.value-a.value)*10000;
 }else if(p==="OPTION"){
  if(a.kind!=="OBSERVED_IMPLIED_VOLATILITY"||a.unit!=="DECIMAL_VOLATILITY"||a.basis!=="SAME_OPTION_CONTRACT_IV"||!pos(a.value)||!pos(b.value)||!stamp(a.expiryAt)||a.expiryAt!==b.expiryAt||y.eventAt>=b.expiryAt||!str(a.underlyingId)||a.underlyingId!==b.underlyingId||!pos(a.strike)||a.strike!==b.strike||!["CALL","PUT"].includes(a.optionSide)||a.optionSide!==b.optionSide||!str(a.ivMethod)||a.ivMethod!==b.ivMethod)return fail("INVALID_OPTION_CONTRACT");
  metric="impliedVolChangePoints";value=(b.value-a.value)*100;
 }else return fail("UNSUPPORTED_PROFILE");
 if(!finite(value))return fail("NONFINITE_FEATURE");
 return {state:"OBSERVED_FEATURE",reason:"DESCRIPTIVE_NOT_FORECAST",modelVersion:"sentinel-multiasset-research-v0.3",instrumentId:x.instrumentId,profile:p,venue:x.venue,sourceId:x.sourceId,quoteCurrency:x.quoteCurrency,calendar:x.calendar,calendarReceiptId:a.calendarReceiptId,seriesId:a.seriesId,fromSlot:a.slot,toSlot:b.slot,startAt:x.eventAt,endAt:y.eventAt,availableAt:Math.max(x.availableAt,y.availableAt),evidenceIds:[x.evidenceId,y.evidenceId],coverage:x.coverage==="PARTIAL"||y.coverage==="PARTIAL"?"PARTIAL":"SOURCE_COMPLETE",metric,value,score:null,tradeAuthorized:false};
}

function stats(pairs,threshold){
 const n=pairs.length;
 const mx=pairs.reduce((s,p)=>s+p[0],0)/n,my=pairs.reduce((s,p)=>s+p[1],0)/n;
 let xx=0,yy=0,xy=0,downX=0,downY=0,both=0;
 for(const [x,y] of pairs){xx+=(x-mx)**2;yy+=(y-my)**2;xy+=(x-mx)*(y-my);if(x<=threshold)downX++;if(y<=threshold)downY++;if(x<=threshold&&y<=threshold)both++}
 const corr=xx>0&&yy>0?xy/Math.sqrt(xx)/Math.sqrt(yy):null;
 if(![xx,yy,xy].every(finite)||corr!==null&&!finite(corr))return null;
 return {samples:n,correlation:corr===null?null:Math.max(-1,Math.min(1,corr)),sampleVolA:Math.sqrt(xx/(n-1)),sampleVolB:Math.sqrt(yy/(n-1)),downCountA:downX,downCountB:downY,jointDownCount:both,jointDownFrequency:both/n,conditionalDownBGivenA:downX?both/downX:null};
}

function contagionResearch(left,right,policy){
 if(!policy||!Array.isArray(left)||!Array.isArray(right)||!Number.isSafeInteger(policy.window)||policy.window<20||policy.window>250||!finite(policy.downThreshold)||policy.downThreshold>=0||!stamp(policy.intervalMs)||!stamp(policy.cutoff)||!stamp(policy.maxLatestAgeMs)||left.length!==2*policy.window+1||right.length!==left.length)return fail("INVALID_RESEARCH_WINDOW");
 const pairs=[],evidence=new Set();
 if(!left[0]?.receipt||!right[0]?.receipt||left[0].receipt.instrumentId===right[0].receipt.instrumentId||left[0].receipt.quoteCurrency!==right[0].receipt.quoteCurrency)return fail("INSTRUMENT_OR_CURRENCY_MISMATCH");
 for(let i=1;i<left.length;i++){
  const a=priceFeature(left[i-1],left[i],policy),b=priceFeature(right[i-1],right[i],policy);
  if(a.state!=="OBSERVED_FEATURE"||b.state!=="OBSERVED_FEATURE"||a.metric!=="logPriceReturn"||b.metric!=="logPriceReturn"||a.startAt!==b.startAt||a.endAt!==b.endAt||a.endAt-a.startAt!==policy.intervalMs||a.calendarReceiptId!==b.calendarReceiptId)return fail("UNALIGNED_OR_UNSUPPORTED_RETURNS");
  if(i===1){for(const id of [a.evidenceIds[0],b.evidenceIds[0]]){if(evidence.has(id))return fail("DUPLICATE_EVIDENCE");evidence.add(id)}}
  for(const id of [a.evidenceIds[1],b.evidenceIds[1]]){if(evidence.has(id))return fail("DUPLICATE_EVIDENCE");evidence.add(id)}
  pairs.push([a.value,b.value]);
 }
 const endAt=left.at(-1).receipt.eventAt;
 if(policy.cutoff-endAt>policy.maxLatestAgeMs)return fail("STALE_LATEST_PAIR");
 const previous=stats(pairs.slice(0,policy.window),policy.downThreshold),current=stats(pairs.slice(policy.window),policy.downThreshold);
 if(!previous||!current)return fail("NONFINITE_STATISTICS");
 return {state:"OBSERVED_ASSOCIATION",modelVersion:"sentinel-multiasset-research-v0.3",reason:"DESCRIPTIVE_ASSOCIATION_NOT_CAUSAL",instrumentA:left[0].receipt.instrumentId,instrumentB:right[0].receipt.instrumentId,quoteCurrency:left[0].receipt.quoteCurrency,intervalMs:policy.intervalMs,downThreshold:policy.downThreshold,startAt:left[0].receipt.eventAt,endAt,evidenceIds:[...evidence],previous,current,correlationChange:previous.correlation===null||current.correlation===null?null:current.correlation-previous.correlation,coverage:[...left,...right].some(v=>v.receipt.coverage==="PARTIAL")?"PARTIAL":"SOURCE_COMPLETE",score:null,causalClaim:false,tradeAuthorized:false};
}
export {priceFeature,contagionResearch};
