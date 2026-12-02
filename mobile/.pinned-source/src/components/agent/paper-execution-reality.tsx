import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, Gauge, RefreshCcw,
  ShieldAlert, ShieldCheck, Waves,
} from "lucide-react";
import { fetchOrderBook, type OrderBookSnapshot } from "@/data/market/market-intelligence";
import {
  assessPaperExecution, verifiedPaperBook, type PaperExecutionSide,
} from "@/domain/paper-execution-reality";

type SnapshotState={
  symbol:string;
  snapshot:OrderBookSnapshot|null;
  lastChecked:number;
  failed:boolean;
};
const money=(value:number|null,dp=2)=>value===null||!Number.isFinite(value)?"—":
  new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:dp}).format(value);
const fmt=(n:number|null,dp=2)=>n===null||!Number.isFinite(n)?"—":
  new Intl.NumberFormat("en-US",{maximumFractionDigits:dp}).format(n);
const formatTime=(t:number)=>new Date(t).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",second:"2-digit",timeZone:"UTC"})+" UTC";

export function PaperExecutionReality({symbol,ru}:{symbol:string;ru:boolean}) {
  const [side,setSide]=useState<PaperExecutionSide>("BUY");
  const [size,setSize]=useState(1000);
  const [latency,setLatency]=useState(5);
  const [clock,setClock]=useState(()=>Date.now());
  const [reload,setReload]=useState(0);
  const [source,setSource]=useState<SnapshotState>({symbol,snapshot:null,lastChecked:0,failed:false});
  useEffect(()=>{
    let gone=false;
    setSource({symbol,snapshot:null,lastChecked:0,failed:false});
    async function read(){
      if(document.visibilityState!=="visible")return;
      try {
        const book=await fetchOrderBook(symbol);
        if(!gone) setSource({symbol,snapshot:book,lastChecked:Date.now(),failed:false});
      } catch {
        if(!gone)setSource(current=>current.symbol===symbol?
          {...current,failed:true,lastChecked:Date.now()}:
          {symbol,snapshot:null,failed:true,lastChecked:Date.now()});
      }
    }
    void read();
    const timer=window.setInterval(()=>{setClock(Date.now());void read();},20_000);
    const onFocus=()=>{setClock(Date.now());void read();};
    document.addEventListener("visibilitychange",onFocus);
    return ()=>{gone=true;window.clearInterval(timer);document.removeEventListener("visibilitychange",onFocus);};
  },[symbol,reload]);
  const book=useMemo(()=>verifiedPaperBook(
    source.symbol===symbol?source.snapshot:null,symbol,clock
  ),[source,symbol,clock]);
  const assessment=useMemo(()=>book?assessPaperExecution(book,side,size,latency,10):null,
    [book,side,size,latency]);
  const status= !book?"UNVERIFIED": assessment?.quality==="FULL"?"VISIBLE FULL DEPTH":
    assessment?.quality==="PARTIAL"?"PARTIAL DEPTH":"NO VISIBLE DEPTH";
  const colors=assessment?.quality==="FULL"?"text-[color:var(--paper-positive)] border-emerald-300/20 bg-emerald-300/[.06]":
    "text-[color:var(--paper-warning)] border-amber-300/20 bg-amber-300/[.06]";
  const ladder=book ? side==="BUY"?book.asks:book.bids : [];
  const top=ladder.slice(0,9);
  const max=Math.max(...top.map(row=>row.size*row.price),1);
  const desc=side==="BUY"?"ASK / SELL LIQUIDITY":"BID / BUY LIQUIDITY";
  const isReady=!!assessment;
  return <section id="veto-execution-reality" className="overflow-hidden rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)]">
    <header className="relative overflow-hidden border-b border-white/[.075] px-5 py-6 sm:px-7">
      
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.19em] text-[color:var(--paper-secondary)]"><Waves size={16}/>VETO / EXECUTION REALITY / 03</p>
          <h2 className="mt-2 text-[clamp(1.55rem,2.5vw,2.35rem)] font-semibold tracking-[-.05em] text-[color:var(--paper-ink)]">{ru?"Что произойдёт с виртуальным ордером?":"Can the visible market absorb a paper order?"}</h2>
          <p className="mt-2 max-w-3xl text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
            "Считываем настоящий публичный L2-стакан Hyperliquid. Проверяем спред, доступный объём и предполагаемую цену исполнения. Никаких реальных ордеров. Стакан — лишь моментальный снимок.":
            "Read-only public Hyperliquid L2 snapshot. Evaluate visible spread, depth and hypothetical average execution. No real orders. Not an execution guarantee."}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={"inline-flex min-h-10 items-center gap-2 rounded-lg border px-3 text-[10px] font-bold "+colors}>
            <span className={"size-1.5 rounded-full "+(book?"bg-emerald-300":"bg-amber-300")}/>{status}</span>
          <button type="button" onClick={()=>setReload(n=>n+1)} aria-label={ru?"Обновить стакан":"Refresh order book"} className="flex size-10 items-center justify-center rounded-lg border border-white/10 text-[color:var(--paper-secondary)] hover:bg-white/[.06]"><RefreshCcw size={16}/></button>
        </div>
      </div>
    </header>
    <div className="grid min-w-0 gap-0 xl:grid-cols-[minmax(0,1fr)_minmax(310px,.76fr)]">
      <div className="min-w-0 border-b border-white/[.07] p-5 sm:p-7 xl:border-b-0 xl:border-r">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--paper-secondary)]">{ru?"Направление ордера":"Simulated direction"}</p>
            <div className="mt-2 flex gap-2">{(["BUY","SELL"] as const).map(value=><button type="button" key={value} aria-pressed={side===value} onClick={()=>setSide(value)}
              className={"flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-bold transition "+(side===value?
                value==="BUY"?"border-[#80c2a2]/45 bg-[#244538] text-[color:var(--paper-positive)]":"border-[#c99391]/45 bg-[#49343b] text-[color:var(--paper-negative)]":
                "border-white/10 bg-white/[.025] text-[color:var(--paper-secondary)] hover:bg-white/[.06]")}>{value==="BUY"?<ArrowUpRight size={17}/>:<ArrowDownRight size={17}/>} {value}</button>)}</div>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[color:var(--paper-secondary)]">{ru?"Виртуальный объём по средней цене":"Paper notional at midpoint"}</p>
            <div className="mt-2 grid grid-cols-4 gap-1.5">{[100,1000,10000,100000].map(value=><button type="button" aria-pressed={size===value} onClick={()=>setSize(value)} key={value}
              className={"min-h-12 rounded-lg border px-1 font-mono text-xs transition "+(size===value?"border-[var(--paper-accent-border)]/45 bg-[var(--paper-accent-muted)] text-[color:var(--paper-ink)]":"border-white/10 bg-white/[.025] text-[color:var(--paper-secondary)] hover:bg-white/[.06]")}>{value>=1000?"$"+(value/1000)+"k":"$100"}</button>)}</div>
          </div>
        </div>
        <div className="mt-6 rounded-2xl border border-white/[.065] bg-[var(--paper-inset)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-[10px] font-semibold tracking-[.15em] text-[color:var(--paper-secondary)]">{ru?"СТАКАН В МОМЕНТЕ":"OBSERVED ORDER BOOK"}</p>
              <h3 className="mt-2 font-mono text-2xl font-semibold text-[color:var(--paper-ink)]">{symbol}<span className="text-sm text-[color:var(--paper-secondary)]"> / USD</span></h3></div>
            <div className="text-right"><p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Источник":"Source"} · HYPERLIQUID L2</p><p className="mt-1 font-mono text-xs text-[color:var(--paper-secondary)]">{book?formatTime(book.observedAt):"—"}</p></div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#81c2a2]/15 bg-[#81c2a2]/[.045] p-3"><p className="text-[10px] text-[color:var(--paper-positive)]">BEST BID</p><b className="mt-1 block font-mono text-lg text-[color:var(--paper-positive)]">{book?fmt(book.bid):"—"}</b></div>
            <div className="rounded-xl border border-[#daaaa3]/15 bg-[#daaaa3]/[.045] p-3"><p className="text-[10px] text-[color:var(--paper-warning)]">BEST ASK</p><b className="mt-1 block font-mono text-lg text-[color:var(--paper-negative)]">{book?fmt(book.ask):"—"}</b></div>
          </div>
          {book?<div className="mt-5">
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[.12em] text-[color:var(--paper-secondary)]"><span>{desc}</span><span>{ru?"Объём USD":"Visible USD"}</span></div>
            <div className="mt-2 space-y-1.5">{top.map(level=><div key={level.price} className="relative isolate flex min-h-9 items-center justify-between overflow-hidden rounded-md bg-white/[.025] px-3 font-mono text-[11px]">
              <div className={"absolute inset-y-0 left-0 -z-10 "+(side==="BUY"?"bg-[#df8c87]/[.13]":"bg-[#78c09e]/[.14]")} style={{width:Math.max(2,level.price*level.size/max*100)+"%"}}/>
              <span className={side==="BUY"?"text-[color:var(--paper-negative)]":"text-[color:var(--paper-positive)]"}>{fmt(level.price)}</span><span className="text-[color:var(--paper-secondary)]">{money(level.price*level.size,0)}</span>
            </div>)}</div>
            <p className="mt-3 text-[10px] text-[color:var(--paper-secondary)]">{ru?"Показаны первые 9 уровней; расчёт использует все доступные уровни снимка.":"First nine levels shown; assessment sweeps all provided levels."}</p>
          </div>:<div className="mt-5 flex min-h-36 flex-col items-center justify-center gap-2 rounded-xl border border-white/[.07] p-4 text-center text-xs text-[color:var(--paper-secondary)]">
            <ShieldAlert size={25} className="text-[color:var(--paper-warning)]"/>{source.failed?(ru?"Стакан недоступен или истёк срок его актуальности.":"Order book unavailable or stale."):
              ru?"Загружаем подтверждённые биржевые уровни…":"Waiting for verified exchange depth…"}
            <p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Без подстановки искусственной ликвидности.":"No synthetic liquidity or simulated source prices."}</p>
          </div>}
        </div>
      </div>
      <div className="min-w-0 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="flex items-center gap-2 text-sm font-semibold text-[color:var(--paper-ink)]"><Gauge size={17} className="text-[color:var(--paper-secondary)]"/>{ru?"Исполнение — модель":"Hypothetical execution"}</h3><span className="rounded-md border border-white/10 bg-white/[.04] px-2 py-1 text-[10px] font-semibold text-[color:var(--paper-secondary)]">L2 SWEEP / READ ONLY</span></div>
        <div className="mt-6 grid grid-cols-2 gap-3">
          {([
            [ru?"Спред":"Spread",assessment?fmt(assessment.spreadBps,2)+" bps":"—"],
            [ru?"Видимый объём исполнен":"Visible fill",assessment?fmt(assessment.completionPct,1)+"%":"—"],
            ["VWAP",assessment?money(assessment.estimatedVwap,4):"—"],
            [ru?"Ухудшение к mid":"Adverse impact",assessment?.impactBps!==null&&assessment?fmt(assessment.impactBps,2)+" bps":"—"],
          ] as const).map(([label,value])=><div key={label} className="rounded-xl border border-white/[.075] bg-[var(--paper-inset)] p-3"><p className="text-[10px] text-[color:var(--paper-secondary)]">{label}</p><p className="mt-2 break-words font-mono text-lg font-semibold text-[color:var(--paper-secondary)]">{value}</p></div>)}
        </div>
        <div className="mt-6"><div className="flex items-center justify-between gap-3 text-[11px]"><span className="text-[color:var(--paper-secondary)]">{ru?"Дополнительная задержка / ухудшение":"Additional adverse latency scenario"}</span><b className="font-mono text-[color:var(--paper-secondary)]">{latency} bps</b></div>
          <div className="mt-3 grid grid-cols-4 gap-2">{[0,5,15,30].map(value=><button key={value} type="button" aria-pressed={latency===value} onClick={()=>setLatency(value)}
            className={"min-h-10 rounded-lg border font-mono text-xs "+(latency===value?"border-[#b8ad9e]/45 bg-[var(--paper-raised)] text-[color:var(--paper-ink)]":"border-white/10 text-[color:var(--paper-secondary)] hover:bg-white/[.05]")}>{value}</button>)}</div>
        </div>
        <div className="mt-6 space-y-3 rounded-xl border border-white/[.07] bg-black/20 p-4 text-xs">
          <div className="flex items-center justify-between gap-2 text-[color:var(--paper-secondary)]"><span>{ru?"Оценка комиссии (10 bps)":"Modeled fee (10 bps)"}</span><b className="font-mono text-[color:var(--paper-ink)]">{isReady?money(assessment.estimatedFeeUsd):"—"}</b></div>
          <div className="flex items-center justify-between gap-2 text-[color:var(--paper-secondary)]"><span>{ru?"Ухудшение + комиссия":"Price impact + fee"}</span><b className="font-mono text-[color:var(--paper-warning)]">{isReady?money(assessment.adverseCostUsd):"—"}</b></div>
          <div className="flex items-center justify-between gap-2 text-[color:var(--paper-secondary)]"><span>{ru?"Не заполнено, монет":"Unfilled coin quantity"}</span><b className="font-mono text-[color:var(--paper-ink)]">{isReady?fmt(assessment.remainderQty,7):"—"}</b></div>
          <div className="h-px bg-white/[.08]"/>
          <div className="flex items-center justify-between gap-2"><span className="text-[color:var(--paper-secondary)]">{ru?"Модельный денежный поток":"Modeled cash flow"}</span><b className="font-mono text-lg text-[color:var(--paper-ink)]">{isReady?money(assessment.modeledNetCashUsd):"—"}</b></div>
          <p className="text-[10px] leading-5 text-[color:var(--paper-secondary)]">{side==="BUY"?(ru?"Расход при виртуальной покупке":"Hypothetical buy cost"):(ru?"Поступление от виртуальной продажи":"Hypothetical sell proceeds")}</p>
        </div>
        <div className={"mt-5 flex items-start gap-2 rounded-xl border p-4 text-xs leading-6 "+(assessment?.quality==="FULL"?"border-emerald-400/15 bg-emerald-400/[.04] text-[color:var(--paper-positive)]":"border-amber-300/15 bg-amber-300/[.045] text-[color:var(--paper-warning)]")}>
          {assessment?.quality==="FULL"?<ShieldCheck size={17} className="mt-1 shrink-0"/>:<ShieldAlert size={17} className="mt-1 shrink-0"/>}
          <p>{assessment?.quality==="FULL"?(ru?
            "В текущем снимке достаточно видимого объёма. Это НЕ означает гарантированного исполнения: реальный стакан меняется, очередь и задержка не известны.":
            "Visible depth covers the hypothetical size. Not an execution guarantee: the real book changes and queue position is unknown."):
            assessment?.quality==="PARTIAL"?(ru?
              "В доступном публичном стакане недостаточно объёма. Модель допускает только частичное заполнение — оставшаяся часть не исполняется.":
              "Insufficient public depth for a complete fill. Remainder is unfilled, not assigned an invented price."):
              ru?"Подтверждённого снимка недостаточно для оценки исполнения.":"No verified current order book to price the hypothetical order."}</p>
        </div>
        <p className="mt-4 flex items-start gap-2 text-[10px] leading-5 text-[color:var(--paper-secondary)]"><Activity size={14} className="mt-0.5 shrink-0"/>{ru?
          "Результат относится только к текущему снимку L2, не пересчитывает прошлый P&L, не меняет стратегию и не запускает реальную торговлю. Нужны будущие исследования исполнения и funding.":
          "Current L2 snapshot only. Does not alter prior P&L, future decisions, exchange orders, or model funding and queue priority."}</p>
      </div>
    </div>
  </section>;
}
