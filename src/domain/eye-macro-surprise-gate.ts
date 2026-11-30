/**
 * Macro Surprise Gate: future provider-integration contract only.
 * This module intentionally does NOT read current revised BLS time series
 * or manufacture market consensus from prior published observations.
 */
export type EyeMacroSurpriseMetric="CPI_YOY_NSA"|"UNEMPLOYMENT_SA"|"NONFARM_PAYROLL_CHANGE_SA";
export type EyeMacroSurpriseUnit="PERCENTAGE_POINTS"|"THOUSAND_PERSONS";
export type EyeMacroFirstRelease={
  eventId:string;metric:EyeMacroSurpriseMetric;referencePeriod:string;
  releasedAt:number;capturedAt:number;value:number;unit:EyeMacroSurpriseUnit;
  sourceUrl:string;originalVintage:"BLS_FIRST_PUBLICATION_ARCHIVE";
};
export type EyeMacroConsensusCapture={
  eventId:string;metric:EyeMacroSurpriseMetric;referencePeriod:string;
  provider:string;capturedAt:number;expected:number;unit:EyeMacroSurpriseUnit;
  sourceUrl:string;vintage:"LICENSED_PRERELEASE_CONSENSUS_CAPTURE";
};
export type EyeMacroSurprise={
  eventId:string;metric:EyeMacroSurpriseMetric;referencePeriod:string;
  releasedAt:number;firstRelease:number;expected:number;
  difference:number;unit:EyeMacroSurpriseUnit;
  publisherUrl:string;consensusUrl:string;consensusProvider:string;
  consensusCapturedAt:number;actualCapturedAt:number;
  classification:"OBSERVED_SURPRISE_NOT_CAUSAL_EFFECT";
};
const ids=new Set<EyeMacroSurpriseMetric>([
  "CPI_YOY_NSA","UNEMPLOYMENT_SA","NONFARM_PAYROLL_CHANGE_SA"
]);
const unit=(metric:EyeMacroSurpriseMetric):EyeMacroSurpriseUnit=>
  metric==="NONFARM_PAYROLL_CHANGE_SA"?"THOUSAND_PERSONS":"PERCENTAGE_POINTS";
function safeUrl(value:string,host?:string):boolean{
  try{
    const u=new URL(value);
    return u.protocol==="https:"&&!u.username&&!u.password&&
      (!host||(u.hostname===host||u.hostname.endsWith("."+host)));
  }catch{return false;}
}
/** Without an approved vendor, correct result is always null. */
export function calculateEyeMacroSurprise(
  first:EyeMacroFirstRelease|null,
  captured:EyeMacroConsensusCapture|null,
  approvedProviders:readonly string[],
  now:number
):EyeMacroSurprise|null{
  if(!first||!captured||!Number.isSafeInteger(now)||!approvedProviders.length||
    !ids.has(first.metric)||first.metric!==captured.metric||
    first.eventId!==captured.eventId||first.referencePeriod!==captured.referencePeriod||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(first.referencePeriod)||
    !first.eventId.startsWith("BLS:")||
    first.unit!==unit(first.metric)||captured.unit!==unit(first.metric)||
    first.originalVintage!=="BLS_FIRST_PUBLICATION_ARCHIVE"||
    captured.vintage!=="LICENSED_PRERELEASE_CONSENSUS_CAPTURE"||
    !approvedProviders.includes(captured.provider)||
    !safeUrl(first.sourceUrl,"bls.gov")||!safeUrl(captured.sourceUrl)||
    ![first.value,captured.expected].every(v=>Number.isFinite(v)&&Math.abs(v)<1e9)||
    ![first.releasedAt,first.capturedAt,captured.capturedAt].every(Number.isSafeInteger))
    return null;
  if(first.releasedAt<=0||first.releasedAt>now||
    first.capturedAt<first.releasedAt||first.capturedAt>now||first.capturedAt-first.releasedAt>24*3600000||
    captured.capturedAt<=0||captured.capturedAt>=first.releasedAt||
    first.releasedAt-captured.capturedAt>30*86400000)return null;
  const difference=first.value-captured.expected;
  if(!Number.isFinite(difference))return null;
  return {
    eventId:first.eventId,metric:first.metric,referencePeriod:first.referencePeriod,
    releasedAt:first.releasedAt,firstRelease:first.value,expected:captured.expected,
    difference,unit:first.unit,publisherUrl:first.sourceUrl,
    consensusUrl:captured.sourceUrl,consensusProvider:captured.provider,
    consensusCapturedAt:captured.capturedAt,actualCapturedAt:first.capturedAt,
    classification:"OBSERVED_SURPRISE_NOT_CAUSAL_EFFECT"
  };
}
