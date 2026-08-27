import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type OperatorCaseEvent={event_type:string;actor_user_id:string;from_value:string|null;to_value:string|null;note:string|null;occurred_at:string};
export type CaseExperimentExposure={assignment_id:string;experiment_id:string;problem_class:string;experiment_state:"DRAFT"|"RUNNING"|"PAUSED"|"STOPPED"|"COMPLETED";rollout_pct:number;assigned_arm:"CHAMPION"|"CHALLENGER";assigned_playbook_id:string;effective_arm:"CHAMPION"|"CHALLENGER";effective_playbook_id:string;champion_playbook_id:string;challenger_playbook_id:string;bucket:number|null;eligibility_snapshot:Record<string,unknown>;assigned_at:string;acknowledged:boolean;acknowledged_by:string|null;acknowledged_at:string|null;forced_champion:boolean;override_id:string|null;override_reason:string|null;overridden_by:string|null;overridden_at:string|null;latest_guardrail:null|{state:string;reason:string;champion_cases:number;challenger_cases:number;challenger_regression_rate:number|null;challenger_effectiveness_rate:number|null;observed_at:string};operator_visibility_required:true;automatic_case_mutation:false;promotion_authority:false;assignment_mutated:false;global_champion_changed:false};
export type OperatorCase={case_id:string;contract_id:string;organization_name:string;owner_user_id:string|null;severity:"LOW"|"MEDIUM"|"HIGH"|"CRITICAL";status:"OPEN"|"INVESTIGATING"|"ACTION_REQUIRED"|"RESOLVED";title:string;description:string|null;source_type:string;source_reference:string|null;due_at:string|null;remediation_plan:string|null;resolution_note:string|null;resolved_at:string|null;created_at:string;updated_at:string;events:OperatorCaseEvent[];experiment:CaseExperimentExposure|null};

export function useOperatorCases(contractId?:string){
 const [cases,setCases]=useState<OperatorCase[]>([]);const [loading,setLoading]=useState(Boolean(supabase));const [error,setError]=useState<string|null>(null);
 const refresh=useCallback(async()=>{if(!supabase){setError("Supabase is not configured.");setLoading(false);return;}setLoading(true);
  const [caseResult,exposureResult]=await Promise.all([
   supabase.rpc("veto_operator_cases",{p_contract_id:contractId??null}),
   contractId?supabase.rpc("veto_operator_case_experiment_exposure",{p_contract_id:contractId}):Promise.resolve({data:[],error:null}),
  ]);
  if(caseResult.error){setError(caseResult.error.message);setCases([]);setLoading(false);return;}
  const exposureByCase=new Map<string,CaseExperimentExposure>();
  if(!exposureResult.error){for(const row of (exposureResult.data??[]) as (CaseExperimentExposure&{case_id:string})[])exposureByCase.set(row.case_id,row);}
  const merged=((caseResult.data??[]) as Omit<OperatorCase,"experiment">[]).map(c=>({...c,experiment:exposureByCase.get(c.case_id)??null}));
  setError(null);setCases(merged);setLoading(false);
 },[contractId]);
 useEffect(()=>{void refresh();},[refresh]);
 const createCase=useCallback(async(input:{severity:OperatorCase["severity"];title:string;description?:string|null;source_type?:string;source_reference?:string|null;due_at?:string|null;remediation_plan?:string|null;owner_user_id?:string|null})=>{if(!supabase||!contractId)throw new Error("Case creation requires Supabase and contract id.");const {data,error}=await supabase.rpc("veto_operator_create_case",{p_contract_id:contractId,p_severity:input.severity,p_title:input.title,p_description:input.description??null,p_source_type:input.source_type??"MANUAL",p_source_reference:input.source_reference??null,p_due_at:input.due_at??null,p_remediation_plan:input.remediation_plan??null,p_owner_user_id:input.owner_user_id??null});if(error)throw error;await refresh();return data as string;},[contractId,refresh]);
 const updateCase=useCallback(async(caseId:string,input:Record<string,unknown>)=>{if(!supabase)throw new Error("Supabase is not configured.");const {data,error}=await supabase.rpc("veto_operator_update_case",{p_case_id:caseId,p_status:null,p_owner_user_id:null,p_set_owner:false,p_due_at:null,p_set_due_at:false,p_remediation_plan:null,p_set_plan:false,p_note:null,p_resolution_note:null,...input});if(error)throw error;await refresh();return data;},[refresh]);
 const acknowledgeExperiment=useCallback(async(caseId:string,assignmentId:string,note?:string)=>{if(!supabase)throw new Error("Supabase is not configured.");const {data,error}=await supabase.rpc("veto_operator_acknowledge_case_experiment",{p_case_id:caseId,p_assignment_id:assignmentId,p_note:note?.trim()||null});if(error)throw error;await refresh();return data;},[refresh]);
 const forceChampionFallback=useCallback(async(caseId:string,assignmentId:string,reason:string)=>{if(!supabase)throw new Error("Supabase is not configured.");const clean=reason.trim();if(clean.length<12)throw new Error("Fallback reason must be at least 12 characters.");const {data,error}=await supabase.rpc("veto_operator_force_champion_fallback",{p_case_id:caseId,p_assignment_id:assignmentId,p_reason:clean});if(error)throw error;await refresh();return data;},[refresh]);
 return{cases,loading,error,refresh,createCase,updateCase,acknowledgeExperiment,forceChampionFallback};
}
