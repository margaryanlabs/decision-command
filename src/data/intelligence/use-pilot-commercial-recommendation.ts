import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type PilotCommercialRecommendation={
  generated_at:string;
  source_window_days:number;
  status:"HOLD"|"READY_FOR_COMMERCIAL_REVIEW";
  criteria_passed:boolean;
  pricing_tier:string|null;
  annual_price_usd:number|null;
  success_criteria:Record<string,unknown>;
  requested_scope:Record<string,unknown>;
  evidence:Record<string,unknown>;
  reasons:string[];
  methodology_version:string;
};

export function usePilotCommercialRecommendation(){
  const[row,setRow]=useState<PilotCommercialRecommendation|null>(null),[loading,setLoading]=useState(Boolean(supabase)),[error,setError]=useState<string|null>(null);
  useEffect(()=>{
    if(!supabase){setLoading(false);return;}
    let active=true;
    void supabase.rpc("veto_current_pilot_commercial_recommendation").then(({data,error})=>{
      if(!active)return;
      if(error){setError(error.message);setRow(null);}else setRow(data && typeof data==="object"?data as PilotCommercialRecommendation:null);
      setLoading(false);
    });
    return()=>{active=false;};
  },[]);
  return{row,loading,error};
}
