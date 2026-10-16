/** Read-only VETO governor paper projection — never a trading signal. */
export type GovernedCycle = {
  id:string;symbol:string;direction:string|null;mode:string;final_state:string;
  created_at:string;admission_event_ts:string|null;reasons:string[];data_gaps:string[];
  selected_strategy_id:string|null;orchestrator_version:string|null;
};
export type GovernedIntent = {
  id:string;cycle_id:string|null;symbol:string;side:string;mode:string;
  gate_decision:string;gate_reasons:string[];requested_notional_usd:number;
  approved_notional_usd:number;decision_confidence:number;execution_state:string;
  estimated_fill_ratio:number;estimated_execution_cost_bps:number|null;
  leverage:number; margin_mode:string|null;decision_expires_at:string; evaluated_at:string;
  control_version:string;
};
export type GovernedFill = {
  id:string;cycle_id:string;symbol:string;side:string;mode:string;
  venue:string;reference_price:number;fill_price:number;filled_quantity:number;
  filled_notional_usd:number;modeled_execution_cost_bps:number;filled_at:string;
  model_version:string;stop_price:number|null;target_price:number|null;
  protection_coverage:string;
};
export type GovernedPosition = {
 id:string;symbol:string;side:string;size_base:number;notional_usd:number;
 entry_price:number;mark_price:number|null;unrealized_pnl_usd:number|null;
 leverage:number;liquidation_price:number|null;instrument_mode:string;
 margin_mode:string;opened_at:string;updated_at:string;
};
export type GovernedPaperProof = {
 protocol:"GOVERNED_PAPER_OBSERVATORY_V1";
 status:"NO_ACTIVE_PORTFOLIO"|"GOVERNED_OBSERVING"|"GOVERNOR_STALE";
 fresh:boolean;last_cycle_at:string|null;
 execution_parity_verified:false;live_execution_authority:false;
 portfolio:null|{
  id:string;name:string;status:string;initial_usd:number;cash_usd:number;
  realized_pnl_usd:number;fees_usd:number;funding_usd:number;source_class:string;
  capital_authority:string;updated_at:string;grants_execution_authority:false;
  observed_equity_eligible:false;
 };
 cycles:GovernedCycle[];intents:GovernedIntent[];fills:GovernedFill[];positions:GovernedPosition[];
};
const obj=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const validTime=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v));
const num=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)
  ||typeof v==="string"&&v.trim()!==""&&Number.isFinite(Number(v));
const array=(v:unknown,max:number)=>Array.isArray(v)&&v.length<=max;
/** A bad, cross-source or authority-bearing payload must never render as proof. */
export function parseGovernedPaperProof(value:unknown):GovernedPaperProof|null{
 if(!obj(value)||value.protocol!=="GOVERNED_PAPER_OBSERVATORY_V1"||
    value.live_execution_authority!==false||value.execution_parity_verified!==false||
    !["NO_ACTIVE_PORTFOLIO","GOVERNED_OBSERVING","GOVERNOR_STALE"].includes(String(value.status))||
    typeof value.fresh!=="boolean"||!array(value.cycles,16)||
    !array(value.intents,25)||!array(value.fills,25)||!array(value.positions,20)||
    !(value.last_cycle_at===null||validTime(value.last_cycle_at)))return null;
 if(value.status==="NO_ACTIVE_PORTFOLIO"){
   if(value.portfolio!==null||value.fresh||value.last_cycle_at!==null||
      value.cycles.length||value.intents.length||value.fills.length||value.positions.length)return null;
 }else{
   if(!obj(value.portfolio)||value.portfolio.source_class!=="PAPER_SIMULATED"||
      value.portfolio.capital_authority!=="PAPER_ONLY"||
      value.portfolio.grants_execution_authority!==false||
      value.portfolio.observed_equity_eligible!==false||
      !num(value.portfolio.cash_usd)||!num(value.portfolio.initial_usd)||
      !num(value.portfolio.realized_pnl_usd)||!num(value.portfolio.fees_usd)||
      !num(value.portfolio.funding_usd)||!validTime(value.portfolio.updated_at))return null;
   if(value.fresh&&!validTime(value.last_cycle_at))return null;
 }
 for(const c of value.cycles){
  if(!obj(c)||typeof c.id!=="string"||typeof c.symbol!=="string"||
     typeof c.final_state!=="string"||!validTime(c.created_at)||
     !Array.isArray(c.reasons)||!Array.isArray(c.data_gaps))return null;
 }
 for(const i of value.intents){
  if(!obj(i)||typeof i.id!=="string"||typeof i.side!=="string"||
     !num(i.approved_notional_usd)||!num(i.requested_notional_usd)||
     !Array.isArray(i.gate_reasons)||!validTime(i.evaluated_at)||
     !validTime(i.decision_expires_at))return null;
 }
 for(const f of value.fills){
  if(!obj(f)||typeof f.id!=="string"||typeof f.side!=="string"||
     !num(f.fill_price)||!num(f.filled_quantity)||!num(f.filled_notional_usd)||
     !validTime(f.filled_at)||typeof f.protection_coverage!=="string")return null;
 }
 return value as GovernedPaperProof;
}
/** An ACCEPTED virtual fill is historical evidence, never a permission to trade. */
export function governedPaperStatus(proof:GovernedPaperProof, nowMs:number){
 const age=proof.last_cycle_at===null?Infinity:nowMs-Date.parse(proof.last_cycle_at);
 const fresh=proof.status==="GOVERNED_OBSERVING"&&proof.fresh&&
   Number.isFinite(age)&&age>=-5000&&age<=180000;
 const last=proof.cycles[0];
 const wait=last?.final_state!=="READY";
 return {
  fresh,hasPortfolio:proof.portfolio!==null,
  label:!proof.portfolio?"NO_ACTIVE_PORTFOLIO":!fresh?"GOVERNOR_STALE":
    wait?"WAIT / NO TRADE":"READY / PAPER GATE REQUIRED",
  executable:false as const,
 };
}
