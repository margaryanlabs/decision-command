import React,{useRef} from "react";
import type {ReactNode} from "react";
import {ChevronLeft,TrendingUp,X} from "lucide-react";
type GridProps={native:boolean;count?:number;expanded:number|null;children:ReactNode};
export function MobileChartGrid({native,count,expanded,children}:GridProps){
 return <div className="vcd-workspace-layout" data-native-chart-grid={native?"true":undefined} data-vcd-workspace-grid={count} data-vcd-expanded-pane={expanded??undefined}>{children}</div>;
}
type PrimaryProps={native:boolean;active:number;expanded:number|null;onActivate:()=>void;children:ReactNode};
export function MobileChartPrimary({native,active,expanded,onActivate,children}:PrimaryProps){
 return <div className="vcd-workspace-primary" data-native-chart-primary={native?"true":undefined} data-vcd-pane-index="0" data-vcd-pane-active={active===0} data-vcd-pane-expanded={expanded===0} data-vcd-pane-inactive={active!==0} data-vcd-pane-excluded={expanded!==null&&expanded!==0} onPointerDown={onActivate} onFocusCapture={onActivate}>{children}</div>;
}
type RailProps={native:boolean;ru:boolean;hidden:boolean;expanded:boolean;onToggle:()=>void;onHide:()=>void;onReopen:()=>void;children:ReactNode};
/** UI only; tools and committed drawing history remain in the original controller. */
export function MobileChartDrawingRail({native,ru,hidden,expanded,onToggle,onHide,onReopen,children}:RailProps){
 const toggle=useRef<HTMLButtonElement>(null),reopen=useRef<HTMLButtonElement>(null);
 const showLabel=ru?"Показать инструменты рисования":"Show drawing tools";
 const hideLabel=ru?"Скрыть инструменты рисования":"Hide drawing tools";
 const toggleLabel=expanded?(ru?"Свернуть инструменты рисования":"Collapse drawing tools"):(ru?"Развернуть инструменты рисования":"Expand drawing tools");
 return <>
  {hidden&&<button ref={reopen} type="button" className="vcd-rail-reopen" aria-label={showLabel} title={showLabel} onClick={()=>{onReopen();requestAnimationFrame(()=>toggle.current?.focus({preventScroll:true}))}}><TrendingUp size={18}/></button>}
  <div className="vcd-drawing-rail" data-native-drawing-rail={native?"true":undefined} data-vcd-primary-drawing="true" hidden={hidden} role="group" aria-label={ru?"Рисование":"Drawing tools"}>
   <button ref={toggle} type="button" className="vcd-rail-toggle" aria-label={toggleLabel} aria-controls="vcd-drawing-rail-tools" aria-expanded={expanded} onClick={onToggle}>{expanded?<ChevronLeft size={18}/>:<TrendingUp size={17}/>}</button>
   <button type="button" className="vcd-rail-hide" hidden={!expanded} aria-label={hideLabel} title={hideLabel} onClick={()=>{onHide();requestAnimationFrame(()=>reopen.current?.focus({preventScroll:true}))}}><X size={16}/></button>
   <div id="vcd-drawing-rail-tools" className="vcd-rail-tools" hidden={!expanded}>{children}</div>
  </div>
 </>;
}
