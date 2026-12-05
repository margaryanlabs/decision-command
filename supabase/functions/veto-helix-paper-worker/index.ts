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
import {captureBinanceHelixSnapshot,HelixFeedError} from "../../../src/domain/veto-helix-binance-feed.ts";
import {captureHelixSettledFunding,HelixFundingFeedError} from "../../../src/domain/veto-helix-funding-feed.ts";
import {stageHelixPaperFunding} from "../../../src/domain/veto-helix-funding-staging.ts";
import {parseHelixBoundRisk} from "../../../src/domain/veto-helix-runtime-risk.ts";
import {evaluateHelixResearch} from "../../../src/domain/veto-helix-research.ts";
import {advanceHelixPaper,type HelixPaperRun} from "../../../src/domain/veto-helix-paper-simulator.ts";
import {matchesPaperRecoveryIdentity} from "../../../src/domain/veto-helix-paper-recovery.ts";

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
type TrustedRunRecord={run:HelixPaperRun;lastCaptureAtMs:number|null};
async function readTrustedRun(
  db:ReturnType<typeof createClient>,
  expected:HelixPaperRun,
):Promise<TrustedRunRecord>{
  const result=await db.from("vc_helix_paper_runs")
    .select("id,owner_user_id,symbol,status,sequence,last_capture_at,state_jsonb")
    .eq("id",expected.runId).maybeSingle();
  if(result.error||!result.data)
    throw new Error("HELIX_QA_RUN_RECOVERY_UNAVAILABLE");
  const row=result.data;
  const restored=parseRun(row.state_jsonb);
  if(!restored||!matchesPaperRecoveryIdentity(row,expected,restored))
    throw new Error("HELIX_QA_RUN_RECOVERY_IDENTITY_CONFLICT");
  const lastCaptureAtMs=row.last_capture_at===null?null:
    Date.parse(String(row.last_capture_at));
  if(lastCaptureAtMs!==null&&(!Number.isSafeInteger(lastCaptureAtMs)||
    lastCaptureAtMs<=0))
    throw new Error("HELIX_QA_RUN_RECOVERY_CLOCK_INVALID");
  return {run:restored,lastCaptureAtMs};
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
  const discovered=runs as HelixPaperRun[];
  if(!discovered.length)return json({status:"IDLE",runs:0,recorded:0});
  // Funding must be journaled BEFORE the next market snapshot, otherwise
  // historical receipts could advance last_capture_at beyond the earlier
  // book snapshot and cause a false non-monotonic market CAS failure.
  // This remains QA-only and starts ONLY behind the private scheduler gate.
  const approved:HelixPaperRun[]=[];
  const fundingUnreconciled=new Set<string>();
  const fundingAccessRestricted=new Set<string>();
  let fundingRecorded=0,fundingFailed=0;
  for(const discoveredRun of discovered){
    if(!discoveredRun.open){approved.push(discoveredRun);continue;}
    try{
      const since=Math.max(discoveredRun.open.openedAt,
        discoveredRun.lastFundingAt);
      const history=await captureHelixSettledFunding(discoveredRun.symbol,since);
      const staging=stageHelixPaperFunding(discoveredRun,history);
      if(!staging.accepted||staging.proposals.length>6)
        throw new Error("HELIX_QA_FUNDING_STAGING_REFUSED");
      // Page exhaustion without truncation is NOT settlement-schedule
      // coverage. We cannot safely post a single modeled cashflow if
      // intervening funding events may be missing. Keep the run halted
      // until a separately audited, complete coverage protocol exists.
      // Importantly this veto precedes ALL funding ledger RPC writes.
      if(!staging.fundingTimelineCompletelyVerified)
        throw new Error("HELIX_QA_FUNDING_TIMELINE_UNVERIFIED");
      let authoritative=await readTrustedRun(db,discoveredRun);
      for(const proposed of staging.proposals){
        if(!authoritative.run.open||
           authoritative.run.ownerId!==discoveredRun.ownerId||
           authoritative.run.open.decisionId!==proposed.decisionId)
          throw new Error("HELIX_QA_FUNDING_POSITION_CHANGED");
        if(authoritative.run.lastFundingAt>=proposed.fundingTime){
          // Another scheduler may have committed this event. Do not assume
          // consistency: verify the immutable public economic event via SQL.
          const existing=await db.from("vc_helix_paper_funding_events")
            .select("event_id,funding_rate,mark_price")
            .eq("run_id",discoveredRun.runId).eq("event_id",proposed.eventId)
            .maybeSingle();
          if(existing.error||!existing.data||
             existing.data.event_id!==proposed.eventId||
             Number(existing.data.funding_rate)!==proposed.fundingRate||
             Number(existing.data.mark_price)!==proposed.markPrice)
            throw new Error("HELIX_QA_FUNDING_RECOVERY_MISMATCH");
          continue;
        }
        const captureMs=Math.max(Date.now(),
          (authoritative.lastCaptureAtMs??0)+1,
          history.observedAt+1);
        if(captureMs>Date.now()+3000)
          throw new Error("HELIX_QA_FUNDING_CAPTURE_CLOCK_INVALID");
        const digest=await sha256({
          source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY",
          eventId:proposed.eventId,sourceObservedAt:history.observedAt,
          symbol:discoveredRun.symbol,fundingTime:proposed.fundingTime,
          fundingRate:proposed.fundingRate,markPrice:proposed.markPrice,
          decisionId:proposed.decisionId,quantity:proposed.positionQuantity,
        });
        const saved=await db.rpc("vc_helix_paper_funding_commit",{
          p_run_id:discoveredRun.runId,
          p_expected_sequence:authoritative.run.sequence,
          p_funding_time:new Date(proposed.fundingTime).toISOString(),
          p_funding_rate:proposed.fundingRate,
          p_mark_price:proposed.markPrice,
          p_rate_type:"Regular",
          p_event_id:proposed.eventId,
          p_source_observed_at:new Date(history.observedAt).toISOString(),
          p_capture_at:new Date(captureMs).toISOString(),
          p_source_sha256:digest,
        });
        const settlementState=(saved.data as {state?:unknown}|null)?.state;
        if(saved.error||(settlementState!=="RECORDED"&&
                         settlementState!=="DUPLICATE"))
          throw new Error("HELIX_QA_FUNDING_TRANSACTION_UNAVAILABLE");
        authoritative=await readTrustedRun(db,discoveredRun);
        if(authoritative.run.lastFundingAt<proposed.fundingTime)
          throw new Error("HELIX_QA_FUNDING_TRANSACTION_NOT_REFLECTED");
        if(settlementState==="RECORDED")fundingRecorded++;
      }
      approved.push(authoritative.run);
    }catch(error){
      fundingFailed++;
      const isRestricted=error instanceof HelixFundingFeedError&&
        error.code==="PUBLIC_FUNDING_HTTP_451";
      const timelineUnverified=error instanceof Error&&
        error.message==="HELIX_QA_FUNDING_TIMELINE_UNVERIFIED";
      if(isRestricted)fundingAccessRestricted.add(discoveredRun.runId);
      fundingUnreconciled.add(discoveredRun.runId);
      // Explicit protection and owner-visible operator event. Never
      // treat unknown settlement history as permission to open trades.
      try{
        const halt=await db.rpc("vc_helix_paper_qa_operator_halt",{
          p_run_id:discoveredRun.runId,
          p_reason:isRestricted?"HELIX_QA_FUNDING_SOURCE_RESTRICTED_451":
            timelineUnverified?"HELIX_QA_FUNDING_TIMELINE_UNVERIFIED":
            "HELIX_QA_FUNDING_RECONCILIATION_UNAVAILABLE",
        });
        const state=(halt.data as {state?:unknown}|null)?.state;
        if(halt.error||(state!=="RISK_HALTED"&&state!=="ALREADY_HALTED"))continue;
        const restored=(await readTrustedRun(db,discoveredRun)).run;
        if(restored.status!=="RISK_HALTED")continue;
        // Continue protective CLOSE only after the halt is reflected in
        // authoritative state. Funding remains explicitly unreconciled.
        approved.push(restored);
      }catch{
        // Funding failure already makes the response DEGRADED (503).
        // Without a confirmed halt, do not fabricate follow-up marks.
      }
    }
  }
  const symbols=[...new Set(approved.map(r=>r.symbol))];
  const snapshot=new Map<string,Awaited<ReturnType<typeof captureBinanceHelixSnapshot>>>();
  const sourcesFailed:string[]=[];
  const sourceRestrictedSymbols:string[]=[];
  const restrictedMarket=new Set<string>();
  await Promise.all(symbols.map(async symbol=>{
    try{snapshot.set(symbol,await captureBinanceHelixSnapshot(symbol,10_000));}
    catch(error){
      sourcesFailed.push(symbol);
      if(error instanceof HelixFeedError&&
         error.code==="PUBLIC_SOURCE_HTTP_451"){
        restrictedMarket.add(symbol);
        sourceRestrictedSymbols.push(symbol);
      }
    }
  }));
  let recorded=0,duplicate=0,blocked=0,failed=0,haltedOnSourceLoss=0,
    withheldForFunding=0,withheldForPortfolio=0,haltedOnRiskContract=0,haltedOnUnfillableDepth=0;
  for(const discovered of approved){
    let run=discovered;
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
        p_reason:restrictedMarket.has(run.symbol)?
          "HELIX_QA_MARKET_SOURCE_RESTRICTED_451":
          "HELIX_QA_MARKET_DATA_UNAVAILABLE",
      });
      const state=(halt.data as {state?:unknown}|null)?.state;
      if(!halt.error&&(state==="RISK_HALTED"||state==="ALREADY_HALTED"))
        haltedOnSourceLoss++;
      else failed++;
      continue;
    }
    // Only a service-owned immutable snapshot can influence execution policy.
    // Missing/invalid risk means NO new Paper entries; any open position
    // gets an audited halt, then a protective exit on a healthy quote.
    const mandateRow=await db.from("vc_helix_paper_risk_snapshots")
      .select("run_id,owner_user_id,protocol_version,mode,risk_per_trade_pct,daily_stop_pct,gross_exposure_pct,symbols,direction,peak_drawdown_pct,max_trades_per_day,maximum_holding_hours,maximum_spread_bps,minimum_book_depth_usd,leverage,paper_only")
      .eq("run_id",run.runId).maybeSingle();
    const bound=mandateRow.error?null:
      parseHelixBoundRisk(mandateRow.data,run);
    if(!bound){
      const halt=await db.rpc("vc_helix_paper_qa_operator_halt",{
        p_run_id:run.runId,p_reason:"HELIX_QA_BOUND_RISK_MANDATE_UNAVAILABLE",
      });
      const state=(halt.data as {state?:unknown}|null)?.state;
      if(halt.error||(state!=="RISK_HALTED"&&state!=="ALREADY_HALTED")){
        failed++;continue;
      }
      haltedOnRiskContract++;
      if(!run.open){blocked++;continue;}
      try{run=(await readTrustedRun(db,run)).run;}
      catch{failed++;continue;}
    }
    // Fresh decision is bound to this run's own modeled equity, not a user
    // or browser-supplied capital number.
    const frame={...sample.frame,equityUsd:run.balanceUsd};
    const verdict=evaluateHelixResearch(frame);
    const decisionId="helix_"+run.runId.replaceAll("-","")+"_"+String(verdict.evidenceTime??sample.quote.sourceAt);
    let transition=advanceHelixPaper(run,sample.quote,bound?verdict:null,decisionId,bound);
    if(transition.state==="DUPLICATE"){duplicate++;continue;}
    if(transition.state==="BLOCKED"){
      blocked++;
      if(transition.reason==="PROTECTIVE_EXIT_UNFILLABLE_DEPTH"){
        // The modeled exit was NOT executed. Persist an owner-visible
        // operator halt and keep the Paper position open for a later
        // trusted book with enough liquidity. Never fabricate a full fill.
        const halt=await db.rpc("vc_helix_paper_qa_operator_halt",{
          p_run_id:run.runId,
          p_reason:"HELIX_QA_PROTECTIVE_EXIT_UNFILLABLE_DEPTH",
        });
        const status=(halt.data as {state?:unknown}|null)?.state;
        if(!halt.error&&(status==="RISK_HALTED"||status==="ALREADY_HALTED"))
          haltedOnUnfillableDepth++;
        else failed++;
      }
      continue;
    }
    // Without an independently reconciled funding ledger, opening a
    // perpetual Paper position would produce materially incomplete PnL.
    // Record an explicit WAIT veto instead. Protective CLOSE is unaffected.
    if(transition.action==="OPEN"&&!HELIX_FUNDING_LEDGER_VERIFIED){
      const withheld=advanceHelixPaper(run,sample.quote,null,null,bound);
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
      protocol:"HELIX_PAPER_V1",action:transition.action,
      reason:fundingUnreconciled.has(run.runId)?
        "FUNDING_UNRECONCILED | "+transition.reason:transition.reason,
      decision:{id:decisionId,state:verdict.state,reason:verdict.reason,
        version:verdict.version,evidenceTime:verdict.evidenceTime},
      modeledFill:transition.fill,estimatedEquityUsd:transition.estimatedEquityUsd,
      quote:sample.quote,rateKind:sample.rateKind,feesKind:sample.feesKind,
      receipt:sample.receipt,mode:"FORWARD_PAPER_ONLY",
    };
    const commit=(next:typeof transition.next, receipt:typeof event)=>db.rpc("vc_helix_paper_commit",{
      p_run_id:run.runId,p_expected_sequence:run.sequence,
      p_capture_at:new Date(sample.quote.at).toISOString(),
      p_exchange_at:new Date(sample.quote.sourceAt).toISOString(),
      p_next_state:next,p_event:receipt,p_source_sha256:sourceHash,
    });
    let saved=await commit(transition.next,event);
    const rejection=saved.error?.message;
    if(transition.action==="OPEN"&&saved.error?.code==="23514"&&
      (rejection==="HELIX_PORTFOLIO_BUDGET_NOT_ENABLED"||rejection==="HELIX_PORTFOLIO_BUDGET_EXCEEDED")){
      // The constraint failure rolled back the OPEN. A WAIT reuses the
      // original sequence and capture: a racing commit still wins the CAS.
      const wait=advanceHelixPaper(run,sample.quote,null,null,bound);
      if(wait.state!=="RECORDED"||wait.action!=="WAIT"){failed++;continue;}
      saved=await commit(wait.next,{...event,action:"WAIT",reason:rejection,
        modeledFill:wait.fill,estimatedEquityUsd:wait.estimatedEquityUsd});
      if(!saved.error)withheldForPortfolio++;
    }
    if(saved.error){failed++;continue;}
    const state=(saved.data as {state?:unknown}|null)?.state;
    if(state==="RECORDED")recorded++;
    else if(state==="DUPLICATE")duplicate++;
    else failed++;
  }
  return json({status:failed||sourcesFailed.length||fundingFailed?"DEGRADED":"OK",
    runs:approved.length,recorded,duplicate,blocked,failed,haltedOnSourceLoss,
    fundingRecorded,fundingFailed,
    withheldForFunding,withheldForPortfolio,haltedOnRiskContract,haltedOnUnfillableDepth,sourcesFailed,
    sourceRestrictedSymbols,
    fundingAccessRestrictedRuns:fundingAccessRestricted.size,
    policy:"PAPER_ONLY",liveOrders:false},
    failed||sourcesFailed.length||fundingFailed?503:200);
});
