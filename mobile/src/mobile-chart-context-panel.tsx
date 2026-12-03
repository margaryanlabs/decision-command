import React,{useRef} from "react";
import {ChevronDown,X} from "lucide-react";
import type {ReactNode} from "react";
type Name="intelligence"|"decisions"|"live"|"more";
type Size="peek"|"half"|"full";
const sizes=["peek","half","full"] as const;
type Props={native:boolean;ru:boolean;name:Name;label:string;open:boolean;size:Size;onSize:(size:Size)=>void;onToggle:()=>void;onClose:()=>void};
/** Presentation only; the chart controller owns routing and analytical state. */
export function MobileChartPanelHeader({native,ru,name,label,open,size,onSize,onToggle,onClose}:Props){
 const drag=useRef<{id:number;y:number}|null>(null);
 const cycle=()=>onSize(sizes[(sizes.indexOf(size)+1)%sizes.length]);
 const step=(direction:number)=>onSize(sizes[Math.max(0,Math.min(2,sizes.indexOf(size)+direction))]);
 return <header className="vcd-group-header" data-native-panel-header={native?"true":undefined}>
  <button className="vcd-desktop-toggle" type="button" aria-expanded={open} aria-controls={"vcd-body-"+name} onClick={onToggle}>{label} <ChevronDown size={15}/></button>
  <div className="vcd-sheet-heading">
   {native&&<button type="button" className="mobile-sheet-handle" aria-label={ru?"Изменить высоту панели":"Resize section sheet"}
    onPointerDown={event=>{if(!event.isPrimary||event.button!==0)return;drag.current={id:event.pointerId,y:event.clientY};event.currentTarget.setPointerCapture(event.pointerId)}}
    onPointerUp={event=>{const start=drag.current;drag.current=null;if(start?.id!==event.pointerId)return;const delta=event.clientY-start.y;if(Math.abs(delta)>=36)step(delta<0?1:-1);else cycle()}}
    onPointerCancel={()=>{drag.current=null}} onLostPointerCapture={()=>{drag.current=null}}
    onClick={event=>{if(event.detail===0)cycle()}}
    onKeyDown={event=>{if(event.key==="ArrowUp"||event.key==="ArrowDown"){event.preventDefault();step(event.key==="ArrowUp"?1:-1)}}}><span aria-hidden="true"/></button>}
   <strong>{label}</strong>
   <div role="group" aria-label={ru?"Высота панели":"Panel height"}>
    {sizes.map(value=><button type="button" key={value} aria-pressed={value===size} onClick={()=>onSize(value)}>{ru?({peek:"Кратко",half:"Половина",full:"Полностью"} as const)[value]:({peek:"Peek",half:"Half",full:"Full"} as const)[value]}</button>)}
   </div>
   <button type="button" aria-label={ru?"Вернуться к графику":"Return to chart"} onClick={onClose}><X size={18}/></button>
  </div>
 </header>;
}
export function MobileChartPanel({native,name,children}:{native:boolean;name:Name;children:ReactNode}){
 return <section className="vcd-group" data-vcd-group={name} data-native-context-panel={native?"true":undefined}>{children}</section>;
}
