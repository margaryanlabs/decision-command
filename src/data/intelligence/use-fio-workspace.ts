import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type FioWorkspaceRow={
  mission_id:string;
  user_id:string;
  target:string;
  objective:string;
  horizon:string;
  priority:string;
  mission_status:string;
  assessment_id:string|null;
  generated_at:string|null;
  overall_coverage:number|null;
  confidence:number|null;
  warning_state:string|null;
  decision_impact:string|null;
  fail_closed:boolean|null;
  critical_findings:string[];
  key_unknowns:string[];
  red_team_case:string|null;
  verified_outcomes:number;
  useful_outcomes:number;
  false_alarms:number;
  unresolved_outcomes:number;
  latest_outcome_classification:string|null;
  latest_outcome_horizon:string|null;
  latest_outcome_materiality:number|null;
  latest_outcome_at:string|null;
  updated_at:string;
};

type MissionInput={
  target:string;
  objective:string;
  horizon:"1h"|"4h"|"24h"|"7d"|"30d";
  priority:"CAPITAL_PRESERVATION"|"ASYMMETRIC_OPPORTUNITY"|"REGIME_CHANGE"|"THESIS_BREAK"|"UNKNOWN_UNKNOWN";
  userThesis?:string;
};

export function useFioWorkspace(){
  const[rows,setRows]=useState<FioWorkspaceRow[]>([]);
  const[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED"|"UNAVAILABLE">("CONNECTING");
  const[error,setError]=useState<string>();
  const[creating,setCreating]=useState(false);

  const refresh=useCallback(async()=>{
    if(!supabase){setRows([]);setStatus("UNAVAILABLE");return;}
    const{data,error:queryError}=await supabase
      .from("veto_fio_workspace_latest")
      .select("*")
      .order("updated_at",{ascending:false});
    if(queryError){setStatus("DEGRADED");setError(queryError.message);return;}
    const next=(data??[]) as FioWorkspaceRow[];
    setRows(next);setStatus(next.length?"LIVE":"EMPTY");setError(undefined);
  },[]);

  useEffect(()=>{
    let active=true;
    const run=async()=>{if(active)await refresh()};
    void run();
    const timer=window.setInterval(()=>{void run()},15000);
    return()=>{active=false;window.clearInterval(timer)};
  },[refresh]);

  const createMission=useCallback(async(input:MissionInput)=>{
    if(!supabase)throw new Error("Supabase is not configured");
    setCreating(true);
    try{
      const{data,error:rpcError}=await supabase.rpc("veto_create_intelligence_mission",{
        p_target:input.target.trim(),
        p_objective:input.objective.trim(),
        p_horizon:input.horizon,
        p_priority:input.priority,
        p_user_thesis:input.userThesis?.trim()||null,
      });
      if(rpcError)throw rpcError;
      await refresh();
      return String(data);
    }finally{setCreating(false)}
  },[refresh]);

  return{rows,status,error,creating,refresh,createMission};
}
