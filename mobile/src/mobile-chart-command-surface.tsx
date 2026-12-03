import React from "react";
import type {Ref} from "react";
import {ChartCandlestick,Activity,TrendingUp,Radar,MoreHorizontal,Maximize2,Minimize2} from "lucide-react";
type Section="chart"|"intelligence"|"decisions"|"live"|"more";
type Count=1|2|4;
type Props={ru:boolean;section:Section;count:Count;linked:boolean;replaying:boolean;secondaryActive:boolean;panelOpen:boolean;focused:boolean;moreRef?:Ref<HTMLButtonElement>;onNavigate:(section:Section)=>void;onCount:(count:Count)=>void;onFocus:()=>void};
// Native presentation owns navigation; the original controller owns all market,
// candle, drawing, analysis, replay and workspace actions.
export function MobileChartCommandSurface({ru,section,count,linked,replaying,secondaryActive,panelOpen,focused,moreRef,onNavigate,onCount,onFocus}:Props){
 if(focused)return <div className="mobile-chart-command-surface" data-native-chart-command-surface="true"><div className="mobile-multichart-controls mobile-chart-focus-controls" role="group" aria-label={ru?"Фокус графика":"Chart focus"}><button type="button" data-mobile-chart-focus="exit" aria-label={ru?"Выйти из полноэкранного режима":"Exit chart focus"} onClick={onFocus}><Minimize2 size={17} aria-hidden="true"/><span>{ru?"Вернуться":"Exit focus"}</span></button></div></div>;
 const tools=[["chart",ChartCandlestick,ru?"График":"Chart"],["intelligence",Activity,ru?"Аналитика":"Intelligence"],["decisions",TrendingUp,ru?"Решения":"Decisions"],["live",Radar,"LIVE"],["more",MoreHorizontal,ru?"Ещё":"More"]] as const;
 return <div className="mobile-chart-command-surface" data-native-chart-command-surface="true">
  <div className="mobile-multichart-controls" role="group" aria-label={ru?"Количество графиков":"Chart count"}><span>{ru?"Графики":"Charts"}</span>{([1,2,4] as const).map(size=><button type="button" key={size} aria-pressed={count===size} disabled={replaying} onClick={()=>{if(size!==count)onCount(size)}}>{size}</button>)}<small>{replaying?(ru?"Один график в Replay":"Single chart in Replay"):linked?(ru?"Связано":"Linked"):(ru?"Независимо":"Independent")}</small><button type="button" data-mobile-chart-focus="enter" aria-label={ru?"График на весь экран":"Chart fullscreen"} title={ru?"График на весь экран":"Chart fullscreen"} onClick={onFocus}><Maximize2 size={17} aria-hidden="true"/></button></div>
  {secondaryActive&&<p className="mobile-primary-scope-note" role="status">{ru?"CoPilot использует выбранный график. Разделы Аналитика, Решения и LIVE относятся к основному графику.":"CoPilot follows the selected chart. Intelligence, Decisions and LIVE use the primary chart."}</p>}
  <div className="mobile-chart-tools" role="group" aria-label={ru?"Инструменты графика":"Chart tools"}>{tools.map(([name,Icon,label])=><button key={name} type="button" data-native-chart-command={name} ref={name==="more"?moreRef:undefined} aria-pressed={section===name} aria-expanded={name==="chart"?undefined:section===name} aria-controls={name==="chart"?undefined:panelOpen&&section===name?"v11-intelligence-inspector":"vcd-body-"+name} onClick={()=>onNavigate(name)}><Icon size={19}/><span>{label}</span></button>)}</div>
 </div>;
}
