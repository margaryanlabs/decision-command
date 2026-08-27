import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type EnterpriseContract={
  contract_id:string;
  organization_name:string;
  status:string;
  annual_price_usd:number;
  starts_at:string|null;
  ends_at:string|null;
  renewal_mode:string;
  signed_at:string|null;
  entitlements:null|{
    contract_state:string;
    allowed_modules:string[];
    max_users:number;
    max_accounts:number;
    max_assets:number;
    api_requests_per_minute:number;
    live_execution_allowed:false;
    audit_rights:boolean;
    support_tier:string;
    sla:{availability_pct:number;decision_latency_ms_p95:number;data_freshness_seconds_p95:number;support_response_minutes:number};
    reasons:string[];
    computed_at:string;
  };
};

export function useEnterpriseContract(){
  const[contract,setContract]=useState<EnterpriseContract|null>(null),[loading,setLoading]=useState(Boolean(supabase)),[error,setError]=useState<string|null>(null);
  useEffect(()=>{
    if(!supabase){setLoading(false);return;}
    let active=true;
    void supabase.rpc("veto_current_enterprise_contract").then(({data,error})=>{
      if(!active)return;
      if(error){setError(error.message);setContract(null);}else setContract((data??null) as EnterpriseContract|null);
      setLoading(false);
    });
    return()=>{active=false;};
  },[]);
  return{contract,loading,error};
}
