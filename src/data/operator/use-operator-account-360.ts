import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { OperatorAccount } from "./use-operator-today";

export type HealthHistoryRow={generated_at:string;state:string;score:number|null;confidence:string;priority:number;recommended_operator_action:string;reasons:string[];observed_inputs:Record<string,unknown>};
export type RenewalHistoryRow={generated_at:string;state:string;expansion_candidates:string[];reasons:string[];observed_inputs:Record<string,unknown>};
export type SlaHistoryRow={generated_at:string;window_hours:number;state:string;availability_pct:number|null;decision_latency_p95_ms:number|null;data_freshness_p95_seconds:number|null;support_response_minutes:number|null;entitlement_breach_count:number;breached_metrics:string[];warnings:string[];service_credit_eligible:boolean;renewal_risk:string};
export type OutcomeHistoryRow={generated_at:string;window_days:number;attribution_status:string;verified_24h_outcomes:number;true_veto_count:number;false_veto_count:number;true_approval_count:number;false_approval_count:number;avoided_loss_bps:number|null;missed_opportunity_bps:number|null;mean_realized_net_edge_bps:number|null;positive_net_edge_rate:number|null;mean_execution_cost_bps:number|null};
export type OperatorAccount360={generated_at:string;account:OperatorAccount;health_history:HealthHistoryRow[];renewal_history:RenewalHistoryRow[];sla_history:SlaHistoryRow[];outcome_history:OutcomeHistoryRow[];due_diligence:null|{generated_at:string;readiness:string;completeness_pct:number;critical_gaps:string[]};usage_snapshot:Record<string,unknown>|null;boundaries:{read_only:boolean;operator_only:boolean;automatic_commercial_actions:boolean;live_execution_authority:boolean}};

export function useOperatorAccount360(contractId:string){
 const [data,setData]=useState<OperatorAccount360|null>(null);const [loading,setLoading]=useState(Boolean(supabase));const [error,setError]=useState<string|null>(null);
 useEffect(()=>{if(!supabase){setLoading(false);setError("Supabase is not configured.");return;}let active=true;setLoading(true);setError(null);void supabase.rpc("veto_operator_account_360",{p_contract_id:contractId}).then(({data,error})=>{if(!active)return;if(error){setError(error.message);setData(null);}else setData((data??null) as OperatorAccount360|null);setLoading(false);});return()=>{active=false};},[contractId]);
 return {data,loading,error};
}
