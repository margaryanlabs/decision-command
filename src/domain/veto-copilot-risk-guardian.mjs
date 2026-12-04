// COP-017A: projection of existing local risk math, no execution gate or new calculator.
export function reviewGuardian(review,preview,minimumRR){
 const unavailable=()=>Object.freeze({state:"WAIT",findings:Object.freeze(["MODEL_UNAVAILABLE"]),tradeAuthorized:false,firewallAdmission:"NOT_REQUESTED"});
 if(!review||!["WAIT","MODEL_REVIEW_ONLY"].includes(review.state)||review.tradeAuthorized!==false||review.firewallAdmission!=="NOT_REQUESTED"||!Array.isArray(review.reasons))return unavailable();
 const known=["SOURCE_UNAVAILABLE","INVALID_DRAFT","COSTS_UNSPECIFIED","BUYING_POWER_UNKNOWN","BUYING_POWER_EXCEEDED","RISK_LIMIT_EXCEEDED","NET_TARGET_NONPOSITIVE"];
 if(review.reasons.some(x=>!known.includes(x)))return unavailable();
 const findings=new Set(review.reasons);
 if(!preview||preview.authorizesTrade!==false||preview.isLive!==false||preview.execution!=="DISABLED"||preview.dataSource!=="USER_PROVIDED_VALUES_ONLY")findings.add("MODEL_UNAVAILABLE");
 else{
  if(preview.inputs?.target==null)findings.add("TARGET_MISSING");
  if(preview.warnings?.includes("HIGH_LEVERAGE_REQUIRES_ADDITIONAL_REVIEW"))findings.add("HIGH_LEVERAGE_REVIEW");
  if(minimumRR!==null){
   if(typeof minimumRR!=="number"||!Number.isFinite(minimumRR)||minimumRR<=0||minimumRR>100)findings.add("INVALID_RR_POLICY");
   else if(typeof preview.netRiskRewardRatioUnrounded!=="number"||!Number.isFinite(preview.netRiskRewardRatioUnrounded))findings.add("NET_RR_UNAVAILABLE");
   else if(preview.netRiskRewardRatioUnrounded<minimumRR)findings.add("NET_RR_BELOW_POLICY");
  }
 }
 return Object.freeze({state:findings.size||review.state==="WAIT"?"WAIT":"MODEL_REVIEW_ONLY",findings:Object.freeze([...findings]),tradeAuthorized:false,firewallAdmission:"NOT_REQUESTED"});
}
