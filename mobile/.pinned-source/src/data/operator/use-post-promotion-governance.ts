import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type ProbationObservation={
 observation_id:string;probation_id:string;observed_at:string;horizon_days:7|30;evidence_horizon_hours:24|168;
 evaluated_cases:number;effectiveness_rate:number|null;regression_rate:number|null;median_recovery_hours:number|null;
 baseline_evaluated_cases:number;baseline_effectiveness_rate:number|null;baseline_regression_rate:number|null;baseline_median_recovery_hours:number|null;
 effectiveness_delta:number|null;regression_delta:number|null;recovery_hours_delta:number|null;
 state:"PENDING_EVIDENCE"|"ON_TRACK"|"WATCH"|"ROLLBACK_REVIEW";reasons:unknown;evidence_complete:boolean;methodology_version:string;
};
export type ProbationExtensionObservation={
 observation_id:string;extension_id:string;probation_id:string;observed_at:string;review_due_at:string;evaluated_cases:number;
 effectiveness_rate:number|null;regression_rate:number|null;median_recovery_hours:number|null;baseline_evaluated_cases:number;
 baseline_effectiveness_rate:number|null;baseline_regression_rate:number|null;baseline_median_recovery_hours:number|null;
 effectiveness_delta:number|null;regression_delta:number|null;recovery_hours_delta:number|null;
 state:"PENDING_EVIDENCE"|"ON_TRACK"|"WATCH"|"ROLLBACK_REVIEW";reasons:unknown;evidence_complete:boolean;methodology_version:string;
};
export type ProbationExtension={
 extension_id:string;extension_number:number;extension_days:15|30;previous_due_at:string;new_due_at:string;reason:string;
 requested_by:string;requested_at:string;observation:ProbationExtensionObservation|null;
};
export type ProbationReviewSummary={review_id:string;decision:"KEEP_NEW_CHAMPION"|"APPROVE_ROLLBACK";rationale:string;signed_by:string;signed_at:string};
export type PostPromotionProbation={
 probation_id:string;request_id:string;experiment_id:string;problem_class:string;previous_champion_id:string;new_champion_id:string;
 started_at:string;status:"ACTIVE"|"WATCH"|"ROLLBACK_REVIEW"|"COMPLETED"|"ROLLED_BACK";completed_at:string|null;rollback_review_opened_at:string|null;
 current_review_due_at:string;extension_count:number;max_extensions:number;last_extension_at:string|null;
 baseline_24h:Record<string,unknown>;baseline_168h:Record<string,unknown>;observations:ProbationObservation[];extensions:ProbationExtension[];latest_review:ProbationReviewSummary|null;automatic_rollback:false;
};
export type ProbationReviewPacket={
 generated_at:string;probation:{probation_id:string;request_id:string;experiment_id:string;problem_class:string;previous_champion_id:string;new_champion_id:string;started_at:string;status:string;baseline_24h:Record<string,unknown>;baseline_168h:Record<string,unknown>;rollback_review_opened_at:string|null;current_review_due_at:string;extension_count:number;max_extensions:number;last_extension_at:string|null};
 observations:ProbationObservation[];extensions:ProbationExtension[];latest_observation:(ProbationObservation|ProbationExtensionObservation)|null;registry:{current_champion:string|null;previous_champion_role:string|null;previous_champion_enabled:boolean|null};rollback_review_allowed:boolean;previous_review:ProbationReviewSummary|null;automatic_rollback:false;
};
export type ProbationReview=ProbationReviewSummary&{probation_id:string;evidence_snapshot:Record<string,unknown>};
export type RollbackRequest={
 request_id:string;review_id:string;probation_id:string;problem_class:string;from_playbook_id:string;to_playbook_id:string;
 state:"PENDING_SECOND_APPROVAL"|"APPROVED"|"EXECUTED"|"CANCELLED";requested_by:string;requested_at:string;approved_by:string|null;approved_at:string|null;executed_by:string|null;executed_at:string|null;cancelled_by:string|null;cancelled_at:string|null;cancellation_reason:string|null;two_person_rule_satisfied:boolean;automatic_rollback:false;
};

export function usePostPromotionGovernance(){
 const [probations,setProbations]=useState<PostPromotionProbation[]>([]);const [packet,setPacket]=useState<ProbationReviewPacket|null>(null);const [reviews,setReviews]=useState<ProbationReview[]>([]);const [rollbackRequests,setRollbackRequests]=useState<RollbackRequest[]>([]);const [loading,setLoading]=useState(Boolean(supabase));const [error,setError]=useState<string|null>(null);
 const refresh=useCallback(async()=>{if(!supabase){setLoading(false);return;}const [p,r]=await Promise.all([supabase.rpc("veto_operator_post_promotion_probations"),supabase.rpc("veto_operator_remediation_rollback_requests")]);if(p.error){setError(p.error.message);setProbations([]);}else{setProbations((p.data??[]) as PostPromotionProbation[]);setError(r.error?r.error.message:null);}if(!r.error)setRollbackRequests((r.data??[]) as RollbackRequest[]);setLoading(false);},[]);
 useEffect(()=>{void refresh();},[refresh]);
 const loadContext=useCallback(async(probationId:string)=>{if(!supabase)throw new Error("Supabase unavailable");const [p,r]=await Promise.all([supabase.rpc("veto_operator_probation_review_packet",{p_probation_id:probationId}),supabase.rpc("veto_operator_probation_reviews",{p_probation_id:probationId})]);if(p.error)throw p.error;if(r.error)throw r.error;setPacket(p.data as ProbationReviewPacket);setReviews((r.data??[]) as ProbationReview[]);return p.data as ProbationReviewPacket;},[]);
 const extendProbation=useCallback(async(probationId:string,days:15|30,reason:string)=>{if(!supabase)throw new Error("Supabase unavailable");const clean=reason.trim();if(clean.length<20)throw new Error("Extension reason must be at least 20 characters.");const {data,error}=await supabase.rpc("veto_admin_extend_post_promotion_probation",{p_probation_id:probationId,p_extension_days:days,p_reason:clean});if(error)throw error;await Promise.all([refresh(),loadContext(probationId)]);return data;},[loadContext,refresh]);
 const signReview=useCallback(async(probationId:string,decision:"KEEP_NEW_CHAMPION"|"APPROVE_ROLLBACK",rationale:string)=>{if(!supabase)throw new Error("Supabase unavailable");const clean=rationale.trim();if(clean.length<20)throw new Error("Review rationale must be at least 20 characters.");const {data,error}=await supabase.rpc("veto_admin_sign_probation_review",{p_probation_id:probationId,p_decision:decision,p_rationale:clean});if(error)throw error;await Promise.all([refresh(),loadContext(probationId)]);return data as string;},[loadContext,refresh]);
 const requestRollback=useCallback(async(reviewId:string)=>{if(!supabase)throw new Error("Supabase unavailable");const {data,error}=await supabase.rpc("veto_admin_request_remediation_rollback",{p_review_id:reviewId});if(error)throw error;await refresh();return data as string;},[refresh]);
 const approveRollback=useCallback(async(requestId:string)=>{if(!supabase)throw new Error("Supabase unavailable");const {data,error}=await supabase.rpc("veto_admin_approve_remediation_rollback",{p_request_id:requestId});if(error)throw error;await refresh();return data;},[refresh]);
 const executeRollback=useCallback(async(requestId:string)=>{if(!supabase)throw new Error("Supabase unavailable");const {data,error}=await supabase.rpc("veto_admin_execute_remediation_rollback",{p_request_id:requestId});if(error)throw error;await refresh();return data;},[refresh]);
 const cancelRollback=useCallback(async(requestId:string,reason:string)=>{if(!supabase)throw new Error("Supabase unavailable");const clean=reason.trim();if(clean.length<12)throw new Error("Cancellation reason must be at least 12 characters.");const {data,error}=await supabase.rpc("veto_admin_cancel_remediation_rollback",{p_request_id:requestId,p_reason:clean});if(error)throw error;await refresh();return data;},[refresh]);
 return{probations,packet,reviews,rollbackRequests,loading,error,refresh,loadContext,extendProbation,signReview,requestRollback,approveRollback,executeRollback,cancelRollback};
}
