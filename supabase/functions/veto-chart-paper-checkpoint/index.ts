/**
 * VETO V118 — strictly public Paper hash checkpoints.
 *
 * No API input can select private runs, no direct table mutation, and the
 * SERVICE_ROLE_KEY never reaches clients. This PUBLIC endpoint returns only
 * hashed anchors and strategy labels for public research observers.
 * It is intentionally NOT an immutable archive by itself.
 */
import {createClient} from "npm:@supabase/supabase-js@2.111.0";

const PROJECT_URL=Deno.env.get("SUPABASE_URL")??"";
const SERVER_KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const db=createClient(PROJECT_URL,SERVER_KEY,{
  auth:{persistSession:false,autoRefreshToken:false},
});
const MAX_PUBLIC_RUNS=20;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHA=/^[a-f0-9]{64}$/;
const result=(body:unknown,status=200)=>new Response(JSON.stringify(body),{
  status,headers:{
    "Content-Type":"application/json; charset=utf-8",
    "Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff",
    "Access-Control-Allow-Origin":"https://vetointelligence.com",
  },
});
type PublicRun={id:string;symbol:string;strategy:string;public_observer:boolean};
type ChainHead={
  seq:number;event_hash:string;execution_policy_hash:string;
  evaluator_source_tag:string|null;created_at:string;
};
Deno.serve(async(req:Request)=>{
 if(req.method!=="GET")return result({error:"METHOD_NOT_ALLOWED"},405);
 const url=new URL(req.url);
 const run=url.searchParams.get("run_id");
 const seqText=url.searchParams.get("seq");
 const historical=run!==null||seqText!==null;
 if(historical&&(!run||!UUID.test(run)||!seqText||!/^[1-9][0-9]{0,11}$/.test(seqText)))
  return result({error:"INVALID_ANCHOR_REQUEST"},400);
 if(!PROJECT_URL||!SERVER_KEY)return result({error:"SOURCE_NOT_CONFIGURED"},503);
 try{
  const {data:rows,error:listError}=await db
    .from("veto_chart_paper_agents")
    .select("id,symbol,strategy,public_observer")
    .eq("public_observer",true)
    .order("created_at",{ascending:true})
    .limit(MAX_PUBLIC_RUNS+1);
  if(listError||!rows||!Array.isArray(rows))return result({error:"SOURCE_UNAVAILABLE"},503);
  if(rows.length===0||rows.length>MAX_PUBLIC_RUNS)
   return result({error:"UNEXPECTED_PUBLIC_RUN_COUNT"},503);
  const publicRuns=rows as PublicRun[];
  if(publicRuns.some(x=>x.public_observer!==true||!UUID.test(x.id)||
    !["BTC","ETH","SOL"].includes(x.symbol)||!/^[A-Z_]{3,30}$/.test(x.strategy)))
   return result({error:"BAD_PUBLIC_RUN_DATA"},503);
  if(historical){
   if(!publicRuns.some(x=>x.id.toLowerCase()===run!.toLowerCase()))
    return result({error:"PUBLIC_RUN_NOT_FOUND"},404);
   const seq=Number(seqText);
   if(!Number.isSafeInteger(seq)||seq<=0)return result({error:"INVALID_ANCHOR_REQUEST"},400);
   const {data,error}=await db.from("veto_chart_paper_audit_chain")
    .select("event_hash").eq("run_id",run!).eq("seq",seq).maybeSingle();
   if(error)return result({error:"ANCHOR_UNAVAILABLE"},503);
   const hash=(data as {event_hash?:unknown}|null)?.event_hash;
   if(hash!==undefined&&hash!==null&&(typeof hash!=="string"||!SHA.test(hash)))
    return result({error:"BAD_ANCHOR_HASH"},503);
   return result({schema_version:1,type:"VETO_PUBLIC_PAPER_ANCHOR_V118",
      run_id:run,seq,found:typeof hash==="string",
      event_hash:typeof hash==="string"?hash:null});
  }
  const heads=await Promise.all(publicRuns.map(async r=>{
   const {data,error}=await db.from("veto_chart_paper_audit_chain")
    .select("seq,event_hash,execution_policy_hash,evaluator_source_tag,created_at")
    .eq("run_id",r.id).order("seq",{ascending:false}).limit(1).maybeSingle();
   if(error||!data)throw Error("MISSING_PUBLIC_CHAIN_HEAD");
   const h=data as ChainHead;
   if(!Number.isSafeInteger(h.seq)||h.seq<1||!SHA.test(h.event_hash)||
     !SHA.test(h.execution_policy_hash)||
     (h.evaluator_source_tag!==null&&!/^[a-f0-9]{12}$/.test(h.evaluator_source_tag))||
     !Number.isFinite(Date.parse(h.created_at)))
    throw Error("INVALID_PUBLIC_CHAIN_HEAD");
   return {run_id:r.id,symbol:r.symbol,strategy:r.strategy,
    head_sequence:h.seq,head_sha256:h.event_hash,
    execution_policy_sha256:h.execution_policy_hash,
    evaluator_source_tag:h.evaluator_source_tag,head_recorded_at:h.created_at};
  }));
  heads.sort((a,b)=>a.run_id.localeCompare(b.run_id));
  return result({
   schema_version:1,type:"VETO_PUBLIC_PAPER_HEADS_V118",
   captured_at_utc:new Date().toISOString(),
   scope:"PUBLIC_OBSERVERS_ONLY",
   source:"Supabase VETO public Paper audit chain",
   independent_immutable_archive:false,
   current_head_only:true,
   run_count:heads.length,runs:heads,
  });
 }catch{
  return result({error:"CHECKPOINT_SOURCE_UNAVAILABLE"},503);
 }
});
