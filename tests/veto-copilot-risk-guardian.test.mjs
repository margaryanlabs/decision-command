import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewGuardian} from '../src/domain/veto-copilot-risk-guardian.mjs';
function cases(check){
 const r={state:"MODEL_REVIEW_ONLY",reasons:[],tradeAuthorized:false,firewallAdmission:"NOT_REQUESTED"};
 const p={authorizesTrade:false,isLive:false,execution:"DISABLED",dataSource:"USER_PROVIDED_VALUES_ONLY",inputs:{target:120},warnings:[],netRiskRewardRatio:1.5,netRiskRewardRatioUnrounded:1.5};
 check(reviewGuardian(r,p,null).state==="MODEL_REVIEW_ONLY","no invented floor");
 check(reviewGuardian(r,p,2).findings.includes("NET_RR_BELOW_POLICY"),"user floor");
 check(reviewGuardian(r,p,1.5).state==="MODEL_REVIEW_ONLY","equality");
 check(reviewGuardian(r,{...p,netRiskRewardRatio:null,netRiskRewardRatioUnrounded:null},2).findings.includes("NET_RR_UNAVAILABLE"),"no gross substitution");
 check(reviewGuardian(r,p,NaN).findings.includes("INVALID_RR_POLICY"),"invalid floor");
 check(reviewGuardian(r,{...p,inputs:{target:null}},null).findings.includes("TARGET_MISSING"),"missing target");
 check(reviewGuardian(r,{...p,warnings:["HIGH_LEVERAGE_REQUIRES_ADDITIONAL_REVIEW"]},null).findings.includes("HIGH_LEVERAGE_REVIEW"),"canonical leverage warning");
 check(reviewGuardian({...r,state:"WAIT",reasons:["RISK_LIMIT_EXCEEDED","COSTS_UNSPECIFIED"]},p,null).findings.length===2,"native reasons");
 check(reviewGuardian({...r,tradeAuthorized:true},p,null).state==="WAIT","no authority");
 check(reviewGuardian(r,{...p,isLive:true},null).state==="WAIT","no live substitution");
 check(reviewGuardian(r,null,null).state==="WAIT","missing model");
 check(reviewGuardian({...r,reasons:["UNKNOWN"]},p,null).findings[0]==="MODEL_UNAVAILABLE","unknown reason");
 check(reviewGuardian(r,p,null).tradeAuthorized===false&&reviewGuardian(r,p,null).firewallAdmission==="NOT_REQUESTED","never approval");
 check(Object.isFrozen(reviewGuardian(r,p,null).findings),"immutable");
}
test('COP-017A guardian review',()=>cases((ok,l)=>assert.ok(ok,l)));
