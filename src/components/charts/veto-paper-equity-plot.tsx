import { Activity } from "lucide-react";
import { useId, useState } from "react";

const hasPaperNumber = (value: number | string) => String(value).trim() !== "" && Number.isFinite(Number(value));

type EquityValue = number | string;

export function VetoPaperEquityPlot({ run, ru, interactive = false }: {
  run: { initial: EquityValue; ticks: ReadonlyArray<{ equity_usd: EquityValue; slot?: string; observed_at?: string }> };
  ru: boolean;
  interactive?: boolean;
}){
 const selectorId=useId();
 const [selectedSlot,setSelectedSlot]=useState<string>();
 const points=[...run.ticks].reverse()
   .filter(t=>hasPaperNumber(t.equity_usd));
 if(!hasPaperNumber(run.initial)||points.length<1)return <div className="v75-no-market">
  <Activity size={21} aria-hidden="true"/>
  <b>{ru?"Ожидание подтверждённой оценки капитала":"Awaiting verified equity marks"}</b>
  <span>{ru?"График появится после первой оценки в журнале Paper.":
    "The chart appears after the first valuation in the Paper ledger."}</span>
 </div>;
 const values=[Number(run.initial),...points.map(t=>Number(t.equity_usd))];
 const lo=Math.min(...values),hi=Math.max(...values);
 const p=Math.max(.01,(hi-lo)*.18);
 const x=(i:number)=>12+455*i/Math.max(1,values.length-1);
 const y=(n:number)=>118-(n-lo+p)/(hi-lo+2*p)*104;
 const selectedIndex=interactive&&selectedSlot!==undefined?points.findIndex(t=>t.slot===selectedSlot):-1;
 const index=selectedIndex>=0?selectedIndex:points.length-1;
 const selected=points[index]!;
 const selectedValue=Number(selected.equity_usd);
 const date=selected.observed_at?new Date(selected.observed_at):null;
 const locale=ru?"ru-RU":"en-US";
 const amount=interactive?new Intl.NumberFormat(locale,{style:"currency",currency:"USD"}).format(selectedValue):"";
 const time=interactive&&date&&Number.isFinite(date.getTime())
  ?new Intl.DateTimeFormat(locale,{dateStyle:"medium",timeStyle:"short",timeZone:"UTC"}).format(date)+" UTC":"";
 const chart=<svg className="v75-equity-svg" viewBox="0 0 480 134" role="img" aria-label={ru?"Динамика капитала Paper":"Forward Paper equity"}>
   {[25,70,115].map(z=><line key={z} x1="10" x2="470" y1={z} y2={z}
     stroke="currentColor" opacity=".13" strokeDasharray="3 6"/>)}
   <path d={values.map((v,i)=>(i===0?"M":"L")+x(i)+" "+y(v)).join(" ")}
     stroke={values.at(-1)!>=values[0]!?"#5bceb2":"#df8c96"} strokeWidth="2.4"
     fill="none" strokeLinecap="round" strokeLinejoin="round"/>
   {interactive&&<line x1={x(index+1)} x2={x(index+1)} y1={15} y2={118} stroke="currentColor" opacity=".35"/>}
   <circle cx={x(index+1)} cy={y(selectedValue)} r="4" fill={interactive?"currentColor":"#e7edf0"}/>
 </svg>;
 if(!interactive)return chart;
 return <div className="ve-equity">
  <div className="ve-equity-reading">
   <strong>{amount}</strong>
   {time&&<time dateTime={selected.observed_at}>{time}</time>}
  </div>
  {chart}
  {points.length>1&&<>
   <label htmlFor={selectorId}>{ru?"Наблюдение в журнале":"Ledger observation"}</label>
   <input id={selectorId} type="range" min={0} max={points.length-1} value={index}
     aria-valuetext={time?time+" · "+amount:amount}
     onChange={event=>{
       const next=event.currentTarget.valueAsNumber;
       setSelectedSlot(next===points.length-1?undefined:points[next]?.slot);
     }}/>
  </>}
 </div>;
}
