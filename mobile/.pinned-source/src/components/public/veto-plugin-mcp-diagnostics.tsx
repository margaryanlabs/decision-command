import { useEffect, useState } from "react";
import { Activity, ArrowUpRight, CheckCircle2, RefreshCw, ShieldAlert } from "lucide-react";
import { runVetoPublicMcpSelfTest, type VetoSelfTestResult } from "@/domain/veto-mcp-self-test";

/**
 * Intentional client-only button: no background health polling, tokens,
 * exchange credentials, visitor inputs or customer portfolio transfers.
 */
export function VetoPluginMcpDiagnostics() {
  const [result,setResult]=useState<VetoSelfTestResult|null>(null);
  const [running,setRunning]=useState(false);
  const [modelExpired,setModelExpired]=useState(false);
  const [pipelineExpired,setPipelineExpired]=useState(false);
  const [healthExpired,setHealthExpired]=useState(false);
  useEffect(()=>{
    setModelExpired(false);
    if(!result||result.readout!=="RECENT")return;
    const expiry=Date.parse(result.readoutExpiresAt??"");
    if(!Number.isFinite(expiry)){setModelExpired(true);return;}
    const timer=window.setTimeout(()=>setModelExpired(true),Math.max(0,expiry-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[result]);
  // Live source statuses expire in-place. A past 10/10 or 7/10 result is
  // historical evidence, never an indefinitely green status widget.
  useEffect(()=>{
    setPipelineExpired(false);
    if(!result?.pipelineCheckedAt)return;
    const expires=Date.parse(result.pipelineCheckedAt)+15_000;
    if(!Number.isFinite(expires)){setPipelineExpired(true);return;}
    const timer=window.setTimeout(()=>setPipelineExpired(true),Math.max(0,expires-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[result]);
  useEffect(()=>{
    setHealthExpired(false);
    if(!result?.healthAsOf)return;
    const expires=Date.parse(result.healthAsOf)+15_000;
    if(!Number.isFinite(expires)){setHealthExpired(true);return;}
    const timer=window.setTimeout(()=>setHealthExpired(true),Math.max(0,expires-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[result]);
  const stageName:Record<string,string>={
    SOURCE_CHECKPOINT_NOT_CURRENT:"source checkpoint",
    SCORING_NOT_CURRENT:"model scoring",
    MARKET_STATE_NOT_CURRENT:"market state",
    DECISION_NOT_CURRENT:"model publication",
  };
  const recentModel=result?.readout==="RECENT"&&!modelExpired;
  const pipelineFresh=!!result?.pipelineCheckedAt&&!pipelineExpired;
  const completePipeline=pipelineFresh&&result?.pipeline==="CURRENT";
  async function check() {
    if(running)return;
    setRunning(true);
    try {setResult(await runVetoPublicMcpSelfTest());}
    finally {setRunning(false);}
  }
  const healthy=result?.status==="PASS";
  const current=result?.health==="CURRENT"&&!healthExpired;
  const healthLabel=healthExpired?"Snapshot expired — rerun diagnostics":
    result?.health==="CURRENT"?"Recently published market states verified":
    result?.health==="PARTIAL"?"Only partial market-state coverage":
    result?.health==="UNAVAILABLE"?"Market-state source unavailable":
    "Not tested";
  return (
    <section aria-labelledby="veto-mcp-diagnostics" className="mt-12 overflow-hidden rounded-2xl border border-white/10 bg-[#101217] p-6 sm:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.19em] text-[#ff725c]">
            <Activity className="h-4 w-4"/> PUBLIC SERVER / RUNTIME CHECK
          </div>
          <h2 id="veto-mcp-diagnostics" className="mt-4 text-2xl font-semibold tracking-[-.04em] sm:text-3xl">
            Verify the actual MCP endpoint.
          </h2>
          <p className="mt-3 text-sm leading-7 text-white/60">
            Run an independent HTTP handshake, verify the published tool catalog
            and test a known $50 hypothetical stop-loss calculation.
            Source health, BTC model evidence and all ten four-stage analytical pipelines are checked independently.
          </p>
          <code className="mt-4 block break-all rounded-lg bg-black/30 px-4 py-3 text-xs text-white/70">
            https://veto-decision-command.vercel.app/mcp
          </code>
        </div>
        <button type="button" onClick={check} disabled={running}
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#ff553d] px-5 py-3 text-sm font-semibold text-[#101010] transition-colors hover:bg-[#ff725c] disabled:cursor-wait disabled:opacity-60">
          <RefreshCw aria-hidden className={`h-4 w-4 ${running?"animate-spin":""}`}/>
          {running?"Checking runtime...":"Run live diagnostics"}
        </button>
      </div>
      <div aria-live="polite" aria-atomic="true" className="mt-6 border-t border-white/10 pt-5">
        {!result ? <p className="text-sm text-white/45">Status not checked in this browser session.</p> : <>
          <div className="flex items-center gap-2">
            {healthy?<CheckCircle2 className="h-5 w-5 text-emerald-400"/>:<ShieldAlert className="h-5 w-5 text-[#ff725c]"/>}
            <p className="text-sm font-semibold">{healthy?"Public MCP protocol and sample risk calculation verified":"Public MCP check failed"}</p>
          </div>
          <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-white/10 bg-black/20 p-4">
              <p className="text-white/45">MCP protocol</p>
              <p className="mt-2 font-semibold">{result.protocolOk?"Handshake successful":"Not verified"}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 p-4">
              <p className="text-white/45">Read-only tools / risk math</p>
              <p className="mt-2 font-semibold">{result.toolCount===null?"Not verified":`${result.toolCount} tools`} · {result.riskMathOk?"Arithmetic verified":"Not verified"}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 p-4">
              <p className="text-white/45">BTC model evidence / VETO backend</p>
              <p className={`mt-2 font-semibold ${recentModel?"text-emerald-400":"text-white/70"}`}>
                {recentModel?`${result.readoutObservationCount} verified public model observation(s)`:
                  modelExpired||result.readout==="EXPIRED"?"Model observation expired":
                  result.readout==="NO_ADMISSION"?"Sources verified · no valid model admission":
                  result.readout==="INSUFFICIENT"?"Source verification incomplete":
                  result.readout==="UNAVAILABLE"?"Model readout unavailable":"Not checked"}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 p-4">
              <p className="text-white/45">Full pipeline / 4 stages × 10 assets</p>
              <p className={`mt-2 font-semibold ${completePipeline?"text-emerald-400":"text-white/70"}`}>
                {pipelineExpired?"Snapshot expired — refresh required":
                 result.pipeline==="CURRENT"&&pipelineFresh?`${result.pipelineCurrentAssets}/10 current at check time`:
                 result.pipeline==="PARTIAL"&&pipelineFresh?`${result.pipelineCurrentAssets??"?"}/10 current at check time · incomplete`:
                 result.pipeline==="UNAVAILABLE"?"Pipeline source unavailable":"Not verified"}
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/20 p-4">
              <p className="text-white/45">Market-state publishing</p>
              <p className={`mt-2 font-semibold ${current?"text-emerald-400":"text-white/70"}`}>{healthLabel}</p>
            </div>
          </div>
          {pipelineFresh&&result.pipelineIssues.length>0?
            <div className="mt-4 rounded-xl border border-[#ff553d]/25 bg-[#ff553d]/[.06] p-4" role="status">
              <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#ffad9c]">
                Attention / verified incomplete pipelines
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {result.pipelineIssues.map(issue=>
                  <span key={issue.symbol} className="rounded-lg border border-[#ff553d]/25 bg-black/30 px-3 py-2 text-xs text-white/80">
                    <strong>{issue.symbol}</strong> · {stageName[issue.stage]??"unverified stage"}
                  </span>)}
              </div>
              <p className="mt-3 text-[11px] leading-5 text-white/50">
                These are time-bounded backend observations, not exchange prices or permission to trade.
                Check System Status for the latest four-stage breakdown.
              </p>
            </div>:null}
          <p className="mt-3 text-xs text-white/40">
            Browser check: {result.checkedAt} · Result: {result.message}
            {result.healthAsOf?` · Source check: ${result.healthAsOf}`:""}
            {result.pipelineCheckedAt?` · Pipeline source checked: ${result.pipelineCheckedAt}`:""}
            {result.readoutAsOf?` · Model readout check: ${result.readoutAsOf}`:""}
            {result.readoutExpiresAt?` · Model evidence valid until: ${result.readoutExpiresAt}`:""}
          </p>
        </>}
      </div>
      <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#ff553d]/20 bg-[#ff553d]/[.045] p-4">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#ff725c]"/>
        <p className="text-xs leading-6 text-white/55">
          This tests our public backend only; it does <strong className="text-white/75">not</strong> connect the ChatGPT plugin to the MCP server.
          VETO includes the remote MCP dependency in its package, but the ChatGPT host may need you to install, enable or authorize that connection. The private plugin is not yet listed in the public directory.
          A market-state health observation is not a price feed, BUY/SELL decision or trade authorization.
        </p>
      </div>
      <a href="https://chatgpt.com/plugins/plugins_6accd8b07ef881918fa48749917949ad"
        target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-1 text-xs font-medium text-[#ff725c] hover:text-[#ff9f8c]">
        Open VETO personal plugin <ArrowUpRight className="h-3.5 w-3.5"/>
      </a>
    </section>
  );
}
