import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type OperatorCaseEvent={event_type:string;actor_user_id:string;from_value:string|null;to_value:string|null;note:string|null;occurred_at:string};
export type OperatorCase={case_id:string;contract_id:string;organization_name:string;owner_user_id:string|null;severity:"LOW"|"MEDIUM"|"HIGH"|"CRITICAL";status:"OPEN"|"INVESTIGATING"|"ACTION_REQUIRED"|"RESOLVED";title:string;description:string|null;source_type:string;source_reference:string|null;due_at:string|null;remediation_plan:string|null;resolution_note:string|null;resolved_at:string|null;created_at:string;updated_at:string;events:OperatorCaseEvent[]};

export function useOperatorCases(contractId?:string){
 const [cases,setCases]=useState<OperatorCase[]>([]);const [loading,setLoading]=useState(Boolean(supabase));const [error,setError]=useState<string|null>(null);
 const refresh=useCallback(async()=>{if(!supabase){setError("Supabase is not configured.");setLoading(false);return;}setLoading(true);const {data,error}=await supabase.rpc("veto_operator_cases",{p_contract_id:contractId??null});if(error){setError(error.message);setCases([]);}else{setError(null);setCases((data??[]) as OperatorCase[]);}setLoading(false);},[contractId]);
 useEffect(()=>{void refresh();},[refresh]);
 const createCase=useCallback(async(input:{severity:OperatorCase["severity"];title:string;description?:string|null;source_type?:string;source_reference?:string|null;due_at?:string|null;remediation_plan?:string|null;owner_user_id?:string|null})=>{if(!supabase||!contractId)throw new Error("Case creation requires Supabase and contract id.");const {data,error}=await supabase.rpc("veto_operator_create_case",{p_contract_id:contractId,p_severity:input.severity,p_title:input.title,p_description:input.description??null,p_source_type:input.source_type??"MANUAL",p_source_reference:input.source_reference??null,p_due_at:input.due_at??null,p_remediation_plan:input.remediation_plan??null,p_owner_user_id:input.owner_user_id??null});if(error)throw error;await refresh();return data as string;},[contractId,refresh]);
 const updateCase=useCallback(async(caseId:string,input:Record<string,unknown>)=>{if(!supabase)throw new Error("Supabase is not configured.");const {data,error}=await supabase.rpc("veto_operator_update_case",{p_case_id:caseId,p_status:null,p_owner_user_id:null,p_set_owner:false,p_due_at:null,p_set_due_at:false,p_remediation_plan:null,p_set_plan:false,p_note:null,p_resolution_note:null,...input});if(error)throw error;await refresh();return data;},[refresh]);
 return{cases,loading,error,refresh,createCase,updateCase};
}
