import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type RemediationExperiment={experiment_id:string;problem_class:string;champion_playbook_id:string;challenger_playbook_id:string;state:"DRAFT"|"RUNNING"|"PAUSED"|"STOPPED"|"COMPLETED";rollout_pct:number;max_cases:number;min_cases_before_review:number;stop_regression_rate:number;eligibility:Record<string,unknown>;assigned_cases:number;challenger_cases:number;latest_guardrail:null|{state:string;reason:string;champion_cases:number;challenger_cases:number;challenger_regression_rate:number|null;challenger_effectiveness_rate:number|null};promotion_authority:false};

export function useRemediationExperiments(){
 const [rows,setRows]=useState<RemediationExperiment[]>([]);const [loading,setLoading]=useState(Boolean(supabase));const [error,setError]=useState<string|null>(null);
 const refresh=useCallback(async()=>{if(!supabase){setLoading(false);return;}const {data,error}=await supabase.rpc("veto_operator_remediation_experiments");if(error){setError(error.message);setRows([]);}else{setError(null);setRows((data??[]) as RemediationExperiment[]);}setLoading(false);},[]);
 useEffect(()=>{void refresh();},[refresh]);
 const createExperiment=useCallback(async(args:{problem_class:string;champion_playbook_id:string;challenger_playbook_id:string;rollout_pct:number;max_cases:number})=>{if(!supabase)throw new Error("Supabase unavailable");const {error}=await supabase.rpc("veto_operator_create_remediation_experiment",{p_problem_class:args.problem_class,p_champion_playbook_id:args.champion_playbook_id,p_challenger_playbook_id:args.challenger_playbook_id,p_rollout_pct:args.rollout_pct,p_max_cases:args.max_cases,p_min_cases_before_review:30,p_stop_regression_rate:0.2,p_eligibility:{}});if(error)throw error;await refresh();},[refresh]);
 const setState=useCallback(async(id:string,state:"RUNNING"|"PAUSED"|"STOPPED"|"COMPLETED",reason?:string)=>{if(!supabase)throw new Error("Supabase unavailable");const {error}=await supabase.rpc("veto_operator_set_remediation_experiment_state",{p_experiment_id:id,p_state:state,p_reason:reason??null});if(error)throw error;await refresh();},[refresh]);
 return {rows,loading,error,createExperiment,setState,refresh};
}
