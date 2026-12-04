// CEO planning display only. Not a checkout catalog, entitlement, wallet grant or usage limit.
export const PROPOSED_AI_PLANS=Object.freeze([Object.freeze({"tier":"FREE","usd":0,"monthlyCredits":50}),Object.freeze({"tier":"PLUS","usd":19,"monthlyCredits":3000}),Object.freeze({"tier":"PRO","usd":49,"monthlyCredits":9000}),Object.freeze({"tier":"RESEARCH","usd":199,"monthlyCredits":35000})]);
export const PROPOSED_WELCOME=Object.freeze({days:7,credits:100,noCard:true,after:'FREE'});
export function premiumPresentation({enabled,identity,active}){
 if(enabled!==true||active!==true||identity?.status?.state!=='verified')return null;
 return {state:'PROPOSED_NOT_FOR_SALE',plans:PROPOSED_AI_PLANS,welcome:PROPOSED_WELCOME,aiPlan:null,canPurchase:false,canChange:false,canStartTrial:false};
}
export function walletUsagePresentation(view){
 // uhi-wallet-v1 has no grant, spent, reset, trial or entitlement fields.
 const ready=view?.state==='ready'&&view.canSpend===false&&Number.isSafeInteger(view.available)&&view.available>=0&&Number.isSafeInteger(view.held)&&view.held>=0;
 return {available:ready?view.available:null,held:ready?view.held:null,usagePct:null,nearLimit:null,resetAt:null,trialEndsAt:null,canSpend:false};
}
