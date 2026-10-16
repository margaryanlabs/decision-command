import {useMemo,useState} from "react";
import {Calculator,RotateCcw,Save,ShieldAlert} from "lucide-react";
import {planPaperEntry} from "@/domain/paper-risk-planner";
import type {PaperPositionView} from "@/domain/paper-position-view";
const usd=(n:number|null)=>n===null||!Number.isFinite(n)?"—":new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
export function PaperAdvancedControls({position,runStatus,ru,stopPct,targetPct,onStopPct,onTargetPct,onSave,onReset,busy,accountDefault}:{
 position:PaperPositionView|null;runStatus:string|null;ru:boolean;stopPct:number;targetPct:number;
 onStopPct:(v:number)=>void;onTargetPct:(v:number)=>void;onSave:()=>void;onReset:()=>void;busy:boolean;accountDefault:number;
}){
 const [account,setAccount]=useState(String(accountDefault));
 const [quote,setQuote]=useState("");
 const [budget,setBudget]=useState(1);
 const [scenarioStop,setScenarioStop]=useState(.75);
 const [scenarioTarget,setScenarioTarget]=useState(1.25);
 const accountUsd=Number(account),price=Number(quote);
 const hasPrice=quote.trim().length>0&&Number.isFinite(price)&&price>0;
 const plan=useMemo(()=>hasPrice?planPaperEntry(accountUsd,price,budget,scenarioStop,scenarioTarget):null,
   [accountUsd,price,budget,scenarioStop,scenarioTarget,hasPrice]);
 const within=stopPct>=.25&&stopPct<=3&&targetPct>=.25&&targetPct<=10;
 const canCommit=Boolean(position?.quoteFresh&&runStatus==="RUNNING"&&within&&!busy);
 return <section id="paper-advanced-controls" className="rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)]">
 <header className="border-b border-white/[.075] p-5 sm:p-6">
   <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#b9b9b9]">VETO / ADVANCED POSITION MANAGEMENT</p>
   <h3 className="mt-2 text-xl font-semibold text-white">{ru?"Управление виртуальным риском":"Virtual position risk control"}</h3>
   <p className="mt-2 text-xs leading-6 text-[#aaa]">{ru?"Черновик STOP/TP и независимый расчёт размера следующей сделки. Только виртуальные ордера.":"Editable simulated exit thresholds and a separate risk-first entry calculator. No live orders."}</p>
 </header>
 <div className="grid xl:grid-cols-2">
   <div className="border-b border-white/[.07] p-5 sm:p-6 xl:border-b-0 xl:border-r">
     <div className="flex flex-wrap items-center justify-between gap-2">
       <b className="text-sm text-white">{ru?"Пороговые уровни сервера":"Server paper exit triggers"}</b>
       <span className="font-mono text-[10px] text-[#aaa]">{position?.customizedLevels?"CUSTOM / SAVED":"MODEL DEFAULTS"}</span>
     </div>
     {!position?<p className="mt-5 rounded-xl border border-white/10 p-4 text-xs leading-6 text-[#aaa]">{ru?"Нет открытой серверной позиции. Используй независимый калькулятор справа.":"An open server position is required to save virtual exits. Use the planner instead."}</p>:
     <>
       <p className="mt-3 text-xs leading-6 text-[#aaa]">{ru?"Двигай линии на графике либо меняй проценты. Нажми «Сохранить», иначе агент продолжит использовать прежние уровни.":"Drag the chart levels or edit percentages. The agent keeps its previous levels until Save."}</p>
       <div className="mt-4 grid grid-cols-2 gap-3">
         {([["STOP",stopPct,onStopPct,.25,3],["TP",targetPct,onTargetPct,.25,10]] as const).map(([title,v,onChange,min,max])=>
         <label key={title} className="text-xs text-[#b6b6b6]">{title} (%)
           <input type="number" inputMode="decimal" min={min} max={max} step=".05" value={Number(v.toFixed(4))}
           onChange={e=>onChange(Number(e.target.value))}
           className="mt-2 h-11 w-full rounded-xl border border-white/15 bg-[var(--paper-inset)] px-3 font-mono text-base text-white outline-none focus:border-[#ff553d]"/>
         </label>)}
       </div>
       <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-4">
         <div><p className="text-[10px] text-[#aaa]">DRAFT STOP</p><b className="mt-1 block font-mono text-base text-rose-300">{within?usd(position.entryPrice*(position.positionSide==="SHORT"?1+stopPct/100:1-stopPct/100)):"—"}</b></div>
         <div><p className="text-[10px] text-[#aaa]">DRAFT TP</p><b className="mt-1 block font-mono text-base text-emerald-300">{within?usd(position.entryPrice*(position.positionSide==="SHORT"?1-targetPct/100:1+targetPct/100)):"—"}</b></div>
       </div>
       <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
         <button type="button" disabled={!canCommit} onClick={onSave} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#ff553d] px-3 text-xs font-bold text-white hover:bg-[#eb4934] disabled:opacity-40"><Save size={15}/>{ru?"Сохранить на сервере":"Save to server"}</button>
         <button type="button" disabled={!canCommit||!position.customizedLevels} onClick={onReset} className="flex min-h-12 items-center gap-2 rounded-xl border border-white/15 px-3 text-xs font-semibold text-white disabled:opacity-40"><RotateCcw size={15}/>{ru?"Сброс":"Reset"}</button>
       </div>
       <p className="mt-3 flex gap-2 text-[10px] leading-5 text-[#aaa]"><ShieldAlert size={15} className="mt-0.5 shrink-0 text-amber-200"/>{ru?"LONG: STOP ниже, TP выше входа. SHORT: STOP выше, TP ниже входа. Только RUNNING и свежая серверная котировка.":"LONG: stop below / target above entry. SHORT: stop above / target below. Requires RUNNING and a fresh server mark."}</p>
     </>}
   </div>
   <div className="p-5 sm:p-6">
     <h4 className="flex items-center gap-2 text-sm font-bold text-white"><Calculator size={17} className="text-[#ff553d]"/>{ru?"Планировщик входа":"Risk-first entry simulator"}</h4>
     <p className="mt-3 text-xs leading-6 text-[#aaa]">{ru?"Цена вводится вручную — это не свежая котировка. Калькулятор не открывает сделки.":"Enter your own price. Not a verified live quote and never an executable order."}</p>
     <div className="mt-4 grid grid-cols-2 gap-3">
       <label className="text-xs text-[#aaa]">{ru?"Капитал ($)":"Equity ($)"}
         <input type="number" inputMode="decimal" min="100" value={account} onChange={e=>setAccount(e.target.value)} className="mt-2 h-11 w-full rounded-xl border border-white/15 bg-[var(--paper-inset)] px-3 font-mono text-base text-white"/>
       </label>
       <label className="text-xs text-[#aaa]">{ru?"Цена входа ($)":"Input price ($)"}
         <input type="number" inputMode="decimal" min=".0001" placeholder={ru?"Цена":"Price"} value={quote} onChange={e=>setQuote(e.target.value)} className="mt-2 h-11 w-full rounded-xl border border-white/15 bg-[var(--paper-inset)] px-3 font-mono text-base text-white"/>
       </label>
     </div>
     <div className="mt-3 grid grid-cols-2 gap-3">
       {([["Scenario STOP (%)",scenarioStop,setScenarioStop,.25,3],["Scenario TP (%)",scenarioTarget,setScenarioTarget,.25,10]] as const).map(([title,v,onChange,min,max])=>
         <label key={title} className="text-xs text-[#aaa]">{title}
           <input type="number" inputMode="decimal" step=".05" min={min} max={max} value={v}
             onChange={e=>onChange(Number(e.target.value))}
             className="mt-2 h-11 w-full rounded-xl border border-white/15 bg-[var(--paper-inset)] px-3 font-mono text-base text-white"/>
         </label>)}
     </div>
     <div className="mt-4 flex items-center justify-between text-xs text-[#aaa]"><span>{ru?"Бюджет риска":"Risk budget"}</span><b className="font-mono text-white">{budget}%</b></div>
     <div className="mt-2 grid grid-cols-4 gap-2">{[.25,.5,1,2].map(v=><button type="button" key={v} onClick={()=>setBudget(v)} aria-pressed={budget===v} className={"min-h-10 rounded-xl border font-mono text-xs "+(budget===v?"border-white/30 bg-[#242424] text-white":"border-white/10 text-[#aaa]")}>{v}%</button>)}</div>
     {plan?<div className="mt-4 grid grid-cols-2 gap-2">{[
       [ru?"Плановый номинал":"Paper notional",usd(plan.requestedNotionalUsd)],
       [ru?"Количество":"Quantity",plan.quantity.toPrecision(7)],
       [ru?"Риск при STOP":"Risk at STOP",usd(plan.stopLossUsd)],
       [ru?"Потенциал TP":"Target gain",usd(plan.targetGainUsd)],
       [ru?"Риск капитала":"Equity at risk",plan.effectiveRiskPct.toFixed(3)+"%"],
       [ru?"Ограничитель":"Limit",plan.limitedBy],
     ].map(([k,v])=><div key={k} className="rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-3"><p className="text-[10px] text-[#aaa]">{k}</p><b className="mt-2 block break-words font-mono text-sm text-white">{v}</b></div>)}</div>:
     <p className="mt-4 rounded-xl border border-white/10 p-4 text-xs leading-6 text-[#aaa]">{ru?"Укажи цену и капитал от $100. Модель учтёт STOP/TP, комиссии и максимальную долю 25%.":"Enter a price and at least $100 equity; the model caps exposure to 25% and includes estimated costs."}</p>}
     <p className="mt-4 text-[10px] leading-5 text-[#898989]">{ru?"Допущения: 10 bps комиссия и 5 bps проскальзывание на каждую сторону. Без funding, гэпов и будущей ликвидности.":"Modeled 10bps fee and 5bps slippage per leg. Excludes funding, gaps and future depth."}</p>
   </div>
 </div>
 </section>;
}
