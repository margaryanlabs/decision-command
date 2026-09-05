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

export type FioRequirement={
  requirement_id:string;
  question:string;
  evidence_families:string[];
  materiality:number;
  status:"OPEN"|"SATISFIED"|"BLOCKED";
  collection_note:string|null;
  fresh_evidence_count:number;
  observed_families:string[];
  last_evaluated_at:string|null;
};
export type FioHypothesis={
  hypothesis_id:string;statement:string;expected_if_true:string[];expected_if_false:string[];prior:number;
  status:"UNSCORED"|"SUPPORTED"|"CONTESTED"|"WEAKENING"|"REJECTED"|"UNRESOLVED";created_at:string;
};
export type FioHypothesisAssessment={
  hypothesis_id:string;posterior_score:number;status:string;supporting_evidence:string[];contradicting_evidence:string[];evidence_coverage:number;
};
export type FioIntelligenceLead={
  lead_id:string;assessment_id:string|null;title:string;rationale:string;severity:number;novelty:number;evidence_ids:string[];
  decision_impact:string;state:"OPEN"|"INVESTIGATING"|"CONFIRMED"|"DISMISSED"|"EXPIRED";created_at:string;expires_at:string|null;
};
export type FioRedTeam={
  red_team_id:string;challenge:string;strongest_counter_hypothesis:string|null;contradictory_evidence_ids:string[];
  disagreement_level:"LOW"|"MODERATE"|"HIGH"|"CRITICAL";confidence:number;created_at:string;
};
export type FioUnknownUnknownLead={
  lead_id:string;mission_id:string|null;observed_at:string;score:number;novelty:number;severity:number;affected_features:string[];
  affected_families:string[];relationship_breaks:string[];reasons:string[];publishable:boolean;state:string;methodology_version:string;
};
export type FioEvidenceMemory={
  evidence_id:string;family:string;claim:string;source:string;source_reference:string|null;observed_at:string;known_at:string;
  polarity:number;confidence:number;reliability:number;half_life_seconds:number;supports:string[];contradicts:string[];
};
export type FioSourceIndependence={
  assessment_id:string;
  computed_at:string;
  methodology_version:string;
  fresh_evidence_count:number;
  nominal_channels:number;
  independent_lineages:number;
  effective_lineages:number;
  independence_score:number;
  max_lineage_share:number;
  status:"NO_EVIDENCE"|"SINGLE_LINEAGE"|"CORRELATED"|"DIVERSE";
  lineage_counts:Array<{lineage:string;evidence_count:number}>;
  automatic_trade_authority:false;
};
export type FioCollectionTask={
  task_key:string;
  assessment_id:string|null;
  requirement_id:string;
  family:string;
  task_kind:"UNBLOCK_SOURCE"|"FRESHEN"|"CORROBORATE"|"MONITOR";
  state:"OPEN"|"BLOCKED"|"SATISFIED"|"RETIRED";
  objective:string;
  reason:string;
  priority:number;
  desired_independent_lineages:number;
  current_independent_lineages:number;
  fresh_evidence_count:number;
  first_created_at:string;
  last_evaluated_at:string;
  satisfied_at:string|null;
};
export type FioInvestigationWorkspace={
  generated_at:string;
  mission:{mission_id:string;target:string;objective:string;horizon:string;priority:string;status:string;user_thesis:string|null;created_at:string};
  assessment:null|{assessment_id:string;generated_at:string;overall_coverage:number;confidence:number;warning_state:string;decision_impact:string;fail_closed:boolean;critical_findings:string[];key_unknowns:string[];hypothesis_assessments:FioHypothesisAssessment[];red_team_case:string|null;model_version:string;methodology_version:string};
  requirements:FioRequirement[];
  hypotheses:FioHypothesis[];
  intelligence_leads:FioIntelligenceLead[];
  red_team:FioRedTeam|null;
  unknown_unknown_leads:FioUnknownUnknownLead[];
  evidence_memory:FioEvidenceMemory[];
  source_independence:FioSourceIndependence|null;
  collection_tasks:FioCollectionTask[];
  access:{owner_scoped:true;raw_worker_tables_exposed:false;evidence_memory_limit:number;automatic_trade_authority:false};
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
  const[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED"|"SAFE_MODE">("CONNECTING");
  const[error,setError]=useState<string>();
  const[diagnostic,setDiagnostic]=useState<string>();
  const[creating,setCreating]=useState(false);

  const refresh=useCallback(async()=>{
    if(!supabase){
      const message="Intelligence backend is not configured. FIO is in SAFE MODE and cannot issue new conclusions or missions.";
      setStatus("SAFE_MODE");
      setRows([]);
      setError(message);
      setDiagnostic(message);
      return;
    }
    const{data,error:queryError}=await supabase
      .from("veto_fio_workspace_latest")
      .select("*")
      .order("updated_at",{ascending:false});
    if(queryError){
      const message=`FIO workspace read model is degraded: ${queryError.message}`;
      setStatus("DEGRADED");
      setError(message);
      setDiagnostic(message);
      return;
    }
    const next=(data??[]) as FioWorkspaceRow[];
    setRows(next);setStatus(next.length?"LIVE":"EMPTY");setError(undefined);setDiagnostic(undefined);
  },[]);

  useEffect(()=>{
    let active=true;
    const run=async()=>{if(active)await refresh()};
    void run();
    const timer=window.setInterval(()=>{void run()},15000);
    return()=>{active=false;window.clearInterval(timer)};
  },[refresh]);

  const createMission=useCallback(async(input:MissionInput)=>{
    if(!supabase)throw new Error("FIO safe mode: mission deployment requires the intelligence backend.");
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

  return{rows,status,error,diagnostic,creating,refresh,createMission};
}

export function useFioInvestigation(missionId:string|null){
  const[data,setData]=useState<FioInvestigationWorkspace|null>(null);
  const[loading,setLoading]=useState(Boolean(missionId&&supabase));
  const[error,setError]=useState<string>();
  const refresh=useCallback(async()=>{
    if(!missionId||!supabase){setData(null);setLoading(false);return;}
    setLoading(true);
    const[workspaceResult,independenceResult,collectionResult]=await Promise.all([
      supabase.rpc("veto_fio_investigation_workspace",{p_mission_id:missionId}),
      supabase.rpc("veto_fio_source_independence",{p_mission_id:missionId}),
      supabase.rpc("veto_fio_collection_tasks",{p_mission_id:missionId}),
    ]);
    if(workspaceResult.error){setError(`Investigation read model degraded: ${workspaceResult.error.message}`);setLoading(false);return;}
    const base=workspaceResult.data as Omit<FioInvestigationWorkspace,"source_independence"|"collection_tasks">;
    const supplementalErrors=[
      independenceResult.error?`source independence: ${independenceResult.error.message}`:null,
      collectionResult.error?`collection tasks: ${collectionResult.error.message}`:null,
    ].filter(Boolean);
    setData({
      ...base,
      source_independence:independenceResult.error?null:(independenceResult.data as FioSourceIndependence|null),
      collection_tasks:collectionResult.error?[]:(collectionResult.data as FioCollectionTask[]),
    });
    setError(supplementalErrors.length?`Supplemental FIO data degraded · ${supplementalErrors.join(" · ")}`:undefined);
    setLoading(false);
  },[missionId]);
  useEffect(()=>{void refresh();if(!missionId)return;const timer=window.setInterval(()=>void refresh(),15000);return()=>window.clearInterval(timer)},[missionId,refresh]);
  return{data,loading,error,refresh};
}