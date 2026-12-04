/**
 * Consumer VETO Charts plan decisions. A tier name received from browser,
 * localStorage, JWT custom claims, or a checkout preview is NEVER a grant.
 *
 * Use only owner-scoped server-records read from Charts Supabase service-role.
 * The "Research" plan is not for sale or enabled, regardless of row contents.
 * No plan may hide source / freshness / WAIT / baseline risk disclosures.
 */
export type VetoChartsTier="FREE"|"PLUS"|"PRO"|"RESEARCH";
export type ChartsServerCapability=
 |"PUBLIC_MARKET_CONTEXT"|"DATA_TRUST_AND_WAIT"|"BASIC_RISK"
 |"SAVED_RISK_BUDGET"|"PRIVATE_JOURNAL"|"BASIC_ALERTS"
 |"SERVER_RESEARCH"|"SERVER_FOLLOWUP"|"RESEARCH_MEMORY"
 |"PAPER_BOT_ADVANCED"|"SCANNER_AUTOMATION"|"STRATEGY_PROOF"
 |"RESEARCH_API_FUTURE";
export const CHARTS_CAPABILITY_MIN_PLAN:Readonly<
 Record<ChartsServerCapability,VetoChartsTier>>={
 PUBLIC_MARKET_CONTEXT:"FREE",
 DATA_TRUST_AND_WAIT:"FREE",
 BASIC_RISK:"FREE",
 SAVED_RISK_BUDGET:"PLUS",
 PRIVATE_JOURNAL:"PLUS",
 BASIC_ALERTS:"PLUS",
 SERVER_RESEARCH:"PRO",
 SERVER_FOLLOWUP:"PRO",
 RESEARCH_MEMORY:"PRO",
 PAPER_BOT_ADVANCED:"PRO",
 SCANNER_AUTOMATION:"PRO",
 STRATEGY_PROOF:"PRO",
 RESEARCH_API_FUTURE:"RESEARCH",
};
type MembershipRow={
 user_id:unknown;plan_code:unknown;status:unknown;active_from:unknown;active_until:unknown;
};
type LegacyRow={user_id:unknown;tier:unknown;active_until:unknown};
export type ChartsAccessVerdict={
 decision:"ALLOW"|"PLAN_REQUIRED"|"PLAN_UNAVAILABLE";
 requiredPlan:VetoChartsTier;
 effectivePlan:VetoChartsTier;
};
const isRecord=(x:unknown):x is Record<string,unknown>=>
 x!==null&&typeof x==="object"&&!Array.isArray(x);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rank:Record<VetoChartsTier,number>={FREE:0,PLUS:1,PRO:2,RESEARCH:3};
export function chartsCapabilityMinPlan(capability:unknown):VetoChartsTier|null{
 return typeof capability==="string"&&Object.hasOwn(CHARTS_CAPABILITY_MIN_PLAN,capability)
  ?CHARTS_CAPABILITY_MIN_PLAN[capability as ChartsServerCapability]:null;
}
export function isChartsOwnerId(owner:unknown):owner is string{
 return typeof owner==="string"&&uuid.test(owner);
}
function futureExpiry(expires:unknown,nowMs:number):boolean{
 if(typeof expires!=="string"||!expires.trim())return false;
 const time=Date.parse(expires);
 return Number.isFinite(time)&&time>nowMs;
}
export function resolveChartsOwnerTier(
 ownerId:string,membership:unknown,legacy:unknown,
 nowMs=Date.now(),
):VetoChartsTier{
 if(!isChartsOwnerId(ownerId)||!Number.isSafeInteger(nowMs)||nowMs<=0)return "FREE";
 const current=isRecord(membership)?membership as MembershipRow:null;
 // Existing membership is authoritative, including expiry, downgrade and revocation.
 // An unexpected or malformed membership is not an absence of membership.
 if(membership!==null&&membership!==undefined&&current?.user_id!==ownerId)return "FREE";
 if(current?.user_id===ownerId){
   const start=typeof current.active_from==="string"?Date.parse(current.active_from):NaN;
   if((current.status==="active"||current.status==="cancel_at_period_end")&&
      Number.isFinite(start)&&start<=nowMs&&futureExpiry(current.active_until,nowMs)&&
      (current.plan_code==="PLUS"||current.plan_code==="PRO"||current.plan_code==="HELIX"))
     return current.plan_code==="HELIX"?"PRO":current.plan_code;
   return "FREE";
 }
 const prior=isRecord(legacy)?legacy as LegacyRow:null;
 return prior?.user_id===ownerId&&prior.tier==="PRO"&&
    futureExpiry(prior.active_until,nowMs)?"PRO":"FREE";
}
export function decideChartsCapability(input:{
 ownerId:string;membership:unknown;legacy:unknown;
 capability:ChartsServerCapability;nowMs?:number;
}):ChartsAccessVerdict{
 const needed=chartsCapabilityMinPlan(input.capability);
 // Unknown capability names must not evaluate as "no minimum".
 if(!needed||needed==="RESEARCH")return {
  decision:"PLAN_UNAVAILABLE",requiredPlan:"RESEARCH",effectivePlan:"FREE"};
 if(!isChartsOwnerId(input.ownerId))return {decision:"PLAN_UNAVAILABLE",requiredPlan:needed,effectivePlan:"FREE"};
 const current=resolveChartsOwnerTier(input.ownerId,input.membership,
  input.legacy,input.nowMs);
 return {decision:rank[current]>=rank[needed]?"ALLOW":"PLAN_REQUIRED",
  requiredPlan:needed,effectivePlan:current};
}
