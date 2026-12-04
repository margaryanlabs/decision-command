/**
 * H023 / public prospective source-capture status. Counts reflect only DB
 * append-only, DB-clock-stamped new provider-reported hourly candles.
 * Presence is not exchange-signed provenance, forecast issuance or alpha.
 */
export type H023Source={
  venue:"COINBASE"|"OKX";instrument:"BTC-USD"|"BTC-USDT";
  observations:number;lastBarOpen:string|null;lastIngestedAt:string|null;
};
export type H023CaptureStatus={
 schemaVersion:1;protocol:"veto-h023-external-capture-v1";
 experimentId:"H022_BTC_ABSLOG_8_VS_32_1H_CROSS_VENUE_V1";
 sourceAuthority:"PROVIDER_PUBLIC_API_UNATTESTED";
 researchAuthority:"NOT_VALIDATED";liveTradingEnabled:false;
 sourceClock:string;windowStart:"2026-10-11T00:00:00Z";
 windowEndExclusive:"2026-12-10T00:00:00Z";
 runStatus:"OPT_IN_COLLECTION_NOT_CERTIFIED";
 venues:[H023Source,H023Source];
};
export type H023Coverage={
  observed:number;eligibleHoursElapsed:number;
  coveragePct:number;missingOrNotYetCaptured:number;
  anyEvidence:boolean;verifiedTradingEdge:false;
};
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const integer=(x:unknown):x is number=>Number.isSafeInteger(x)&&Number(x)>=0;
const date=(x:unknown):x is string=>typeof x==="string"&&Number.isFinite(Date.parse(x));
const EXPECTED_VENUES=["COINBASE","OKX"];
const SOURCE_START=Date.parse("2026-10-11T00:00:00Z"),SOURCE_END=Date.parse("2026-12-10T00:00:00Z");
export function parseH023Status(v:unknown):H023CaptureStatus{
 if(!obj(v)||v["schemaVersion"]!==1||v["protocol"]!=="veto-h023-external-capture-v1"||
  v["experimentId"]!=="H022_BTC_ABSLOG_8_VS_32_1H_CROSS_VENUE_V1"||
  v["sourceAuthority"]!=="PROVIDER_PUBLIC_API_UNATTESTED"||
  v["researchAuthority"]!=="NOT_VALIDATED"||
  v["liveTradingEnabled"]!==false||
  v["runStatus"]!=="OPT_IN_COLLECTION_NOT_CERTIFIED"||
  v["windowStart"]!=="2026-10-11T00:00:00Z"||
  v["windowEndExclusive"]!=="2026-12-10T00:00:00Z"||
  !date(v["sourceClock"])||
  !Array.isArray(v["venues"])||v["venues"].length!==2)
   throw new Error("H023_UNTRUSTED_PUBLIC_STATUS");
 const current=Date.parse(v["sourceClock"]);
 v["venues"].forEach((value:unknown,i:number)=>{
  if(!obj(value)||value["venue"]!==EXPECTED_VENUES[i]||
   value["instrument"]!==(i===0?"BTC-USD":"BTC-USDT")||
   !integer(value["observations"])||value["observations"]>1440||
   (value["lastBarOpen"]!==null&&!date(value["lastBarOpen"]))||
   (value["lastIngestedAt"]!==null&&!date(value["lastIngestedAt"]))||
   ((value["observations"]===0)!==(value["lastBarOpen"]===null))||
   ((value["observations"]===0)!==(value["lastIngestedAt"]===null)))
    throw new Error("H023_UNTRUSTED_VENUE_RECORD");
  if(value["observations"]>0){
    const time=Date.parse(value["lastBarOpen"] as string),
      ingested=Date.parse(value["lastIngestedAt"] as string);
    if(time<SOURCE_START||time>=SOURCE_END||time%3_600_000!==0||
       ingested-time<3_660_000||ingested-time>4_500_000||
       time>current||ingested>current+5_000)
      throw new Error("H023_SOURCE_RECEIPT_CHRONOLOGY_INVALID");
  }
 });
 return v as H023CaptureStatus;
}
export function h023Coverage(status:H023CaptureStatus):H023Coverage{
 const now=Date.parse(status.sourceClock);
 const eligibleHoursElapsed=Math.max(0,Math.min(1440,
   Math.floor((now-SOURCE_START)/3_600_000)));
 const observed=status.venues.reduce((s,v)=>s+v.observations,0);
 const expected=eligibleHoursElapsed*2;
 return {
  observed,eligibleHoursElapsed,
  coveragePct:expected===0?0:Math.min(100,100*observed/expected),
  missingOrNotYetCaptured:Math.max(0,expected-observed),
  anyEvidence:observed>0,verifiedTradingEdge:false,
 };
}
