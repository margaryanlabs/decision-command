// V3 pilot policy only. Public availability is not a licence or legal certification.
// Trusted deployment configuration, never an approval supplied by a client.
export const OFFICIAL_EYE_SOURCES=["FEDERAL_RESERVE","BLS_CPI","BLS_EMPLOYMENT","BLS_PPI"] as const;
export type V3RightsScope="EYE_OFFICIAL_METADATA"|"SEC_NUMERIC_FACTS"|"EIA_FRED_SPOT"|"ECB_REFERENCE"|"US_TREASURY_PAR";
export function v3RightsAdmission(scope:V3RightsScope,env:Readonly<Record<string,string|undefined>>,now:number){
 const eye=scope==="EYE_OFFICIAL_METADATA";
 const energy=scope==="EIA_FRED_SPOT";
 const fx=scope==="ECB_REFERENCE",treasury=scope==="US_TREASURY_PAR";
 const known=eye||energy||fx||treasury||scope==="SEC_NUMERIC_FACTS";
 const feature=fx?"VETO_AI_V3_FX_CONTEXT_ENABLED":treasury?"VETO_AI_V3_TREASURY_CONTEXT_ENABLED":energy?"VETO_AI_V3_ENERGY_CONTEXT_ENABLED":eye?"VETO_AI_V3_EYE_CONTEXT_ENABLED":"VETO_AI_V3_INVEST_CONTEXT_ENABLED";
 const approval=fx?"VETO_AI_V3_FX_METADATA_APPROVED":treasury?"VETO_AI_V3_TREASURY_METADATA_APPROVED":energy?"VETO_AI_V3_ENERGY_METADATA_APPROVED":eye?"VETO_AI_V3_EYE_OFFICIAL_METADATA_APPROVED":"VETO_AI_V3_SEC_METADATA_APPROVED";
 const review=fx?"VETO_AI_V3_FX_RIGHTS_REVIEW":treasury?"VETO_AI_V3_TREASURY_RIGHTS_REVIEW":energy?"VETO_AI_V3_ENERGY_RIGHTS_REVIEW":eye?"VETO_AI_V3_EYE_RIGHTS_REVIEW":"VETO_AI_V3_SEC_RIGHTS_REVIEW";
 const denied={allowed:false,reviewId:null,expiresMs:null};
 if(!known||!Number.isSafeInteger(now)||now<1e12||env[feature]!=="true"||env[approval]!=="true")return denied;
 const raw=env[review];
 if(!raw||raw.length>1024)return denied;
 try{
  const r=JSON.parse(raw);
  if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).sort().join(",")!=="expiresMs,purpose,reviewId,scope,version"||
   r.version!=="v3-rights-review-v1"||r.scope!==scope||r.purpose!=="OPERATOR_CURRENT_RESEARCH"||
   typeof r.reviewId!=="string"||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(r.reviewId)||
   !Number.isSafeInteger(r.expiresMs)||r.expiresMs<=now||r.expiresMs>now+90*86400000)return denied;
  return {allowed:true,reviewId:r.reviewId as string,expiresMs:r.expiresMs as number};
 }catch{return denied;}
}
