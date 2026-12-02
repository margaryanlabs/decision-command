import test from "node:test";
import assert from "node:assert/strict";
import {OFFICIAL_EYE_SOURCES,v3RightsAdmission} from "../src/domain/veto-ai-v3-data-rights.ts";
const now=1796144400000;
const base={version:"v3-rights-review-v1",scope:"EYE_OFFICIAL_METADATA",purpose:"OPERATOR_CURRENT_RESEARCH",reviewId:"fixture-review-1",expiresMs:now+60000};
const env=r=>({VETO_AI_V3_EYE_CONTEXT_ENABLED:"true",VETO_AI_V3_EYE_OFFICIAL_METADATA_APPROVED:"true",VETO_AI_V3_EYE_RIGHTS_REVIEW:JSON.stringify(r)});
test("rights reviewed only for exact purpose and scope",()=>{
 assert.deepEqual(v3RightsAdmission("EYE_OFFICIAL_METADATA",env(base),now),{allowed:true,reviewId:base.reviewId,expiresMs:base.expiresMs});
 assert.equal(v3RightsAdmission("SEC_NUMERIC_FACTS",env(base),now).allowed,false);
 assert.deepEqual(OFFICIAL_EYE_SOURCES,["FEDERAL_RESERVE","BLS_CPI","BLS_EMPLOYMENT","BLS_PPI"]);
});
test("reject unsupported usage and extra fields, malformed or expired reviews",()=>{
 for(const r of [null,[],{...base,scope:"SEC_NUMERIC_FACTS"},{...base,purpose:"MODEL_TRAINING"},{...base,purpose:"REDISTRIBUTION"},{...base,purpose:"EXTERNAL_MODEL"},{...base,expiresMs:now},{...base,expiresMs:now-1},{...base,expiresMs:now+91*86400000},{...base,expiresMs:"tomorrow"},{...base,reviewId:""},{...base,reviewId:"../../secret"},{...base,grant:true}]){
  assert.equal(v3RightsAdmission("EYE_OFFICIAL_METADATA",env(r),now).allowed,false);
 }
 for(const e of [{},{...env(base),VETO_AI_V3_EYE_CONTEXT_ENABLED:"false"},{...env(base),VETO_AI_V3_EYE_OFFICIAL_METADATA_APPROVED:undefined},{...env(base),VETO_AI_V3_EYE_RIGHTS_REVIEW:"malformed"},{...env(base),VETO_AI_V3_EYE_RIGHTS_REVIEW:"x".repeat(1025)}]){
  assert.equal(v3RightsAdmission("EYE_OFFICIAL_METADATA",e,now).allowed,false);
 }
 assert.equal(v3RightsAdmission("EYE_OFFICIAL_METADATA",env(base),NaN).allowed,false);
});
test("SEC review independent of EYE",()=>{
 const r={...base,scope:"SEC_NUMERIC_FACTS"};
 const e={VETO_AI_V3_INVEST_CONTEXT_ENABLED:"true",VETO_AI_V3_SEC_METADATA_APPROVED:"true",VETO_AI_V3_SEC_RIGHTS_REVIEW:JSON.stringify(r)};
 assert.equal(v3RightsAdmission("SEC_NUMERIC_FACTS",e,now).allowed,true);
 assert.equal(v3RightsAdmission("EYE_OFFICIAL_METADATA",e,now).allowed,false);
 assert.equal(v3RightsAdmission("OTHER",e,now).allowed,false);
});
