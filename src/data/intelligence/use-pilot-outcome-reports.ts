import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type PilotOutcomeReport={
  window_days:number;
  generated_at:string;
  attribution_status:"UNATTRIBUTED"|"INSUFFICIENT"|"ATTRIBUTED";
  attributed_decisions:number;
  verified_24h_outcomes:number;
  enter_count:number;
  wait_count:number;
  veto_count:number;
  true_veto_count:number;
  false_veto_count:number;
  true_approval_count:number;
  false_approval_count:number;
  avoided_loss_bps:number|null;
  missed_opportunity_bps:number|null;
  mean_signed_outcome_bps:number|null;
  mean_realized_net_edge_bps:number|null;
  positive_net_edge_rate:number|null;
  mean_execution_cost_bps:number|null;
  limitations:string[];
};

export function usePilotOutcomeReports(){
  const[rows,setRows]=useState<PilotOutcomeReport[]>([]),[loading,setLoading]=useState(Boolean(supabase)),[error,setError]=useState<string|null>(null);
  useEffect(()=>{
    if(!supabase){setLoading(false);return;}
    let active=true;
    void supabase.rpc("veto_current_pilot_outcome_reports").then(({data,error})=>{
      if(!active)return;
      if(error){setError(error.message);setRows([]);}else setRows(Array.isArray(data)?data as PilotOutcomeReport[]:[]);
      setLoading(false);
    });
    return()=>{active=false;};
  },[]);
  return{rows,loading,error};
}
