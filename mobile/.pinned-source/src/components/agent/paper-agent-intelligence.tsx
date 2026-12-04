import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, ArrowRight, BarChart3, Bot, BrainCircuit, CircleHelp, FlaskConical, Gauge, ShieldAlert, ShieldCheck } from "lucide-react";
import { useLiveRegimeProof } from "@/data/intelligence/use-live-regime-proof";
import {
  paperAgentDossier,paperAgentReason,paperAgentTrace,
  type AgentLedger,
} from "@/domain/paper-agent-intelligence";

const money=(n:number|null)=>n===null||!Number.isFinite(n)?"—":
  new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const percent=(n:number|null)=>n===null||!Number.isFinite(n)?"—":n.toFixed(2)+"%";
const time=(s:string)=>new Date(s).toLocaleString("en-GB",{hour:"2-digit",minute:"2-digit",day:"2-digit",month:"short",timeZone:"UTC"})+" UTC";
const decisionColors:Record<string,string>={
  BUY:"border-[#7cc1a6]/30 bg-[#7cc1a6]/[.09] text-[color:var(--paper-positive)]",
  CLOSE:"border-[#df9595]/30 bg-[#df9595]/[.07] text-[color:var(--paper-negative)]",
  WAIT:"border-[#aaaaaa]/25 bg-[#aaaaaa]/[.07] text-[color:var(--paper-secondary)]",
  BLOCKED:"border-amber-300/20 bg-amber-300/[.075] text-[color:var(--paper-warning)]",
};
const label=(a:string,ru:boolean)=>a==="NO_OBSERVATIONS"?(ru?"Нет подтверждённых наблюдений":"No observed evidence"):
  a==="EARLY_SAMPLE"?(ru?"Ранняя выборка":"Early sample"):
  a==="LIMITED_SAMPLE"?(ru?"Ограниченная выборка":"Limited sample"):
  ru?"Исследовательская стадия":"Research only";

export function PaperAgentIntelligence({run,ru,now}:{
  run:AgentLedger|null;ru:boolean;now:number;
}) {
  const [selectedSlot,setSelectedSlot]=useState<string|null>(null);
  const audit=useMemo(()=>paperAgentDossier(run,now),[run,now]);
  const trace=useMemo(()=>run?paperAgentTrace(run,now):[],[run,now]);
  // VETO context is independent, read-only, and current-only. It never claims
  // to represent the market context at the time of an earlier paper fill.
  const regime=useLiveRegimeProof(run?.symbol??"BTC");
  const moments=useMemo(()=>{
    if(!run)return [];
    return run.marks.filter(m=>{
      const at=Date.parse(m.slot);
      return Number.isFinite(at)&&at<=now+5000&&at>0&&
        Number.isFinite(m.price)&&m.price>0&&
        ["BUY","CLOSE","BLOCKED","WAIT"].includes(m.decision);
    }).sort((a,b)=>Date.parse(b.slot)-Date.parse(a.slot)).slice(0,32);
  },[run,now]);
  const active=moments.find(m=>m.slot===selectedSlot)??moments[0]??null;
  const activeTrace=active?trace.find(f=>Math.floor(Date.parse(f.created_at)/60000)===
    Math.floor(Date.parse(active.slot)/60000))??null:null;
  const chart=trace.filter(f=>f.side==="CLOSE"&&Number.isFinite(f.realized_pnl_delta))
    .slice(0,36).reverse().map((f,i)=>({at:i+1,pnl:f.realized_pnl_delta,reason:f.reason}));
  const evidenceFresh=regime.isLive&&regime.regime!==null;
  const regimeItem=regime.regime;
  return <section id="veto-agent-intelligence" className="space-y-4 scroll-mt-24">
    <div className="relative overflow-hidden rounded-[25px] border border-[var(--paper-border)] bg-[var(--paper-panel-deep)] px-5 py-6 sm:px-7">
      
      <header className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl">
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.19em] text-[color:var(--paper-secondary)]"><BrainCircuit size={16}/>VETO / AGENT INTELLIGENCE / 04</p>
          <h2 className="mt-3 text-[clamp(1.7rem,3.2vw,2.65rem)] font-semibold leading-[1.1] tracking-[-.05em] text-[color:var(--paper-secondary)]">
            {ru?"Почему агент торгует — и есть ли у него преимущество?":"Why did the agent trade — and is there evidence of an edge?"}
          </h2>
          <p className="mt-3 max-w-2xl text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
            "Разбираем только записанные сервером решения, виртуальные исполнения и ограниченные наблюдения. Текущий рыночный контекст VETO показывается отдельно: он не переписывает причины старых сделок и не разрешает новые.":
            "Inspect recorded server decisions, modeled fills and bounded observations. Current VETO research context is separate: it neither rewrites historic fill reasons nor grants trading authority."}</p>
        </div>
        <div className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-amber-300/20 bg-amber-300/[.04] px-3 text-[10px] font-bold tracking-widest text-[color:var(--paper-warning)]">
          <ShieldCheck size={15}/> NO LIVE ORDER AUTHORITY
        </div>
      </header>
      {audit&&run?<div className="relative mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          [ru?"Выборка":"Observed marks",String(audit.marks),ru?"Макс. 240 в сводке":"Capped source window"],
          [ru?"Закрытий":"Closed trades",String(audit.closes),ru?"Модельное исполнение":"Paper fills only"],
          [ru?"Профит/убыток":"Close P&L",money(audit.outcomePnlUsd),ru?"По доступным CLOSE":"Within returned CLOSE fills"],
          [ru?"Процент побед":"Win rate",percent(audit.winRatePct),ru?"От 5 закрытий":"Available after 5 closes"],
          [ru?"Profit Factor":"Profit Factor",audit.profitFactor===null?"—":audit.profitFactor.toFixed(2),ru?"От 10 закрытий и убытков":"Requires 10 closes and losses"],
          [ru?"Просадка":"Sample drawdown",percent(audit.sampleDrawdownPct),ru?"Не полная история":"Not a lifetime maximum"],
        ].map(([name,value,sub])=><div key={name} className="min-w-0 rounded-2xl border border-[#454545]/80 bg-[var(--paper-inset)] p-3 sm:p-4">
          <p className="text-[10px] font-medium text-[color:var(--paper-secondary)]">{name}</p>
          <b className="mt-2 block break-words font-mono text-[clamp(.95rem,1.8vw,1.55rem)] font-semibold tracking-tight text-[color:var(--paper-ink)]">{value}</b>
          <p className="mt-1 text-[9px] leading-4 text-[color:var(--paper-secondary)]">{sub}</p>
        </div>)}
      </div>:<div className="relative mt-6 rounded-xl border border-white/[.085] bg-white/[.025] p-6 text-sm text-[color:var(--paper-secondary)]">
        {ru?"Запусти серверный Paper Agent, чтобы появились записанные решения и аналитика.":"Start a server Paper Agent to collect documented decisions and outcome evidence."}
      </div>}
      {audit&&<div className="relative mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-[#927e66]/25 bg-[#b49470]/[.055] px-4 py-3 text-xs text-[color:var(--paper-warning)]">
        <ShieldAlert size={16} className="shrink-0"/><b>{label(audit.evidenceVerdict,ru)}</b>
        <span className="text-[color:var(--paper-secondary)]">{ru?
          "Статистика не подтверждает прибыльность на будущих данных и не означает готовность к реальному капиталу.":
          "Not evidence of future profitability or live-capital readiness."}</span>
      </div>}
    </div>

    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.43fr)_minmax(310px,.83fr)]">
      <section className="min-w-0 overflow-hidden rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.065] p-5 sm:p-6">
          <div><p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.17em] text-[color:var(--paper-secondary)]"><Bot size={16}/> DECISION EXPLAINER</p>
            <h3 className="mt-2 text-lg font-semibold text-[color:var(--paper-ink)]">{ru?"Что видел и решил агент":"Recorded reason and action"}</h3></div>
          <span className="font-mono text-[10px] text-[color:var(--paper-secondary)]">{moments.length} {ru?"последних решений":"recent events"}</span>
        </div>
        {active?<div className="grid min-w-0 md:grid-cols-[minmax(0,.82fr)_minmax(0,1fr)]">
          <div className="max-h-[390px] space-y-1 overflow-y-auto border-b border-white/[.065] p-3 md:border-b-0 md:border-r">
            {moments.map((mark,i)=><button type="button" key={mark.slot} aria-pressed={active.slot===mark.slot}
              onClick={()=>setSelectedSlot(mark.slot)} className={"flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-3 text-left transition "+(mark.slot===active.slot?"border-[var(--paper-accent-border)]/40 bg-[var(--paper-accent-muted)]":"border-transparent bg-white/[.02] hover:bg-white/[.055]")}>
              <span><b className={"inline-flex rounded-md border px-2 py-1 font-mono text-[10px] "+(decisionColors[mark.decision]??decisionColors["WAIT"])}>{mark.decision}</b>
                <span className="mt-2 block text-[10px] text-[color:var(--paper-secondary)]">{time(mark.slot)}</span></span>
              <span className="font-mono text-xs font-semibold text-[color:var(--paper-secondary)]">{Number(mark.price).toLocaleString("en-US",{maximumFractionDigits:2})}</span>
            </button>)}
          </div>
          <div className="p-5 sm:p-6">
            <span className={"inline-flex items-center rounded-lg border px-3 py-1.5 font-mono text-xs font-bold "+(decisionColors[active.decision]??decisionColors["WAIT"])}>{active.decision}</span>
            <h4 className="mt-4 text-lg font-semibold leading-snug text-[color:var(--paper-secondary)]">{paperAgentReason(active.reason,ru)}</h4>
            <p className="mt-3 font-mono text-xs text-[color:var(--paper-secondary)]">{active.reason}</p>
            <div className="mt-6 grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-3"><p className="text-[color:var(--paper-secondary)]">{ru?"Цена наблюдения":"Observed mark"}</p><b className="mt-1 block font-mono text-[color:var(--paper-ink)]">{money(Number(active.price))}</b></div>
              <div className="rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-3"><p className="text-[color:var(--paper-secondary)]">{ru?"Капитал в записи":"Recorded equity"}</p><b className="mt-1 block font-mono text-[color:var(--paper-ink)]">{money(Number(active.equity_usd))}</b></div>
            </div>
            <div className="mt-4 rounded-xl border border-white/[.065] bg-white/[.025] p-3 text-[11px] leading-5 text-[color:var(--paper-secondary)]">
              {activeTrace?
                <><b className={activeTrace.state==="LINKED"?"text-[color:var(--paper-positive)]":"text-[color:var(--paper-warning)]"}>{activeTrace.state.replaceAll("_"," ")}</b>
                  <p className="mt-1">{ru?"Виртуальное исполнение:":"Recorded simulated fill:"} {money(Number(activeTrace.modeled_price))} · {activeTrace.side}</p>
                  {activeTrace.state!=="LINKED"&&<p className="mt-1 text-[color:var(--paper-warning)]">{ru?"Действие в журнале и минутное решение не совпадают; без дополнительной проверки не считаем их доказанно связанными.":"Fill and same-minute decision do not match; provenance is not verified."}</p>}
                </>:
                <><CircleHelp className="mr-1 inline" size={14}/>{ru?"На эту минуту не найдено связанного виртуального исполнения. WAIT и BLOCKED обычно не создают сделку.":"No linked simulated fill in this minute. WAIT and BLOCKED normally do not generate a fill."}</>}
            </div>
          </div>
        </div>:<div className="flex min-h-72 items-center justify-center p-6 text-center text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?"Серверных решений пока нет — их нельзя имитировать красивой историей.":"No server decisions yet. We do not fabricate a decision timeline."}</div>}
      </section>

      <section className="min-w-0 rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-2"><div><p className="text-[10px] font-bold tracking-[.17em] text-[color:var(--paper-secondary)]">VETO / LIVE RESEARCH CONTEXT</p>
          <h3 className="mt-2 text-lg font-semibold text-[color:var(--paper-ink)]">{ru?"Что рынок показывает сейчас":"Current research context"}</h3></div><FlaskConical className="text-[color:var(--paper-secondary)]" size={21}/></div>
        <p className="mt-3 text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru?
          "Исследовательский режим VETO из независимого публичного потока. Это текущее наблюдение, а НЕ объяснение прошлых сделок и НЕ команда агенту.":
          "Independent live market regime evidence. Current context only — not historic fill evidence and never a trading command."}</p>
        {regimeItem&&evidenceFresh?<div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300/15 bg-emerald-300/[.045] px-4 py-3">
            <span className="font-mono text-xs font-bold text-[color:var(--paper-positive)]">{regimeItem.primary_regime.replaceAll("_"," ")}</span>
            <span className="font-mono text-xs text-[color:var(--paper-positive)]">FRESH · {regimeItem.regime_confidence.toFixed(0)}/100</span>
          </div>
          {Object.entries(regimeItem.probabilities)
            .filter(([key,value])=>Number.isFinite(value)&&value>=0&&value<=100)
            .sort((a,b)=>b[1]-a[1]).slice(0,4).map(([name,value])=><div key={name}>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[color:var(--paper-secondary)]"><span>{name.replaceAll("_"," ")}</span><b className="font-mono">{value.toFixed(0)}%</b></div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[.08]"><div className="h-full rounded-full bg-[#aaaaaa]" style={{width:value+"%"}}/></div>
            </div>)}
          <p className="text-[10px] leading-5 text-[color:var(--paper-secondary)]">SOURCE · VETO LIVE REGIME · {time(regimeItem.observed_at)} · {regimeItem.regime_model_version}</p>
        </div>:<div className="mt-5 flex min-h-32 flex-col items-center justify-center rounded-xl border border-amber-300/10 bg-amber-300/[.025] px-5 text-center">
          <ShieldAlert size={23} className="text-[color:var(--paper-warning)]"/>
          <p className="mt-3 text-xs leading-6 text-[color:var(--paper-warning)]">{ru?"Свежего подтверждённого исследовательского режима нет. Ничего не прогнозируем.":"No fresh verified regime. No regime prediction is fabricated."}</p>
        </div>}
        <Link to="/research-terminal" className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/10 px-3 text-[11px] font-semibold text-[color:var(--paper-secondary)] hover:bg-white/[.045]">{ru?"Открыть исследования VETO":"Explore VETO Research"}<ArrowRight size={14}/></Link>
      </section>
    </div>

    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(310px,.8fr)]">
      <section className="min-w-0 overflow-hidden rounded-[23px] border border-white/[.09] bg-[var(--paper-panel)]">
        <div className="flex items-center gap-3 border-b border-white/[.065] p-5"><BarChart3 size={17} className="text-[color:var(--paper-secondary)]"/><div>
          <h3 className="text-sm font-semibold text-[color:var(--paper-ink)]">{ru?"Результаты закрытых сделок":"Modeled trade outcomes"}</h3>
          <p className="mt-1 text-[10px] text-[color:var(--paper-secondary)]">{ru?"Включает только сохранённые CLOSE; это не кривая капитала всей стратегии.":"Recorded CLOSE results only, not total lifetime P&L."}</p></div></div>
        {chart.length?<div className="h-[285px] min-w-0 p-4 sm:p-6"><ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart} margin={{top:10,right:15,left:2,bottom:2}}>
            <CartesianGrid stroke="#454545" strokeDasharray="2 6" opacity={.45} vertical={false}/>
            <XAxis dataKey="at" tick={{fill:"#aaaaaa",fontSize:10}} tickLine={false} axisLine={false}/>
            <YAxis tick={{fill:"#aaaaaa",fontSize:10}} tickLine={false} axisLine={false} width={53} tickFormatter={n=>"$"+Number(n).toFixed(0)}/>
            <Tooltip formatter={v=>[money(Number(v)),"Paper CLOSE P&L"]} contentStyle={{background:"#171717",border:"1px solid #454545",borderRadius:12,color:"#e7eff3"}}/>
            <ReferenceLine y={0} stroke="#aaaaaa" strokeDasharray="2 4"/>
            <Bar dataKey="pnl" maxBarSize={28} radius={[3,3,0,0]} isAnimationActive={false}>
              {chart.map((row,i)=><Cell key={i} fill={row.pnl>=0?"#82c3a6":"#d99194"}/>)}
            </Bar>
          </BarChart></ResponsiveContainer></div>:
          <div className="flex h-[255px] flex-col items-center justify-center gap-2 px-7 text-center text-xs leading-6 text-[color:var(--paper-secondary)]"><Activity size={26} className="text-[color:var(--paper-secondary)]"/>{ru?"Закрытых виртуальных сделок пока нет. Сначала нужны реальные наблюдения агента.":"No recorded simulated CLOSE fills. Results cannot be inferred yet."}</div>}
      </section>
      <section className="rounded-[23px] border border-white/[.09] bg-[var(--paper-panel)] p-5 sm:p-6">
        <h3 className="flex items-center gap-2 text-sm font-bold text-[color:var(--paper-secondary)]"><Gauge size={17} className="text-[color:var(--paper-warning)]"/>{ru?"Проверка перед реальными деньгами":"Live-capital evidence gate"}</h3>
        <p className="mt-3 text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru?
          "Система показывает пробелы в доказательствах, а не выдаёт торговые рекомендации или гарантии доходности.":
          "Evidence gaps, not live-capital approval or a performance promise."}</p>
        {audit?<div className="mt-5 space-y-3">
          {[
            [audit.closes>=30,ru?"≥30 закрытий для первичной статистики":"≥30 closed outcomes for initial stats"],
            [audit.runningDays!==null&&audit.runningDays>=7,ru?"≥7 дней записанных наблюдений":"≥7 days of recorded observations"],
            [audit.observationsGapCount===0&&audit.marks>2,ru?"Нет пробелов в доступном минутном фрагменте":"No gaps in retained minute window"],
            [audit.traceUnlinked===0&&audit.fills>0,ru?"Сделки имеют совпадающее минутное решение":"Fills linked to same-minute decisions"],
            [audit.currentFresh,ru?"Текущее серверное наблюдение свежее":"Recent trusted paper server mark"],
          ].map(([passed,label],i)=><div key={i} className="flex items-start gap-2 text-[11px] leading-5">
            <span className={"mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border text-[10px] "+(passed?"border-[#8abca7] text-[color:var(--paper-positive)]":"border-amber-300/25 text-[color:var(--paper-warning)]")}>{passed?"✓":"–"}</span>
            <span className={passed?"text-[color:var(--paper-positive)]":"text-[color:var(--paper-secondary)]"}>{label}</span></div>)}
        </div>:<p className="mt-5 text-xs text-[color:var(--paper-secondary)]">{ru?"Нет эксперимента":"No experiment yet"}</p>}
        <div className="mt-6 rounded-xl border border-amber-300/15 bg-amber-300/[.045] p-3 text-[11px] leading-5 text-[color:var(--paper-warning)]"><ShieldAlert className="mr-1 inline" size={15}/>{ru?
          "Даже прохождение всех пунктов НЕ подтверждает стратегию. Требуются независимый forward-тест, моделирование исполнения и внешняя проверка.":"Even passing every item does NOT validate a strategy. Independent forward testing, execution realism and external review are still required."}</div>
        <Link to="/forward-paper" className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[#aa9580]/20 px-3 py-2.5 text-[11px] font-bold text-[color:var(--paper-warning)]">{ru?"Открыть Forward Research":"Open Forward Research"}<ArrowRight size={14}/></Link>
      </section>
    </div>
  </section>;
}
