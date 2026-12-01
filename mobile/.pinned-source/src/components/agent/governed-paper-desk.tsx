import {useEffect,useMemo,useState} from "react";
import {Activity,ArrowDownRight,ArrowUpRight,BrainCircuit,Clock3,
        LockKeyhole,RefreshCw,ShieldAlert,ShieldCheck} from "lucide-react";
import {supabase} from "@/lib/supabase";
import { GovernedPaperDiagnostics } from "@/components/agent/governed-paper-diagnostics";
import {governedPaperStatus,parseGovernedPaperProof,
  type GovernedPaperProof} from "@/domain/governed-paper-evidence";

const money=(v:number|null|undefined)=>v===null||v===undefined||!Number.isFinite(Number(v))
  ?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(Number(v));
const dt=(v:string|null|undefined)=>v&&Number.isFinite(Date.parse(v))
  ?new Date(v).toLocaleString():"—";
const num=(v:number|null|undefined,d=2)=>v===null||v===undefined||!Number.isFinite(Number(v))
  ?"—":Number(v).toFixed(d);
const card="min-w-0 rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-panel)] px-4 py-5 sm:px-5";
const tag="rounded-full border border-[var(--paper-border)] bg-white/[.035] px-3 py-1.5 text-[10px] font-bold tracking-wide text-[color:var(--paper-secondary)]";
function Direction({side}:{side:string|null}){
 const short=side==="SELL"||side==="SHORT";
 return <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[11px] font-semibold text-[color:var(--paper-ink)]">
   {short?<ArrowDownRight size={14}/>:<ArrowUpRight size={14}/>}
   {side||"—"}
 </span>;
}
export function GovernedPaperDesk({ru}:{ru:boolean}){
 const [proof,setProof]=useState<GovernedPaperProof|null>(null);
 const [busy,setBusy]=useState(true);
 const [error,setError]=useState("");
 const [revision,setRevision]=useState(0);
 const [authEpoch,setAuthEpoch]=useState(0);
 const [clock,setClock]=useState(Date.now());
 useEffect(()=>{
  if(!supabase)return;
  const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{
   setProof(null);setAuthEpoch(v=>v+1);
  });
  return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{
   if(!supabase){setBusy(false);setError("SUPABASE_NOT_CONFIGURED");return;}
   let live=true;
   async function update(){
    if(!supabase||!live)return;
    try{
      setBusy(true);
      const auth=await supabase.auth.getUser();
      if(!live)return;
      if(auth.error||!auth.data.user){setProof(null);setError("AUTH_REQUIRED");return;}
      const result=await supabase.rpc("veto_governed_paper_observatory");
      if(!live)return;
      if(result.error)throw result.error;
      const parsed=parseGovernedPaperProof(result.data);
      if(!parsed)throw Error("GOVERNED_PROOF_REJECTED");
      setProof(parsed);setError("");
    }catch(e){
      if(!live)return;
      setProof(null);setError(e instanceof Error?e.message:"GOVERNED_UNAVAILABLE");
    }finally{if(live){setBusy(false);setClock(Date.now());}}
   }
   void update();
   const timer=window.setInterval(()=>void update(),45_000);
   return ()=>{live=false;window.clearInterval(timer);};
 },[revision,authEpoch]);
 useEffect(()=>{
   const timer=window.setInterval(()=>setClock(Date.now()),15_000);
   return ()=>window.clearInterval(timer);
 },[]);
 const status=useMemo(()=>proof?governedPaperStatus(proof,clock):null,[proof,clock]);
 const portfolio=proof?.portfolio;
 const cycles=proof?.cycles??[];
 const intents=proof?.intents??[];
 const fills=proof?.fills??[];
 const positions=proof?.positions??[];
 return <div className="space-y-4 pb-8" data-governed-paper="owner-scoped-read-only">
   <section className={card+" relative overflow-hidden"}>
    <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-36 h-72 w-72 rounded-full bg-white/[.018] blur-3xl"/>
    <div className="relative flex flex-wrap items-start justify-between gap-4">
     <div className="max-w-3xl">
       <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[.16em] text-[color:var(--paper-secondary)]">
         <BrainCircuit size={15}/> VETO / GOVERNED EXECUTION / PAPER ONLY
       </div>
       <h2 className="mt-3 text-[clamp(1.5rem,3vw,2.4rem)] font-semibold tracking-[-.04em] text-[color:var(--paper-ink)]">
         {ru?"Один торговый интеллект. Проверяемый Paper.":"One intelligence. Auditable paper execution."}
       </h2>
       <p className="mt-2 max-w-2xl text-sm leading-6 text-[color:var(--paper-secondary)]">
         {ru?"Здесь отображаются реальные записи основной цепочки VETO: допуск к сделке → Decision Engine → Capital/Risk → Execution Gate → виртуальное исполнение. В отличие от отдельной лаборатории Paper Agent, решения не генерируются браузером или упрощённым SQL-ботом.":
         "These are recorded events from VETO's governed pipeline: Trade Admission → Decision Engine → Capital/Risk → Execution Gate → modeled PAPER fills. Unlike the separate Paper Agent lab, this page does not create trades or decisions."}
       </p>
     </div>
     <div className="flex flex-wrap items-center gap-2">
       <span className={tag}><LockKeyhole size={12} className="mr-1 inline"/>NO EXCHANGE WRITES</span>
       <button type="button" disabled={busy} onClick={()=>setRevision(n=>n+1)}
         className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--paper-border)] px-4 text-xs font-semibold text-[color:var(--paper-ink)] hover:bg-white/[.04] disabled:opacity-40">
         <RefreshCw size={15}/>{ru?"Обновить":"Refresh"}
       </button>
     </div>
    </div>
    <div className="relative mt-6 flex flex-wrap items-center gap-3 border-t border-[var(--paper-border)] pt-4">
      <span className={tag}>{busy?"CHECKING":status?.label??"UNAVAILABLE"}</span>
      <span className="inline-flex items-center gap-1.5 text-xs text-[color:var(--paper-secondary)]"><Clock3 size={14}/>
       {ru?"Последний цикл":"Last cycle"}: {dt(proof?.last_cycle_at)}</span>
      <span className={tag}>VERSIONED / GOVERNED VETO</span>
    </div>
   </section>

   <GovernedPaperDiagnostics ru={ru}/>

   {error&&<div role="alert" className="rounded-xl border border-[var(--paper-border)] p-4 text-sm text-[color:var(--paper-warning)]">
     {error==="AUTH_REQUIRED"?(ru?"Войди в аккаунт, чтобы видеть только свою приватную торговую историю.":"Sign in to view your private governed paper record."):error}
   </div>}
   {!error&&(!portfolio)&&<div className={card+" text-sm leading-6 text-[color:var(--paper-secondary)]"}>
      {busy?(ru?"Проверяем подключение к серверу…":"Checking server evidence…"):
        (ru?"У тебя пока нет активного Governed Paper Portfolio. Это отдельный счёт; существующие Paper Agent продолжают работать независимо.":
        "No active governed paper portfolio for this account. Existing SQL Paper Agents are independent and remain unchanged.")}
   </div>}
   {portfolio&&<>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
     {[
       [ru?"Виртуальный капитал":"Virtual starting equity",money(portfolio.initial_usd)],
       [ru?"Доступный виртуальный cash":"Available virtual cash",money(portfolio.cash_usd)],
       [ru?"Реализованный P&L":"Realized P&L",money(portfolio.realized_pnl_usd)],
       [ru?"Расходы / комиссии":"Modeled fees / funding",money(portfolio.fees_usd)+" / "+money(portfolio.funding_usd)]
     ].map(([label,value])=><div className={card} key={label}>
       <div className="text-[10px] font-bold uppercase tracking-[.11em] text-[color:var(--paper-secondary)]">{label}</div>
       <div className="mt-3 break-words font-mono text-xl font-semibold tracking-tight text-[color:var(--paper-ink)]">{value}</div>
     </div>)}
    </div>
    {!status?.fresh&&<div role="status" className="flex items-start gap-3 rounded-2xl border border-amber-300/20 bg-amber-300/[.04] p-4 text-xs leading-6 text-[color:var(--paper-warning)]">
      <ShieldAlert size={19} className="mt-0.5 shrink-0"/>
      <p>{ru?"РЕЖИМ ЗАЩИТЫ: основной VETO Governor не подтвердил свежие торговые решения. Статус RUNNING у другого Paper Agent не означает, что основной торговый интеллект торгует. Ни одну сделку здесь не выдумываем.":
       "FAIL-CLOSED: VETO Governor has no confirmed fresh decision. A separate SQL Paper Agent running is not evidence that the governed engine is trading. No trades are fabricated."}</p>
    </div>}
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
       <h3 className="text-lg font-semibold text-[color:var(--paper-ink)]">{ru?"Журнал решений VETO":"Actual VETO governed decisions"}</h3>
       <span className={tag}>TRADE ADMISSION → DECISION</span>
      </div>
      {cycles.length===0?<p className="mt-5 text-sm text-[color:var(--paper-secondary)]">{ru?"Нет зафиксированных решений для этого Paper Portfolio.":"No recorded decisions for this governed paper portfolio."}</p>:
       <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[700px] text-left text-xs">
       <thead className="border-b border-[var(--paper-border)] text-[10px] uppercase tracking-widest text-[color:var(--paper-secondary)]"><tr>
        <th className="px-2 py-3">ASSET</th><th className="px-2 py-3">DIRECTION</th>
        <th className="px-2 py-3">DECISION</th><th className="px-2 py-3">REASON / DATA GAP</th>
        <th className="px-2 py-3">OBSERVED AT</th>
       </tr></thead><tbody>{cycles.map(c=><tr key={c.id} className="border-b border-[var(--paper-border)] align-top text-[color:var(--paper-ink)]">
        <td className="px-2 py-3 font-mono font-semibold">{c.symbol}</td>
        <td className="px-2 py-3"><Direction side={c.direction}/></td>
        <td className="px-2 py-3 font-mono">{c.final_state}</td>
        <td className="max-w-[340px] px-2 py-3 text-[color:var(--paper-secondary)]">{c.reasons?.join(" · ")||c.data_gaps?.join(" · ")||"NO REASON"}</td>
        <td className="px-2 py-3 font-mono text-[color:var(--paper-secondary)]">{dt(c.created_at)}</td>
       </tr>)}</tbody></table></div>}
    </section>
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
       <h3 className="text-lg font-semibold text-[color:var(--paper-ink)]">{ru?"Risk Gate / Подтверждённые намерения":"Risk Gate / Authorized paper intents"}</h3>
       <span className={tag}>EXECUTION POLICY · NO LIVE ORDERS</span>
      </div>
      {intents.length===0?<p className="mt-5 text-sm leading-6 text-[color:var(--paper-secondary)]">{ru?"Нет записей Execution Gate. Пока не появятся допущенные сервером решения и рыночная маршрутизация, реальный торговый интеллект правильно воздерживается от сделок.":
       "No gate-evaluated intents. Until fresh admission, capital allocation and routing agree, governed paper execution must remain idle."}</p>:
      <div className="mt-4 grid gap-3 lg:grid-cols-2">{intents.map(i=><div key={i.id} className="rounded-xl border border-[var(--paper-border)] bg-white/[.015] p-4">
        <div className="flex flex-wrap items-center gap-2"><b className="font-mono text-sm text-[color:var(--paper-ink)]">{i.symbol}</b><Direction side={i.side}/><span className={tag}>{i.gate_decision} / {i.mode}</span></div>
        <div className="mt-3 grid grid-cols-2 gap-3 font-mono text-[11px] text-[color:var(--paper-secondary)]">
          <span>APPROVED<br/><strong className="text-[color:var(--paper-ink)]">{money(i.approved_notional_usd)}</strong></span>
          <span>LEVERAGE<br/><strong className="text-[color:var(--paper-ink)]">{num(i.leverage)}x</strong></span>
          <span>COST BPS<br/><strong className="text-[color:var(--paper-ink)]">{num(i.estimated_execution_cost_bps)}</strong></span>
          <span>EXECUTION<br/><strong className="text-[color:var(--paper-ink)]">{i.execution_state}</strong></span>
        </div>
        <p className="mt-3 text-[11px] leading-5 text-[color:var(--paper-secondary)]">{i.gate_reasons?.join(" · ")||"NO GATE VETO"} · {dt(i.evaluated_at)}</p>
      </div>)}</div>}
    </section>
    <section className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
       <h3 className="text-lg font-semibold text-[color:var(--paper-ink)]">{ru?"Реальные записи виртуальных исполнений":"Recorded modeled execution fills"}</h3>
       <span className={tag}>PAPER · PROTECTION EVIDENCE</span>
      </div>
      {fills.length===0?<p className="mt-5 text-sm leading-6 text-[color:var(--paper-secondary)]">{ru?"Подтверждённых модельных исполнений пока нет. Здесь нет демонстрационных сделок.":"No accepted modeled fills yet. No demo trades or fabricated returns."}</p>:
      <div className="mt-4 grid gap-3 md:grid-cols-2">{fills.map(f=><div key={f.id} className="rounded-xl border border-[var(--paper-border)] bg-white/[.016] p-4">
        <div className="flex flex-wrap items-center gap-2"><b className="font-mono text-base text-[color:var(--paper-ink)]">{f.symbol}</b><Direction side={f.side}/><span className={tag}>{f.venue}</span></div>
        <div className="mt-4 grid grid-cols-2 gap-3 text-[11px] text-[color:var(--paper-secondary)]">
         <span>SIMULATED FILL<br/><b className="font-mono text-sm text-[color:var(--paper-ink)]">{money(f.fill_price)}</b></span>
         <span>NOTIONAL<br/><b className="font-mono text-sm text-[color:var(--paper-ink)]">{money(f.filled_notional_usd)}</b></span>
         <span>STOP<br/><b className="font-mono text-sm text-[color:var(--paper-ink)]">{money(f.stop_price)}</b></span>
         <span>TARGET<br/><b className="font-mono text-sm text-[color:var(--paper-ink)]">{money(f.target_price)}</b></span>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--paper-border)] pt-3 text-[10px] text-[color:var(--paper-secondary)]">
          <span className="inline-flex items-center gap-1"><ShieldCheck size={13}/> {f.protection_coverage}</span>
          <time>{dt(f.filled_at)}</time>
        </div>
      </div>)}</div>}
    </section>
    {positions.length>0&&<section className={card}>
      <h3 className="text-lg font-semibold text-[color:var(--paper-ink)]">{ru?"Открытые виртуальные позиции":"Open modeled positions"}</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{positions.map(p=><div key={p.id} className="rounded-xl border border-[var(--paper-border)] p-4">
        <div className="flex items-center justify-between"><b className="font-mono text-sm text-[color:var(--paper-ink)]">{p.symbol}</b><Direction side={p.side}/></div>
        <div className="mt-3 text-xl font-semibold text-[color:var(--paper-ink)]">{money(p.notional_usd)}</div>
        <div className="mt-2 font-mono text-xs text-[color:var(--paper-secondary)]">UNREALIZED: {money(p.unrealized_pnl_usd)}</div>
      </div>)}</div>
    </section>}
    <div className="rounded-2xl border border-[var(--paper-border)] p-4 text-[11px] leading-6 text-[color:var(--paper-secondary)]">
      {ru?"Эти данные относятся к отдельному Governed Paper Portfolio и не смешиваются с балансом SQL Paper Agent или ручной практики. История исполнений не доказывает доходность в реальном рынке, а отсутствие сделок не считается ошибкой, если VETO выдаёт WAIT.":
       "This owned governed portfolio never merges balances with SQL Paper Agent or manual practice. Modeled fills do not prove live-market returns; WAIT is a valid risk-preserving decision."}
    </div>
   </>}
  </div>;
}
