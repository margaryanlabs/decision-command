import { Activity, ArrowDownRight, ArrowUpRight, Crosshair, ShieldAlert, ShieldCheck } from "lucide-react";
import {
  paperPositionLevels, type PaperPositionView,
} from "@/domain/paper-position-view";

const money=(n:number|null,precision=2)=>n===null||!Number.isFinite(n)?"—":
  new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:precision}).format(n);
const amount=(n:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:8}).format(n);
const tone=(n:number|null)=>n===null?"text-[color:var(--paper-ink)]":n>0?"text-[color:var(--paper-positive)]":n<0?"text-[color:var(--paper-negative)]":"text-[color:var(--paper-ink)]";

export function PaperPositionDesk({position,ru,symbol,engineStatus}:{
  position:PaperPositionView|null;ru:boolean;symbol:string;engineStatus:string|null;
}) {
  const levels=position?paperPositionLevels(position):[];
  const markerPct=position?.markedPrice!==null&&position&&position.quoteFresh
    ? Math.max(0,Math.min(100,(position.markedPrice!-Math.min(position.stopTrigger,position.targetTrigger))/
        Math.abs(position.targetTrigger-position.stopTrigger)*100)) : null;
  return <section className="min-w-0 overflow-hidden rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)]">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.075] px-5 py-4 sm:px-6">
      <div>
        <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.17em] text-[color:var(--paper-secondary)]">
          <Crosshair size={16} className="text-[#ff553d]"/>VETO / POSITION DESK
        </p>
        <h3 className="mt-1 text-lg font-semibold tracking-tight text-[color:var(--paper-ink)]">
          {ru?"Виртуальная позиция и уровни выхода":"Open paper position and exit thresholds"}
        </h3>
      </div>
      <span className={"rounded-full border px-3 py-2 font-mono text-[10px] font-bold "+
        (position?"border-emerald-400/20 bg-emerald-400/[.05] text-[color:var(--paper-positive)]":"border-white/10 bg-white/[.025] text-[color:var(--paper-secondary)]")}>
        {position?"PAPER "+position.positionSide+" / "+position.status:engineStatus===null?"NO SERVER RUN":"NO OPEN POSITION"}
      </span>
    </div>
    {!position?<div className="flex min-h-24 flex-wrap items-center gap-3 px-5 py-5 text-[12px] leading-6 text-[color:var(--paper-secondary)] sm:px-6">
      <Activity size={20} className="shrink-0 text-[color:var(--paper-secondary)]"/>
      <div>{ru?"На выбранном серверном эксперименте нет открытой виртуальной позиции. Линии ENTRY / STOP / TP не рисуются без подтверждённого остатка и стоимости входа.":
        "No open position in the selected server experiment. ENTRY / STOP / TP lines require a recorded quantity and cost basis."}</div>
    </div>:
    <div className="p-4 sm:p-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-3.5">
          <p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Средняя модельная цена входа":"Recorded average basis"}</p>
          <b className="mt-2 block font-mono text-lg text-[color:var(--paper-ink)]">{money(position.entryPrice,4)}</b>
          <p className="mt-1 font-mono text-[10px] text-[color:var(--paper-secondary)]">{amount(position.quantity)} {symbol}</p>
        </div>
        <div className="rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-3.5">
          <p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Текущая серверная оценка":"Recent server mark"}</p>
          <b className="mt-2 block font-mono text-lg text-[color:var(--paper-ink)]">{money(position.markedPrice,4)}</b>
          <p className="mt-1 font-mono text-[10px] text-[color:var(--paper-secondary)]">
            {position.quoteFresh?"SERVER MARK / RECENT":"MARK STALE / NO P&L"}
          </p>
        </div>
        <div className="rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-3.5">
          <p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Нереализованный P&L (до выхода)":"Unrealized P&L before close"}</p>
          <b className={"mt-2 block font-mono text-lg "+tone(position.grossUnrealizedUsd)}>
            {position.grossUnrealizedUsd!==null&&position.grossUnrealizedUsd>0?"+":""}{money(position.grossUnrealizedUsd)}
          </b>
          <p className="mt-1 font-mono text-[10px] text-[color:var(--paper-secondary)]">
            {position.grossUnrealizedPct===null?"—":(position.grossUnrealizedPct>0?"+":"")+position.grossUnrealizedPct.toFixed(2)+"%"} / BEFORE EXIT FEE
          </p>
        </div>
        <div className="rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-3.5">
          <p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Совокупный виртуальный P&L":"Total paper account P&L"}</p>
          <b className={"mt-2 block font-mono text-lg "+tone(position.totalPnlUsd)}>
            {position.totalPnlUsd!==null&&position.totalPnlUsd>0?"+":""}{money(position.totalPnlUsd)}
          </b>
          <p className="mt-1 font-mono text-[10px] text-[color:var(--paper-secondary)]">
            {ru?"От начального виртуального счёта":"Since account creation"}
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,.65fr)]">
        <div className="rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-4">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[color:var(--paper-ink)]">{ru?"Уровни выхода серверной модели":"Server model exit thresholds"}</p>
            <span className="text-[10px] text-[color:var(--paper-secondary)]">{position.customizedLevels?"CUSTOM SERVER MODEL / NO ORDER":"SERVER DEFAULT / NOT ORDERS"}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {levels.map(level=><div key={level.name} className="min-w-0">
              <div className={"flex items-center gap-1 text-[10px] font-bold tracking-wider "+
                (level.tone==="risk"?"text-[color:var(--paper-negative)]":level.tone==="reward"?"text-[color:var(--paper-positive)]":"text-[color:var(--paper-secondary)]")}>
                {level.tone==="risk"?<ArrowDownRight size={13}/>:level.tone==="reward"?<ArrowUpRight size={13}/>:<Crosshair size={13}/>}
                {level.name==="TARGET"?"TAKE PROFIT":level.name==="STOP"?"STOP LOSS":"ENTRY"}
              </div>
              <b className="mt-2 block break-words font-mono text-[clamp(.8rem,1.5vw,1.12rem)] text-[color:var(--paper-ink)]">{money(level.price,4)}</b>
              <p className="mt-1 text-[10px] text-[color:var(--paper-secondary)]">{level.name==="STOP"?(position.positionSide==="SHORT"?"+":"−")+position.stopPct.toFixed(2)+"%":level.name==="TARGET"?(position.positionSide==="SHORT"?"−":"+")+position.targetPct.toFixed(2)+"%":ru?"Цена базы":"Basis price"}</p>
            </div>)}
          </div>
          {markerPct!==null?<div className="mt-5" aria-label={ru?"Текущая цена между порогами модели":"Current mark between model triggers"}>
            <div className="relative h-1.5 w-full rounded-full bg-[#292929]">
              <div className="absolute inset-y-0 left-0 w-1/2 rounded-l-full bg-rose-400/[.3]" aria-hidden="true"/>
              <div className="absolute inset-y-0 right-0 w-1/2 rounded-r-full bg-emerald-400/[.3]" aria-hidden="true"/>
              <div className="absolute -top-1.5 h-[18px] w-[3px] rounded-sm bg-white shadow-[0_0_0_2px_#181818]" style={{left:"calc("+markerPct+"% - 1.5px)"}}/>
            </div>
            <p className="mt-2 text-[10px] text-[color:var(--paper-secondary)]">{ru?"Маркер — последняя свежая серверная котировка, не исполнение":"Marker = latest recent server price, not a fill"}</p>
          </div>:<p className="mt-5 text-[10px] text-[color:var(--paper-secondary)]">{ru?"Без свежей серверной котировки прогресс не показывается.":"Progress hidden without a recent server mark."}</p>}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[color:var(--paper-secondary)]">
            <span>{ru?"Модельный риск до STOP":"Gross to STOP"} <b className="font-mono text-[color:var(--paper-negative)]">{money(position.grossStopRiskUsd)}</b></span>
            <span>{ru?"Модельный потенциал до TP":"Gross to TP"} <b className="font-mono text-[color:var(--paper-positive)]">{money(position.grossTargetUpsideUsd)}</b></span>
          </div>
        </div>
        <div className="flex flex-col justify-between rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-4">
          <div>
            <p className="text-[10px] uppercase tracking-widest text-[color:var(--paper-secondary)]">GROSS REWARD / RISK</p>
            <b className="mt-2 block font-mono text-[clamp(1.5rem,2.5vw,2.25rem)] font-semibold text-[color:var(--paper-ink)]">
              {position.rewardToRisk.toFixed(2)} <span className="text-base text-[color:var(--paper-secondary)]">: 1</span>
            </b>
            <p className="mt-1 text-[11px] text-[color:var(--paper-secondary)]">{ru?"Только расчёт по порогам цены, не прогноз выигрыша.":"Price-trigger geometry only, not predicted returns."}</p>
          </div>
          <p className="mt-4 flex items-start gap-2 text-[10px] leading-5 text-[color:var(--paper-secondary)]">
            {position.quoteFresh?<ShieldCheck size={16} className="mt-0.5 shrink-0 text-[color:var(--paper-positive)]"/>:
              <ShieldAlert size={16} className="mt-0.5 shrink-0 text-[color:var(--paper-warning)]"/>}
            {ru?"Уровни — условия серверного алгоритма, не размещённые на бирже стоп-ордера. Выход, комиссии и ликвидность моделируются отдельно.":
              "These lines are server-model triggers, NOT resting exchange stop orders. Exit fees and liquidity are modeled separately."}
          </p>
        </div>
      </div>
    </div>}
  </section>;
}
