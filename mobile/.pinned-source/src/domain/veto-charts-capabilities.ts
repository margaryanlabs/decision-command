/**
 * VETO Charts single-source capability policy for paid extensions.
 * Evaluate on server for private APIs; client badges are merely presentation.
 * Keep already-public charts and lessons public when paid billing is added.
 */
import type {ChartsPlanId} from "./veto-charts-commerce.ts";

export type ChartsCapability=
 |"charts_public"|"academy_public"|"community_public"|"paper_demo"
 |"decision_cards_extended"|"risk_budget_extended"|"journal_extended"|"alerts_basic"
 |"ai_context_extended"|"challenge_engine"|"strategy_lab_extended"|"paper_bot_extended"
 |"research_extended"|"api_future";

const PLAN_CAPABILITIES:Record<ChartsPlanId,readonly ChartsCapability[]>={
 FREE:["charts_public","academy_public","community_public","paper_demo"],
 PLUS:["charts_public","academy_public","community_public","paper_demo",
  "decision_cards_extended","risk_budget_extended","journal_extended","alerts_basic"],
 PRO:["charts_public","academy_public","community_public","paper_demo",
  "decision_cards_extended","risk_budget_extended","journal_extended","alerts_basic",
  "ai_context_extended","challenge_engine","strategy_lab_extended","paper_bot_extended"],
 RESEARCH:["charts_public","academy_public","community_public","paper_demo",
  "decision_cards_extended","risk_budget_extended","journal_extended","alerts_basic",
  "ai_context_extended","challenge_engine","strategy_lab_extended","paper_bot_extended",
  "research_extended","api_future"],
  // HELIX inherits ordinary Charts PRO features, not research API or live orders.
  HELIX:["charts_public","academy_public","community_public","paper_demo",
   "decision_cards_extended","risk_budget_extended","journal_extended","alerts_basic",
   "ai_context_extended","challenge_engine","strategy_lab_extended","paper_bot_extended"],
};
export type BillingMembershipFacts={
 plan_code:unknown;
 status:unknown;
 active_until:unknown;
};
export function effectiveChartsTier(input:BillingMembershipFacts|null,nowMs=Date.now()):ChartsPlanId{
 if(!input||typeof input.plan_code!=="string"||typeof input.active_until!=="string")return "FREE";
 if(input.status!=="active"&&input.status!=="cancel_at_period_end")return "FREE";
 if(!Number.isFinite(nowMs)||Date.parse(input.active_until)<=nowMs)return "FREE";
 if(input.plan_code==="PLUS"||input.plan_code==="PRO"||input.plan_code==="RESEARCH")
  return input.plan_code;
 if(input.plan_code==="HELIX")return "PRO";
 return "FREE";
}
export function canUseChartsCapability(tier:ChartsPlanId,feature:ChartsCapability):boolean{
 return PLAN_CAPABILITIES[tier].includes(feature);
}
export function nextChartsRenewalWindow(activeUntil:string,nowMs=Date.now()):boolean{
 const end=Date.parse(activeUntil);
 return Number.isFinite(end)&&Number.isFinite(nowMs)&&end>nowMs&&
   end-nowMs<=7*86400_000;
}
