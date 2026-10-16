import {useEffect,useState} from "react";
import {Activity,AlertCircle,ArrowRight,Clock3,RefreshCw,ShieldAlert} from "lucide-react";
import {supabase} from "@/lib/supabase";
import {evaluatePaperBlockerFreshness,paperBlockerCopy,parseGovernedBlockers,
 type GovernedPaperBlockers} from "@/domain/governed-paper-blocker-diagnostics";

const date=(v:string|null)=>v&&Number.isFinite(Date.parse(v))
 ?new Date(v).toLocaleString():"—";
const number=(v:number|null)=>v===null||!Number.isFinite(v)?"—":v.toFixed(2);
const chip="rounded-full border border-[var(--paper-border)] px-2.5 py-1.5 font-mono text-[10px] text-[color:var(--paper-secondary)]";

export function GovernedPaperDiagnostics({ru}:{ru:boolean}){
 const [report,setReport]=useState<GovernedPaperBlockers|null>(null);
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const [revision,setRevision]=useState(0);
 const [authEpoch,setAuthEpoch]=useState(0);
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{
  if(!supabase)return;
  const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{
   setReport(null);setAuthEpoch(v=>v+1);
  });
  return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{
  let alive=true;
  if(!supabase){setLoading(false);setError("SUPABASE_UNAVAILABLE");return;}
  async function refresh(){
   if(!alive||!supabase)return;
   setLoading(true);
   try{
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(!alive)return;
    if(authError||!user){setReport(null);setError("AUTH_REQUIRED");return;}
    const {data,error:e}=await supabase.rpc("veto_governed_paper_blocker_diagnostics");
    if(!alive)return;
    if(e)throw e;
    const parsed=parseGovernedBlockers(data);
    if(!parsed)throw Error("INVALID_OWNER_PROOF");
    setReport(parsed);setError("");
   }catch(e){
    if(!alive)return;
    setReport(null);setError(e instanceof Error?e.message:"READ_UNAVAILABLE");
   }finally{
    if(alive){setNow(Date.now());setLoading(false);}
   }
  }
  void refresh();
  const timer=window.setInterval(()=>void refresh(),60_000);
  return ()=>{alive=false;window.clearInterval(timer);};
 },[revision,authEpoch]);
 useEffect(()=>{
  const clock=window.setInterval(()=>setNow(Date.now()),15_000);
  return ()=>window.clearInterval(clock);
 },[]);
 const readFresh=report!==null&&evaluatePaperBlockerFreshness(report,now);
 const globalBlocker=readFresh&&report?report.global_blocker:"READBACK_STALE";
 const bindingExplanation=readFresh&&report&&!report.paper_binding_active?
   paperBlockerCopy(report.binding_issue,ru):null;
 return <section id="governed-paper-blocker-diagnostics"
  className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-4 sm:p-6">
  <div className="flex flex-wrap items-start justify-between gap-4">
   <div>
    <div className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.17em] text-[color:var(--paper-secondary)]">
     <Activity size={15}/> VETO / EXECUTION BOTTLENECK MAP
    </div>
    <h3 className="mt-2 text-xl font-semibold tracking-tight text-[color:var(--paper-ink)]">
     {ru?"Почему VETO не открывает сделки?":"Why is VETO not opening trades?"}
    </h3>
    <p className="mt-2 max-w-3xl text-xs leading-6 text-[color:var(--paper-secondary)]">
     {ru?"Фактические этапы: рыночный допуск → лимит капитала → маршрут → автономное решение. WAIT — нормальное решение для защиты денег. Диагностика только читает записи и никогда не запускает сделку.":
     "Actual gates: market admission → capital limit → execution route → governed decision. WAIT is a valid risk-preserving result. This view is read-only and never submits a trade."}
    </p>
   </div>
   <button type="button" onClick={()=>setRevision(x=>x+1)} disabled={loading}
     className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--paper-border)] px-4 text-xs font-semibold text-[color:var(--paper-ink)] disabled:opacity-40">
     <RefreshCw size={14}/>{ru?"Проверить":"Refresh"}
   </button>
  </div>
  {error?<div role="alert" className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/[.04] p-3 text-xs leading-6 text-[color:var(--paper-warning)]">
    {error==="AUTH_REQUIRED"?(ru?"Для диагностики войди в VETO.":"Sign in to VETO to see private diagnostics."):error}
   </div>:<div role="status" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3">
    <span className="inline-flex items-center gap-2 text-xs font-bold text-[color:var(--paper-ink)]">
     <ShieldAlert size={16}/>{loading?"CHECKING":globalBlocker==="READBACK_STALE"?(ru?"НЕТ СВЕЖЕЙ ДИАГНОСТИКИ":"DIAGNOSTICS STALE"):paperBlockerCopy(globalBlocker,ru)}
    </span>
    <span className={chip}><Clock3 size={12} className="mr-1 inline"/>{date(report?.observed_at??null)}</span>
    <span className={chip}>NO TRADE AUTHORITY</span>
   </div>}
  {report&&readFresh&&<>
   {bindingExplanation&&<div role="status" className="mt-3 flex items-start gap-3 rounded-xl border border-amber-300/20 bg-amber-300/[.035] p-4 text-xs leading-6 text-[color:var(--paper-warning)]">
    <ShieldAlert size={18} className="mt-0.5 shrink-0"/>
    <span>{bindingExplanation}. {ru?"Автоматически менять привязку нельзя: это новый виртуальный капитал и отдельное разрешение оператора. Даже перепривязка не включает реальные деньги.":"Binding must not be silently changed after an account reset. It requires a separate authorized operator action; it never enables real capital."}</span>
   </div>}
   <div className="mt-4 grid gap-3 sm:grid-cols-3">
    {[
     [ru?"Последнее решение":"Last governed cycle",date(report.last_governed_cycle_at)],
     [ru?"Расчёты капитала":"Capital allocations",String(report.allocation_count)],
     [ru?"Маршруты исполнения":"Execution plans",String(report.route_count)],
    ].map(([label,value])=><div key={label} className="rounded-xl border border-[var(--paper-border)] px-4 py-3">
     <p className="text-[10px] uppercase tracking-widest text-[color:var(--paper-secondary)]">{label}</p>
     <p className="mt-2 break-words font-mono text-xs font-bold text-[color:var(--paper-ink)]">{value}</p>
    </div>)}
   </div>
   <p className="mt-3 text-[11px] text-[color:var(--paper-secondary)]">
    {ru?"Режим":"Mode"}: {report.mode??"—"} ·
    {ru?" Привязка ":" Binding "}{report.paper_binding_active?"ACTIVE":"INACTIVE"} ·
    {ru?"Аварийная блокировка":"Kill switch"}: {report.kill_switch===true?"ON":report.kill_switch===false?"OFF":"UNKNOWN"}
   </p>
   {report.assets.length===0?
    <p className="mt-4 text-sm text-[color:var(--paper-secondary)]">
     {ru?"Нет доступных наблюдений рыночного допуска. Это не является разрешением на торговлю.":"No observed market admission records. This does not authorize trading."}
    </p>:
   <div className="mt-5 grid gap-3 lg:grid-cols-2">
    {report.assets.map(asset=>{
      const admitted=asset.admission_action==="ENTER_LONG"||asset.admission_action==="ENTER_SHORT";
      return <div key={asset.symbol+":"+(asset.direction??"none")} className="min-w-0 rounded-xl border border-[var(--paper-border)] bg-white/[.014] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
         <div className="flex items-center gap-2"><strong className="font-mono text-sm text-[color:var(--paper-ink)]">{asset.symbol}</strong>
          <span className={chip}>{asset.direction?.toUpperCase()??"—"}</span></div>
         <span className={chip}>{asset.admission_action??"NO ADMISSION"}</span>
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs font-semibold leading-5 text-[color:var(--paper-ink)]">
         <AlertCircle size={16} className="shrink-0 text-[color:var(--paper-warning)]"/>
         {paperBlockerCopy(asset.blocker,ru)}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--paper-border)] pt-3 text-[10px] text-[color:var(--paper-secondary)]">
         <span>RISK / ALLOC<br/><b className="font-mono text-[color:var(--paper-ink)]">{asset.allocation_state??"NO DATA"}</b></span>
         <span>EXEC ROUTE<br/><b className="font-mono text-[color:var(--paper-ink)]">{asset.route_state??"NO DATA"}</b></span>
         <span>GOVERNOR<br/><b className="font-mono text-[color:var(--paper-ink)]">{asset.governor_state??"NO DATA"}</b></span>
        </div>
        <p className="mt-3 text-[10px] leading-5 text-[color:var(--paper-secondary)]">
         {ru?"Ожидаемый edge / минимальный":"Net edge / required"}: {number(asset.net_edge_bps)} / {number(asset.required_edge_bps)} bps
        </p>
        {asset.review_reasons.length>0&&
         <div className="mt-2 flex flex-wrap gap-1.5">{asset.review_reasons.slice(0,4).map((s,i)=>
           <span key={i} className="rounded-md border border-[var(--paper-border)] px-2 py-1 text-[10px] text-[color:var(--paper-secondary)]">{s.replaceAll("_"," ")}</span>)}
         </div>}
        <p className="mt-3 flex items-center gap-1 text-[10px] text-[color:var(--paper-secondary)]">
         <ArrowRight size={12}/>{date(asset.admission_at)}
         {admitted?" · "+(ru?"Кандидат на дальнейшие проверки":"Subject to all later gates"):""}
        </p>
       </div>;
    })}
   </div>}
   <p className="mt-4 text-[10px] leading-5 text-[color:var(--paper-secondary)]">
    {ru?"Важно: Candidate Action носит исследовательский характер и не разрешает открывать сделки. Даже READY не отменяет Execution Gate, биржевые расходы и проверку свежести.":
      "Candidate Action is only research context. Even READY cannot override the execution gate, real-market frictions or freshness checks."}
   </p>
  </>}
 </section>;
}
