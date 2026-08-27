import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type ExperimentReviewDecision="KEEP_CHAMPION"|"EXTEND_EXPERIMENT"|"REJECT_CHALLENGER"|"APPROVE_PROMOTION";
export type ExperimentReviewPacket={
 generated_at:string;
 experiment:{experiment_id:string;problem_class:string;state:string;champion_playbook_id:string;challenger_playbook_id:string;rollout_pct:number;max_cases:number;min_cases_before_review:number;stop_regression_rate:number;started_at:string|null;stop_reason:string|null};
 cohort:{assigned_cases:number;champion_assigned_cases:number;challenger_assigned_cases:number;challenger_acknowledged_cases:number;applied_cases:number;champion_applied_cases:number;challenger_applied_cases:number;forced_fallback_cases:number;champion_30d_outcomes:number;challenger_30d_outcomes:number;application_coverage_pct:number;forced_fallback_rate_pct:number;outcome_coverage_pct:number;integrity_state:string};
 guardrail:null|{state:string;reason:string;champion_cases:number;challenger_cases:number;challenger_regression_rate:number|null;challenger_effectiveness_rate:number|null;observed_at:string};
 comparison:null|{comparison_id:string;status:string;champion_cases:number;challenger_cases:number;effectiveness_delta:number|null;regression_delta:number|null;recovery_hours_delta:number|null;reasons:unknown;generated_at:string};
 promotion_review_allowed:boolean;
 previous_review:null|{review_id:string;decision:ExperimentReviewDecision;rationale:string;signed_by:string;signed_at:string};
 promotion_authority:false;
};
export type ExperimentReviewRecord={review_id:string;experiment_id:string;decision:ExperimentReviewDecision;rationale:string;evidence_snapshot:ExperimentReviewPacket;signed_by:string;signed_at:string;methodology_version:string};
export type PromotionRequest={request_id:string;review_id:string;experiment_id:string;problem_class:string;from_playbook_id:string;to_playbook_id:string;state:"PENDING_SECOND_APPROVAL"|"APPROVED"|"EXECUTED"|"CANCELLED";requested_by:string;requested_at:string;approved_by:string|null;approved_at:string|null;executed_by:string|null;executed_at:string|null;cancelled_by:string|null;cancelled_at:string|null;cancellation_reason:string|null;two_person_rule_satisfied:boolean;automatic_promotion:false};

export function useExperimentGovernance(){
 const [packet,setPacket]=useState<ExperimentReviewPacket|null>(null);const [reviews,setReviews]=useState<ExperimentReviewRecord[]>([]);const [promotions,setPromotions]=useState<PromotionRequest[]>([]);const [loadingPromotions,setLoadingPromotions]=useState(Boolean(supabase));const [error,setError]=useState<string|null>(null);
 const refreshPromotions=useCallback(async()=>{if(!supabase){setLoadingPromotions(false);return;}const {data,error}=await supabase.rpc("veto_operator_remediation_promotion_requests");if(error){setError(error.message);setPromotions([]);}else{setError(null);setPromotions((data??[]) as PromotionRequest[]);}setLoadingPromotions(false);},[]);
 useEffect(()=>{void refreshPromotions();},[refreshPromotions]);
 const loadPacket=useCallback(async(experimentId:string)=>{if(!supabase)throw new Error("Supabase unavailable");const {data,error}=await supabase.rpc("veto_operator_experiment_review_packet",{p_experiment_id:experimentId});if(error)throw error;const next=data as ExperimentReviewPacket;setPacket(next);return next;},[]);
 const loadReviews=useCallback(async(experimentId:string)=>{if(!supabase)throw new Error("Supabase unavailable");const {data,error}=await supabase.rpc("veto_operator_experiment_reviews",{p_experiment_id:experimentId});if(error)throw error;const next=(data??[]) as ExperimentReviewRecord[];setReviews(next);return next;},[]);
 const loadReviewContext=useCallback(async(experimentId:string)=>{const [nextPacket,nextReviews]=await Promise.all([loadPacket(experimentId),loadReviews(experimentId)]);return{packet:nextPacket,reviews:nextReviews};},[loadPacket,loadReviews]);
 const signReview=useCallback(async(experimentId:string,decision:ExperimentReviewDecision,rationale:string)=>{if(!supabase)throw new Error("Supabase unavailable");const clean=rationale.trim();if(clean.length<20)throw new Error("Review rationale must be at least 20 characters.");const {data,error}=await supabase.rpc("veto_operator_sign_experiment_review",{p_experiment_id:experimentId,p_decision:decision,p_rationale:clean});if(error)throw error;await loadReviewContext(experimentId);return data as string;},[loadReviewContext]);
 const requestPromotion=useCallback(async(reviewId:string)=>{if(!supabase)throw new Error("Supabase unavailable");const {data,error}=await supabase.rpc("veto_admin_request_remediation_promotion",{p_review_id:reviewId});if(error)throw error;await refreshPromotions();return data as string;},[refreshPromotions]);
 const approvePromotion=useCallback(async(requestId:string)=>{if(!supabase)throw new Error("Supabase unavailable");const {data,error}=await supabase.rpc("veto_admin_approve_remediation_promotion",{p_request_id:requestId});if(error)throw error;await refreshPromotions();return data;},[refreshPromotions]);
 const executePromotion=useCallback(async(requestId:string)=>{if(!supabase)throw new Error("Supabase unavailable");const {data,error}=await supabase.rpc("veto_admin_execute_remediation_promotion",{p_request_id:requestId});if(error)throw error;await refreshPromotions();return data;},[refreshPromotions]);
 const cancelPromotion=useCallback(async(requestId:string,reason:string)=>{if(!supabase)throw new Error("Supabase unavailable");const clean=reason.trim();if(clean.length<12)throw new Error("Cancellation reason must be at least 12 characters.");const {data,error}=await supabase.rpc("veto_admin_cancel_remediation_promotion",{p_request_id:requestId,p_reason:clean});if(error)throw error;await refreshPromotions();return data;},[refreshPromotions]);
 return{packet,reviews,promotions,loadingPromotions,error,loadPacket,loadReviews,loadReviewContext,signReview,requestPromotion,approvePromotion,executePromotion,cancelPromotion,refreshPromotions};
}
