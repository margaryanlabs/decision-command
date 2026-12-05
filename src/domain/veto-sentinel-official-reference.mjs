/** Current official reference projection, not a historical point-in-time archive.
 * Upstream must use the existing server-only V3 adapter and rights policy.
 * No synthetic timestamps for reference dates, cross-market joins or risk score. */
const stamp=n=>Number.isSafeInteger(n)&&n>=1e12&&n<=4102444800000;
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const num=x=>typeof x==="number"&&Number.isFinite(x);
const day=86400000;
const fail=reason=>({state:"INSUFFICIENT_DATA",reason,score:null,tradeAuthorized:false,commercialReady:false});
function dateLabel(s,cap,now,maxDays){
 if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const t=Date.parse(s+"T00:00:00Z");
 return stamp(t)&&new Date(t).toISOString().slice(0,10)===s&&t<=cap&&now-t<=maxDays*day;
}
function projectOfficialReference(context,request,rights,now){
 if(!request||!["FX_REFERENCE","TREASURY_CURVE"].includes(request.kind)||!stamp(now)||!rights||rights.allowed!==true||typeof rights.reviewId!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(rights.reviewId)||!stamp(rights.expiresMs)||rights.expiresMs<=now)return fail("RIGHTS_NOT_ADMITTED");
 const c=context,fx=request.kind==="FX_REFERENCE";
 if(!c||c.source!==(fx?"ECB_REFERENCE":"US_TREASURY_PAR")||c.version!==(fx?"financial-fx-reference-v1":"financial-treasury-reference-v1")||c.task!==(fx?"FX_RESEARCH":"TREASURY_CURVE")||c.archiveState!=="NOT_PERSISTED"||c.receiptBasis!=="NORMALIZED_CAPTURE"||c.authorizesTrade!==false||!hash(c.receiptId)||!stamp(c.captureMs)||c.captureMs>now||now-c.captureMs>(fx?10800000:5400000)||!dateLabel(c.date,c.captureMs,now,fx?7:8))return fail("REFERENCE_UNAVAILABLE");
 let scope,values;
 if(fx){
  const s=request.symbol;
  if(typeof s!=="string"||!/^[A-Z]{6}$/.test(s)||s.slice(0,3)===s.slice(3)||c.symbol!==s||c.instrumentId!=="fx:otc:"+s.slice(0,3)+"-"+s.slice(3)||c.baseCurrency!==s.slice(0,3)||c.quoteCurrency!==s.slice(3)||c.priceBasis!=="ECB_DAILY_REFERENCE"||!num(c.rate)||c.rate<=0||!Number.isSafeInteger(c.observations)||c.observations<20||c.observations>120||!num(c.changePct)||c.changePct<=-100||!(c.return20Pct===null||num(c.return20Pct)&&c.return20Pct> -100))return fail("FX_SCOPE_OR_VALUE_MISMATCH");
  scope={profile:"FX_REFERENCE",instrumentId:c.instrumentId,baseCurrency:c.baseCurrency,quoteCurrency:c.quoteCurrency};
  values=[{name:"referenceRate",unit:"QUOTE_PER_BASE",value:c.rate},{name:"oneObservationReturnPct",unit:"PERCENT",value:c.changePct}];
  if(c.return20Pct!==null)values.push({name:"twentyObservationReturnPct",unit:"PERCENT",value:c.return20Pct});
 }else{
  if(c.scope!=="US_TREASURY_CURRENT"||c.basis!=="US_TREASURY_PAR_YIELDS"||![c.twoYearPct,c.tenYearPct].every(v=>num(v)&&v>=-5&&v<=30)||!num(c.spreadBps)||c.spreadBps!==Math.round((c.tenYearPct-c.twoYearPct)*10000)/100||c.shape!==(c.spreadBps<0?"INVERTED":c.spreadBps>0?"POSITIVE":"FLAT"))return fail("TREASURY_SCOPE_OR_VALUE_MISMATCH");
  scope={profile:"RATE_CURVE_REFERENCE",curve:"US_TREASURY_PAR",currency:"USD"};
  values=[{name:"twoYearYieldPct",unit:"PERCENT",value:c.twoYearPct},{name:"tenYearYieldPct",unit:"PERCENT",value:c.tenYearPct},{name:"spread2s10sBps",unit:"BPS",value:c.spreadBps}];
 }
 return {state:"CURRENT_REFERENCE",modelVersion:"sentinel-official-reference-v0.1",scope,source:c.source,referenceDate:c.date,captureMs:c.captureMs,sourcePublicationAt:null,eventAt:null,availableAt:null,receiptId:c.receiptId,rightsReviewId:rights.reviewId,receiptBasis:"NORMALIZED_CAPTURE",archiveState:"NOT_PERSISTED",values,coverage:"PARTIAL",historicalReplay:false,executableQuote:false,causalClaim:false,score:null,commercialReady:false,tradeAuthorized:false};
}
export {projectOfficialReference};
