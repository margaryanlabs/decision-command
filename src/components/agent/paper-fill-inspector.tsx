import { Activity, ArrowDownRight, ArrowUpRight, FileCheck2, ShieldAlert } from "lucide-react";
import { paperAgentReason } from "@/domain/paper-agent-intelligence";
type Fill = {id:string;created_at:string;side:string;modeled_price:number;qty:number;notional_usd:number;fee_usd:number;realized_pnl_delta:number;reason:string};
type Mark = {slot:string;price:number;equity_usd:number;decision:string;reason:string};
const money=(n:number|null,max=2)=>n===null||!Number.isFinite(n)?"—":
  new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:max}).format(n);
const qty=(n:number)=>Number.isFinite(n)?
  new Intl.NumberFormat("en-US",{maximumFractionDigits:8}).format(n):"—";

export function PaperFillInspector({fill,marks,symbol,ru}:{
 fill:Fill|null;marks:Mark[];symbol:string;ru:boolean;
}) {
 if(!fill)return <div className="rounded-xl border border-white/[.07] bg-[var(--paper-inset)] p-5 text-xs text-[color:var(--paper-secondary)]">
   {ru?"Выбери виртуальную сделку в журнале, чтобы увидеть её расчёты и серверные доказательства.":
     "Select a modeled fill to inspect its source evidence and execution assumptions."}</div>;
 const time=Date.parse(fill.created_at);
 const stamp=Number.isFinite(time)?Math.floor(time/60000):null;
 const mark=stamp===null?null:marks.find(m=>{
   const at=Date.parse(m.slot);
   return Number.isFinite(at)&&Math.floor(at/60000)===stamp;
 })??null;
 const linked=mark?.decision===fill.side&&mark.reason===fill.reason;
 const modeled=Number(fill.modeled_price);
 const reference=mark?Number(mark.price):null;
 const deviationBps=linked&&reference!==null&&Number.isFinite(reference)&&reference>0&&Number.isFinite(modeled)
   ?(fill.side==="BUY"?modeled/reference-1:1-modeled/reference)*10000:null;
 const cost=Number(fill.fee_usd);
 const result=fill.side==="CLOSE"?Number(fill.realized_pnl_delta):null;
 const numbers=[
  [ru?"Модельная цена":"Modeled price",money(modeled,4)],
  [ru?"Объём актива":"Quantity",qty(Number(fill.qty))+" "+symbol],
  [ru?"Номинал":"Notional",money(Number(fill.notional_usd))],
  [ru?"Модельная комиссия":"Modeled fee",money(cost)],
 ];
 return <section className="overflow-hidden rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-inset)]">
   <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.08] p-4">
     <div className="flex items-center gap-2">
       <span className={"grid size-9 place-items-center rounded-xl border "+(fill.side==="BUY"?
         "border-emerald-300/20 bg-emerald-300/[.07] text-[color:var(--paper-positive)]":
         "border-rose-300/20 bg-rose-300/[.07] text-[color:var(--paper-negative)]")}>
         {fill.side==="BUY"?<ArrowUpRight size={18}/>:<ArrowDownRight size={18}/>}
       </span>
       <div><p className="text-[10px] font-bold uppercase tracking-[.17em] text-[color:var(--paper-secondary)]">VETO / FILL INSPECTOR</p>
         <h4 className="mt-1 font-semibold text-[color:var(--paper-ink)]">{fill.side} · {symbol} / USD</h4></div>
     </div>
     <span className={"rounded-lg border px-2 py-1.5 font-mono text-[10px] "+(linked?
       "border-emerald-300/20 text-[color:var(--paper-positive)]":"border-amber-300/20 text-[color:var(--paper-warning)]")}>
       {linked?"SERVER MARK LINKED":"EVIDENCE NOT MATCHED"}
     </span>
   </div>
   <div className="p-4">
     <p className="font-mono text-[11px] text-[color:var(--paper-secondary)]">{Number.isFinite(time)?
       new Date(time).toLocaleString(ru?"ru-RU":"en-GB",{timeZone:"UTC"})+" UTC":"UNKNOWN TIME"}</p>
     <p className="mt-3 text-sm font-semibold leading-6 text-[color:var(--paper-ink)]">{paperAgentReason(fill.reason,ru)}</p>
     <p className="mt-1 font-mono text-[11px] text-[color:var(--paper-secondary)]">{fill.reason}</p>
     <div className="mt-4 grid grid-cols-2 gap-3">
       {numbers.map(([label,value])=><div key={label} className="min-w-0 rounded-xl border border-white/[.06] bg-[var(--paper-panel)] p-3">
         <div className="text-[10px] text-[color:var(--paper-secondary)]">{label}</div>
         <b className="mt-2 block break-words font-mono text-sm text-[color:var(--paper-ink)]">{value}</b>
       </div>)}
     </div>
     {result!==null&&<div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[.07] bg-[var(--paper-panel)] p-4">
       <span className="text-xs text-[color:var(--paper-secondary)]">{ru?"Реализованный модельный P&L":"Modeled realized P&L"}</span>
       <b className={"font-mono text-xl "+(result>0?"text-[color:var(--paper-positive)]":result<0?"text-[color:var(--paper-negative)]":"text-[color:var(--paper-ink)]")}>
         {result>0?"+":""}{money(result)}
       </b>
     </div>}
     <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/[.07] bg-[var(--paper-panel)] p-3">
       {linked?<FileCheck2 size={17} className="mt-0.5 shrink-0 text-[color:var(--paper-positive)]"/>:
         <ShieldAlert size={17} className="mt-0.5 shrink-0 text-[color:var(--paper-warning)]"/>}
       <div className="text-[11px] leading-6 text-[color:var(--paper-secondary)]">
         {linked?<><b className="text-[color:var(--paper-ink)]">{ru?"Подтверждённое минутное решение":"Matched same-minute decision"}: {mark!.decision}</b><p className="mt-1">
           {ru?"Серверная цена наблюдения":"Server observed price"}: {money(Number(mark!.price),4)} ·
           {ru?"Модельное отклонение":"Modeled price deviation"}: {deviationBps===null?"—":deviationBps.toFixed(2)+" bps"}</p></>:
           ru?"Серверное решение за эту минуту отсутствует или не совпадает. Без него не подтверждаем происхождение исполнения.":
           "The minute mark is missing or differs from this fill. Provenance is not confirmed."}
       </div>
     </div>
     <p className="mt-3 flex items-start gap-2 text-[10px] leading-5 text-[color:var(--paper-secondary)]">
       <Activity size={14} className="mt-0.5 shrink-0"/>
       {ru?"Только виртуальное исполнение: 10 bps комиссии и 5 bps модельного проскальзывания. Это не биржевая квитанция и не доказательство реального исполнения.":
         "Modeled only: 10 bps fee and 5 bps adverse slippage. Not an exchange trade receipt or execution guarantee."}
     </p>
   </div>
 </section>;
}
