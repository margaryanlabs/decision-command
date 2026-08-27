import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type RemediationRecommendation={
 recommendation_id:string;contract_id:string;case_id:string|null;generated_at:string;playbook_id:string;
 severity:"LOW"|"MEDIUM"|"HIGH"|"CRITICAL";title:string;recommended_actions:string[];evidence_required:string[];
 stop_conditions:string[];confidence:"LOW"|"MEDIUM"|"HIGH";source_snapshot:Record<string,unknown>;
 review_state:"PROPOSED"|"ACCEPTED"|"REJECTED"|"SUPERSEDED";reviewed_at:string|null;review_note:string|null;
};

export function useRemediationRecommendations(contractId:string){
 const [items,setItems]=useState<RemediationRecommendation[]>([]);const [loading,setLoading]=useState(Boolean(supabase));const [error,setError]=useState<string|null>(null);
 const refresh=useCallback(async()=>{if(!supabase){setLoading(false);setError("Supabase is not configured.");return;}setLoading(true);const {data,error}=await supabase.rpc("veto_operator_remediation_recommendations",{p_contract_id:contractId});if(error){setError(error.message);setItems([]);}else{setError(null);setItems((data??[]) as RemediationRecommendation[]);}setLoading(false);},[contractId]);
 useEffect(()=>{void refresh();},[refresh]);
 const review=useCallback(async(id:string,action:"ACCEPT"|"REJECT",note?:string)=>{if(!supabase)throw new Error("Supabase is not configured.");const {error}=await supabase.rpc("veto_operator_review_remediation",{p_recommendation_id:id,p_action:action,p_note:note??null});if(error)throw error;await refresh();},[refresh]);
 return {items,loading,error,review,refresh};
}
