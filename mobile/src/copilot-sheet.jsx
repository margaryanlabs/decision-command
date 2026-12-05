import React,{useEffect,useRef,useState} from "react";
import {X} from "lucide-react";
import {workspaceBounds} from "./workspace-bounds.mjs";
import {sheetGeometry,SHEET_SIZES,sheetControlState,beginSheetDrag,finishSheetDrag,sheetKeyTarget} from "./copilot-sheet.mjs";
export function useCopilotSheetBounds(active,panesRef,size,keyboard){
 const [bounds,setBounds]=useState(null);
 useEffect(()=>{
  if(!active)return;
  const main=panesRef.current?.closest(".app>main");
  if(!main)return;
  let frame=null;
  const visual=window.visualViewport;
  const update=()=>{if(frame!==null)return;frame=requestAnimationFrame(()=>{
   frame=null;
   const m=main.getBoundingClientRect(),p=panesRef.current?.getBoundingClientRect()??m;
   const layout={width:window.innerWidth,height:window.innerHeight};
   const left=visual?.offsetLeft??0,top=visual?.offsetTop??0;
   const next=workspaceBounds(m,p,{left,top,right:left+(visual?.width??layout.width),bottom:top+(visual?.height??layout.height)},layout);
   setBounds(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
  })};
  let ro=null;
  try{if(typeof ResizeObserver==='function'){ro=new ResizeObserver(update);ro.observe(main);if(panesRef.current)ro.observe(panesRef.current)}}catch{ro?.disconnect();ro=null}
  window.addEventListener("resize",update);window.addEventListener("orientationchange",update);document.addEventListener("visibilitychange",update);visual?.addEventListener("resize",update);visual?.addEventListener("scroll",update);update();
  return()=>{if(frame!==null)cancelAnimationFrame(frame);ro?.disconnect();window.removeEventListener("resize",update);window.removeEventListener("orientationchange",update);document.removeEventListener("visibilitychange",update);visual?.removeEventListener("resize",update);visual?.removeEventListener("scroll",update);setBounds(null)};
 },[active,panesRef]);
 return active?sheetGeometry(bounds,size,keyboard):null;
}
export function CopilotSheetBar({size,effectiveSize=size,ru,onSize,onClose}){
 const drag=useRef(null),state=sheetControlState(size,effectiveSize);
 const hint=ru?"Клавиатура: временно полный экран":"Keyboard: temporarily full";
 const labels=ru?{peek:"Мини",half:"Половина",full:"Полная"}:{peek:"Peek",half:"Half",full:"Full"};
 return <header className="copilot-sheet-bar" data-keyboard-expanded={state?.temporaryFull===true} onKeyDown={e=>{if(e.key==="Escape"&&!e.defaultPrevented&&!e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.stopPropagation();onClose()}}}>
  <div role="slider" tabIndex={0} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={2} aria-valuenow={Math.max(0,SHEET_SIZES.indexOf(size))} aria-valuetext={labels[size]} className="copilot-sheet-handle" aria-label={ru?"Изменить высоту CoPilot":"Resize CoPilot"} onPointerDown={e=>{if(!e.isPrimary||e.button!==0)return;drag.current=beginSheetDrag({id:e.pointerId,y:e.clientY,preferred:size,effective:effectiveSize,rect:e.currentTarget.getBoundingClientRect()});if(!drag.current)return;try{e.currentTarget.setPointerCapture(e.pointerId)}catch{drag.current=null}}} onPointerUp={e=>{const d=drag.current;if(d?.id!==e.pointerId)return;drag.current=null;const next=finishSheetDrag(d,{id:e.pointerId,y:e.clientY,preferred:size,effective:effectiveSize,rect:e.currentTarget.getBoundingClientRect()});if(next!==size)onSize(next)}} onPointerCancel={e=>{if(drag.current?.id===e.pointerId)drag.current=null}} onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)drag.current=null}} onKeyDown={e=>{const next=sheetKeyTarget(size,e);if(next!==null){e.preventDefault();e.stopPropagation();if(next!==size)onSize(next)}}}><span aria-hidden="true"/></div>
  <div className="copilot-sheet-controls"><strong title={state?.temporaryFull?hint:undefined}>VETO CoPilot{state?.temporaryFull&&<span className="sr-only"> · {hint}</span>}</strong><div role="group" aria-label={ru?"Высота CoPilot":"CoPilot size"}>{SHEET_SIZES.map(s=><button type="button" key={s} aria-pressed={size===s} data-effective={effectiveSize===s} onClick={()=>onSize(s)}>{labels[s]}</button>)}</div><button type="button" className="icon-button" aria-label={ru?"Закрыть CoPilot":"Close CoPilot"} onClick={onClose}><X size={18}/></button></div>
 </header>;
}
