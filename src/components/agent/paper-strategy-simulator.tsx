import {useMemo,useState} from "react";
import {ArrowUpRight,BrainCircuit,Check,SlidersHorizontal,ShieldAlert,TestTubeDiagonal} from "lucide-react";
import type {Candle} from "@/data/market/market-intelligence";
import type {ReplayTrade} from "@/domain/paper-trade-replay";
import {
 PAPER_SIM_PRESETS,simulatePaperAlternative,recordedPaperOutcome,
 observedCounterfactualDelta,type PaperSimulationParameters,type PaperSimResult,
} from "@/domain/paper-strategy-simulator";

const money=(n:number|null)=>n===null||!Number.isFinite(n)?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const stat=(label:string,value:string,sub:string)=><div className="min-w-0 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3.5">
 <p className="text-[10px] leading-5 text-[color:var(--paper-secondary)]">{label}</p>
 <p className="mt-1.5 break-words font-mono text-lg font-semibold text-[color:var(--paper-ink)]">{value}</p>
 <p className="mt-1 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{sub}</p>
</div>;
const explanation=(result:PaperSimResult,ru:boolean)=>{
 switch(result.reason){
 case "WAITING_FOR_ENTRY":return ru?"Точка входа пока не достигнута. Будущие свечи скрыты.":"Entry has not been revealed; future candles stay hidden.";
 case "ENTRY_BAR_UNAVAILABLE":return ru?"Историческая свеча с моментом входа отсутствует; расчёт запрещён.":"Entry-time venue candle is missing; no alternative outcome calculated.";
 case "SOURCE_GAP":return ru?"В исторических свечах есть разрыв. Мы не можем утверждать, что STOP или TP не сработал в пропущенный период.":"History has a gap; a stop or target could have triggered in missing bars. No result claimed.";
 case "NO_POST_ENTRY_BARS":return ru?"Ждём следующую полностью завершённую свечу после входа.":"Waiting for the first fully completed candle AFTER the recorded entry bar.";
 case "OBSERVING":return ru?"Уровни пока не достигнуты, горизонт удержания ещё не закончился.":"Neither threshold nor selected time horizon has been reached yet.";
 case "STOP":return ru?"Модельное закрытие по STOP; при гэпе берём худшую цену открытия.":"Counterfactual STOP; adverse gap uses the worse opening price.";
 case "TAKE_PROFIT":return ru?"Модельный выход на TP; выгодный гэп не увеличивает цену исполнения.":"Counterfactual TP; favorable opening gaps do not improve assumed execution.";
 case "TIME_LIMIT":return ru?"Модельный выход по последней завершённой свече выбранного горизонта.":"Counterfactual time-limit exit at the completed candle close.";
 }
};
export function PaperStrategySimulator({trade,bars,frame,span,cursor,ru}:{
 trade:ReplayTrade;bars:Candle[];frame:number;span:number;cursor:number;ru:boolean;
}){
 const [controls,setControls]=useState<PaperSimulationParameters>({stopPct:.75,targetPct:1.25,maxBars:16});
 const [preset,setPreset]=useState<string>("BASELINE");
 // A model may use only bars revealed by the same Trade Replay cursor.
 const observed=useMemo(()=>bars.slice(0,Math.max(0,Math.min(frame,bars.length))),[bars,frame]);
 const result=useMemo(()=>simulatePaperAlternative(trade,observed,controls,span),[trade,observed,controls,span]);
 const recorded=recordedPaperOutcome(trade,cursor);
 const delta=observedCounterfactualDelta(recorded,result);
 const canCompare=recorded!==null&&result?.status==="EXITED";
 const update=(key:keyof PaperSimulationParameters,value:number)=>{
   setControls(old=>({...old,[key]:value}));
   setPreset("CUSTOM");
 };
 const cardTone=(val:number|null)=>val===null?"text-[color:var(--paper-ink)]":
   val>=0?"text-[color:var(--paper-positive)]":"text-[color:var(--paper-negative)]";
 return <section aria-label={ru?"Симулятор альтернативной стратегии":"Counterfactual Strategy Simulator"}
   className="overflow-hidden rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)]">
   <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--paper-border)] p-4 sm:p-5">
     <div>
       <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.15em] text-[color:var(--paper-secondary)]">
         <TestTubeDiagonal size={16} className="text-[color:var(--paper-brand)]"/>VETO / STRATEGY SIMULATOR
       </p>
       <h4 className="mt-2 text-xl font-semibold tracking-tight text-[color:var(--paper-ink)]">
         {ru?"Что было бы при других STOP / TP?":"What if the risk rules were different?"}
       </h4>
       <p className="mt-2 max-w-3xl text-[11px] leading-6 text-[color:var(--paper-secondary)]">
         {ru?"Сохраняем фактический виртуальный BUY, его количество и комиссию. Изменяем только модельный выход на уже раскрытых реальных свечах. Никакого изменения работающего агента.":
           "Keep the recorded paper entry, quantity and fee. Test alternate EXIT rules on revealed venue candles only. This does not change the running agent."}
       </p>
     </div>
     <span className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 py-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">OFFLINE WHAT-IF · NO ORDERS</span>
   </div>
   <div className="p-4 sm:p-5">
     <div className="flex flex-wrap items-center gap-2">
       <span className="mr-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[color:var(--paper-secondary)]"><SlidersHorizontal size={14}/>{ru?"Сценарии":"Scenarios"}</span>
       {PAPER_SIM_PRESETS.map(p=><button type="button" key={p.id} aria-pressed={preset===p.id}
         onClick={()=>{setPreset(p.id);setControls({stopPct:p.stopPct,targetPct:p.targetPct,maxBars:p.maxBars});}}
         className={"min-h-10 rounded-xl border px-3 text-xs font-semibold transition-colors "+
           (preset===p.id?"border-[var(--paper-accent-border)] bg-[var(--paper-accent-muted)] text-[color:var(--paper-ink)]":"border-[var(--paper-border)] text-[color:var(--paper-secondary)] hover:bg-[var(--paper-inset)]")}>
         {preset===p.id&&<Check size={12} className="mr-1 inline"/>}{p.name}
       </button>)}
     </div>
     <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
       {([
         ["stopPct",ru?"STOP (%)":"STOP (%)",.25,3,.05],
         ["targetPct",ru?"TP (%)":"TP (%)",.25,10,.05],
         ["maxBars",ru?"Макс. свечей":"Max bars",1,24,1],
       ] as const).map(([key,label,min,max,step])=>
         <label key={key} className="min-w-0 text-[10px] font-semibold text-[color:var(--paper-secondary)]">
           {label}
           <input type="number" inputMode="decimal" min={min} max={max} step={step}
             value={controls[key]} onChange={e=>update(key,Number(e.target.value))}
             className="mt-2 h-11 w-full min-w-0 rounded-lg border border-[var(--paper-border)] bg-[var(--paper-inset)] px-2.5 font-mono text-base text-[color:var(--paper-ink)] focus:border-[var(--paper-brand)] focus:outline-none"/>
         </label>)}
     </div>
     {!result?<p role="status" className="mt-4 rounded-xl border border-[var(--paper-border)] p-4 text-xs text-[color:var(--paper-warning)]">{ru?
       "STOP 0,25–3%, TP 0,25–10%, удержание 1–24 завершённые свечи. Исправь параметры.":
       "Use STOP 0.25–3%, TP 0.25–10%, and 1–24 completed candles."}</p>:
       <>
         <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3">
           <span className="inline-flex items-center gap-2 text-xs font-semibold text-[color:var(--paper-ink)]">
             {result.status==="EXITED"?<ArrowUpRight size={17} className="text-[color:var(--paper-brand)]"/>:
               result.status==="INCOMPLETE"?<ShieldAlert size={17} className="text-[color:var(--paper-warning)]"/>:
               <BrainCircuit size={17} className="text-[color:var(--paper-secondary)]"/>}
             {result.status} / {result.reason.replaceAll("_"," ")}
           </span>
           <span className="font-mono text-[10px] text-[color:var(--paper-secondary)]">{result.barsObserved} / {controls.maxBars} {ru?"свечей":"bars"}</span>
         </div>
         <p className="mt-2 text-[11px] leading-6 text-[color:var(--paper-secondary)]">{explanation(result,ru)}</p>
         {result.ambiguityStopFirst&&<div role="status" className="mt-2 rounded-xl border border-amber-500/20 bg-amber-500/[.04] p-3 text-[11px] text-[color:var(--paper-warning)]">
           {ru?"В одной свече задеты и STOP, и TP. Порядок внутри OHLC неизвестен, поэтому для расчёта консервативно выбран STOP.":
             "The same candle touched STOP and TP. Intrabar ordering is unknown; STOP was selected conservatively."}
         </div>}
         <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
           {stat(ru?"Сохранённый виртуальный вход":"Recorded paper entry",money(result.entryPrice),ru?"Без пересчёта исходного BUY":"Original modeled BUY")}
           {stat("MODEL STOP",money(result.stopLevel),"-"+controls.stopPct+"% / "+(ru?"от входа":"from entry"))}
           {stat("MODEL TAKE PROFIT",money(result.targetLevel),"+"+controls.targetPct+"% / "+(ru?"от входа":"from entry"))}
           {stat(ru?"Модельное закрытие":"Alternative exit",money(result.simulatedExitPrice),result.simulatedExitAt===null?"NOT OBSERVED":new Date(result.simulatedExitAt).toISOString().slice(0,16)+"Z")}
         </div>
         <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
           <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
             <p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Записанная прибыль / убыток":"Recorded paper CLOSE P&L"}</p>
             <p className={"mt-2 font-mono text-2xl font-semibold "+cardTone(recorded)}>{money(recorded)}</p>
             <p className="mt-2 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{recorded===null?"LOCKED UNTIL RECORDED CLOSE":"SERVER LEDGER / MODELED"}</p>
           </div>
           <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
             <p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Альтернативный результат":"Alternative modeled net P&L"}</p>
             <p className={"mt-2 font-mono text-2xl font-semibold "+cardTone(result.modeledNetPnlUsd)}>{money(result.modeledNetPnlUsd)}</p>
             <p className="mt-2 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{result.status==="EXITED"?"COSTED / HYPOTHETICAL":"NO VERIFIED MODEL EXIT"}</p>
           </div>
           <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
             <p className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"Разница к записанному":"What-if minus recorded"}</p>
             <p className={"mt-2 font-mono text-2xl font-semibold "+cardTone(delta)}>{money(delta)}</p>
             <p className="mt-2 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{canCompare?"EX-POST SCENARIO / NOT ALPHA":"INSUFFICIENT OBSERVED OUTCOMES"}</p>
           </div>
         </div>
         <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--paper-border)] px-4 py-3 font-mono text-[11px] text-[color:var(--paper-secondary)]">
           <span>{ru?"Объём сохранённого BUY":"Original BUY quantity"}: {result.quantity.toLocaleString("en-US",{maximumFractionDigits:8})}</span>
           <span>{ru?"Начальная комиссия":"Recorded entry fee"}: {money(result.entryFeeUsd)}</span>
           <span>{ru?"Модельная комиссия выхода":"Modeled exit fee"}: {money(result.modeledExitFeeUsd)}</span>
         </div>
       </>}
     <p className="mt-4 text-[10px] leading-6 text-[color:var(--paper-secondary)]">
       {ru?"ИССЛЕДОВАТЕЛЬСКОЕ ОГРАНИЧЕНИЕ: это послесобытийный контрфакт, а не проверка стратегии на независимой выборке. После BUY полностью пропускаем свечу входа — её внутрисвечной порядок неизвестен. При обоих касаниях в одной свече выбираем STOP, при отрицательном гэпе учитываем цену открытия. Модельный выход включает 5 bps проскальзывания и 10 bps комиссии; funding, очередь ордеров и исторический стакан не восстановлены. Результат не обещает реальной исполнимости.":
         "RESEARCH LIMITATION: this is hindsight what-if, not out-of-sample strategy validation. The entry candle is skipped (unknown intrabar order); simultaneous STOP/TP prioritizes STOP and adverse gaps use the worse open. Alternative exit includes modeled 5bps slippage and 10bps fee; historical order book, funding, queue and real fill availability remain unverified."}
     </p>
   </div>
 </section>;
}
