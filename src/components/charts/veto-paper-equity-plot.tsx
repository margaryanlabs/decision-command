import { Activity } from "lucide-react";

const hasPaperNumber = (value: number | string) => String(value).trim() !== "" && Number.isFinite(Number(value));

type EquityValue = number | string;

export function VetoPaperEquityPlot({ run, ru }: {
  run: { initial: EquityValue; ticks: ReadonlyArray<{ equity_usd: EquityValue }> };
  ru: boolean;
}){
 const points=[...run.ticks].reverse()
   .filter(t=>hasPaperNumber(t.equity_usd))
   .map(t=>Number(t.equity_usd));
 if(!hasPaperNumber(run.initial)||points.length<1)return <div className="v75-no-market">
  <Activity size={21} aria-hidden="true"/>
  <b>{ru?"Ожидание подтверждённой оценки капитала":"Awaiting verified equity marks"}</b>
  <span>{ru?"Без зарегистрированной оценки серверный график не строится.":
    "No fabricated equity curve without server-recorded marks."}</span>
 </div>;
 const values=[Number(run.initial),...points];
 const lo=Math.min(...values),hi=Math.max(...values);
 const p=Math.max(.01,(hi-lo)*.18);
 const x=(i:number)=>12+455*i/Math.max(1,values.length-1);
 const y=(n:number)=>118-(n-lo+p)/(hi-lo+2*p)*104;
 return <svg className="v75-equity-svg" viewBox="0 0 480 134" role="img" aria-label={ru?"Динамика капитала Paper":"Forward Paper equity"}>
   {[25,70,115].map(z=><line key={z} x1="10" x2="470" y1={z} y2={z}
     stroke="currentColor" opacity=".13" strokeDasharray="3 6"/>)}
   <path d={values.map((v,i)=>(i===0?"M":"L")+x(i)+" "+y(v)).join(" ")}
     stroke={values.at(-1)!>=values[0]!?"#5bceb2":"#df8c96"} strokeWidth="2.4"
     fill="none" strokeLinecap="round" strokeLinejoin="round"/>
   <circle cx={x(values.length-1)} cy={y(values.at(-1)!)} r="4" fill="#e7edf0"/>
 </svg>;
}
