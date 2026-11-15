/**
 * VETO HELIX / isolated, DISABLED-BY-DEFAULT forward PAPER coordinator.
 *
 * This source is scoped to the separate Charts QA project. Production disabled:
 * - Only the independent Charts release QA Supabase project is allowed.
 * - Requires explicit HELIX_PAPER_ENABLED=true + private scheduler secret.
 * - Requires operator-provisioned vc_helix_paper_worker_list and
 *   vc_helix_paper_commit SQL RPCs; missing RPC => 503, NEVER fallback.
 * - Public Binance quote observations + modeled PAPER fills only.
 * - NO user API keys, NO payment operations, NO real exchange orders.
 */
import {createClient} from "npm:@supabase/supabase-js@2.111.0";
import {captureBinanceHelixSnapshot} from "../../../src/domain/veto-helix-binance-feed.ts";
import {evaluateHelixResearch} from "../../../src/domain/veto-helix-research.ts";
import {advanceHelixPaper,type HelixPaperRun} from "../../../src/domain/veto-helix-paper-simulator.ts";

// Hard code-release gate. A config flag alone cannot declare unimplemented
// settled-funding accounting reliable. Keep entries OFF until the atomic
// funding receipt and gap-reconciliation path pass separate QA.
const HELIX_FUNDING_LEDGER_VERIFIED=false as const;
const HELIX_QA_ONLY="https://gwkuwnjwlquolcnwlxug.supabase.co";
const json=(payload:unknown,status=200)=>new Response(JSON.stringify(payload),{
  status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"},
});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function credentialMatch(got:string,expected:string):boolean{
  if(got.length<60||got.length>180||expected.length<60||expected.length>180||
    got.length!==expected.length)return false;
  const a=new TextEncoder().encode(got),b=new TextEncoder().encode(expected);
  let mismatch=0;
  for(let i=0;i<a.length;i++)mismatch|=a[i]!^b[i]!;
  return mismatch===0;
}
async function sha256(value:unknown):Promise<string>{
  const bytes=new TextEncoder().encode(JSON.stringify(value));
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,"0")).join("");
}
function parseRun(value:unknown):HelixPaperRun|null{
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const x=value as Partial<HelixPaperRun>;
  if(typeof x.runId!=="string"||!uuid.test(x.runId)||
    typeof x.ownerId!=="string"||!uuid.test(x.ownerId)||
    !["BTC","ETH","SOL"].includes(x.symbol??"")||
    !["RUNNING","PAUSED","RISK_HALTED"].includes(x.status??"")||
    !Number.isSafeInteger(x.sequence)||!Number.isSafeInteger(x.lastTickAt)||
    typeof x.initialUsd!=="number"||x.initialUsd<=0||
    typeof x.balanceUsd!=="number"||x.balanceUsd<0||
    x.source!=="BINANCE_USDM_CAPTURED_BOOK")return null;
  return x as HelixPaperRun;
}
Deno.serve(async(request:Request)=>{
  if(request.method!=="POST")return json({error:"METHOD_NOT_ALLOWED"},405);
  const origin=Deno.env.get("SUPABASE_URL")??"";
  const secret=Deno.env.get("HELIX_PAPER_SCHEDULER_SECRET")??"";
  const token=request.headers.get("x-veto-helix-scheduler")??"";
  if(origin!==HELIX_QA_ONLY)return json({error:"WRONG_SUPABASE_PROJECT"},503);
  if(Deno.env.get("HELIX_PAPER_ENABLED")!=="true"||
    Deno.env.get("HELIX_PAPER_MODE")!=="PROSPECTIVE_PAPER")
    return json({status:"DISABLED",reason:"HELIX_REQUIRES_SEPARATE_RELEASE_GATE"},503);
  if(!credentialMatch(token,secret))return json({error:"UNAUTHORIZED"},401);
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
  if(!serviceKey)return json({error:"SERVER_AUTH_UNAVAILABLE"},503);
  const db=createClient(origin,serviceKey,{
    auth:{persistSession:false,autoRefreshToken:false},
  });
  // Service-role RPC list must only return operator-approved pilot runs.
  // No client-facing create route exists.
  const list=await db.rpc("vc_helix_paper_worker_list");
  if(list.error||!Array.isArray(list.data))return json({error:"HELIX_RUN_STORAGE_NOT_READY"},503);
  if(list.data.length>12)return json({error:"HELIX_PILOT_CAP_EXCEEDED"},503);
  const runs=list.data.map(parseRun);
  if(runs.some(x=>!x))return json({error:"HELIX_RUN_RECORD_CORRUPT"},503);
  const approved=runs as HelixPaperRun[];
  if(!approved.length)return json({status:"IDLE",runs:0,recorded:0});
  const symbols=[...new Set(approved.map(r=>r.symbol))];
  const snapshot=new Map<string,Awaited<ReturnType<typeof captureBinanceHelixSnapshot>>>();
  const sourcesFailed:string[]=[];
  await Promise.all(symbols.map(async symbol=>{
    try{snapshot.set(symbol,await captureBinanceHelixSnapshot(symbol,10_000));}
    catch{sourcesFailed.push(symbol);}
  }));
  let recorded=0,duplicate=0,blocked=0,failed=0,haltedOnSourceLoss=0,
    withheldForFunding=0;
  for(const run of approved){
    const sample=snapshot.get(run.symbol);
    if(!sample){
      blocked++;
      // A stale/unavailable source is a safety incident, not a silent skip.
      // The service-only operator halt locks the same run row as the CAS
      // recorder, persists the reason and preserves any open paper position
      // for protective close as soon as a healthy quote becomes available.
      // No live trading keys or exchange actions exist in this worker.
      const halt=await db.rpc("vc_helix_paper_qa_operator_halt",{
        p_run_id:run.runId,
        p_reason:"HELIX_QA_MARKET_DATA_UNAVAILABLE",
      });
      const state=(halt.data as {state?:unknown}|null)?.state;
      if(!halt.error&&(state==="RISK_HALTED"||state==="ALREADY_HALTED"))
        haltedOnSourceLoss++;
      else failed++;
      continue;
    }
    // Fresh decision is bound to this run's own modeled equity, not a user
    // or browser-supplied capital number.
    const frame={...sample.frame,equityUsd:run.balanceUsd};
    const verdict=evaluateHelixResearch(frame);
    const decisionId="helix_"+run.runId.replaceAll("-","")+"_"+String(verdict.evidenceTime??sample.quote.sourceAt);
    let transition=advanceHelixPaper(run,sample.quote,verdict,decisionId);
    if(transition.state==="DUPLICATE"){duplicate++;continue;}
    if(transition.state==="BLOCKED"){blocked++;continue;}
    // Without an independently reconciled funding ledger, opening a
    // perpetual Paper position would produce materially incomplete PnL.
    // Record an explicit WAIT veto instead. Protective CLOSE is unaffected.
    if(transition.action==="OPEN"&&!HELIX_FUNDING_LEDGER_VERIFIED){
      const withheld=advanceHelixPaper(run,sample.quote,null,null);
      if(withheld.state!=="RECORDED"||withheld.action!=="WAIT"){
        failed++;continue;
      }
      transition={...withheld,reason:"FUNDING_LEDGER_NOT_READY"};
      withheldForFunding++;
    }
    // Source receipt and parameter digest stored with this single proposed
    // event. Database must atomically CAS sequence and append audit receipt.
    const sourceHash=await sha256({source:sample.reference,
      receipt:sample.receipt,daily:sample.frame.daily,
      fourHour:sample.frame.fourHour,book:sample.frame.book,
      fundingProxy:sample.frame.costs.fundingStressProxyBps});
    const event={
      protocol:"HELIX_PAPER_V1",action:transition.action,reason:transition.reason,
      decision:{id:decisionId,state:verdict.state,reason:verdict.reason,
        version:verdict.version,evidenceTime:verdict.evidenceTime},
      modeledFill:transition.fill,estimatedEquityUsd:transition.estimatedEquityUsd,
      quote:sample.quote,rateKind:sample.rateKind,feesKind:sample.feesKind,
      receipt:sample.receipt,mode:"FORWARD_PAPER_ONLY",
    };
    const saved=await db.rpc("vc_helix_paper_commit",{
      p_run_id:run.runId,p_expected_sequence:run.sequence,
      p_capture_at:new Date(sample.quote.at).toISOString(),
      p_exchange_at:new Date(sample.quote.sourceAt).toISOString(),
      p_next_state:transition.next,p_event:event,p_source_sha256:sourceHash,
    });
    if(saved.error){failed++;continue;}
    const state=(saved.data as {state?:unknown}|null)?.state;
    if(state==="RECORDED")recorded++;
    else if(state==="DUPLICATE")duplicate++;
    else failed++;
  }
  return json({status:failed||sourcesFailed.length?"DEGRADED":"OK",
    runs:approved.length,recorded,duplicate,blocked,failed,haltedOnSourceLoss,
    withheldForFunding,sourcesFailed,policy:"PAPER_ONLY",liveOrders:false},
    failed||sourcesFailed.length?503:200);
});
