import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, BrainCircuit, Database, Eye, Pause, Play, ScanEye, ShieldCheck, Workflow } from "lucide-react";
import "./blender-showcase.css";

const chapters = [
 { k:"observe", title:["Observe","Наблюдение"], caption:["From market signals to trustworthy evidence","От рыночных сигналов к проверяемым данным"],
   detail:["Venue, instrument and source freshness are inspected before a hypothesis exists.","Источник, инструмент и свежесть данных проверяются до появления гипотезы."], Icon:Eye, orbit:"45deg 75deg 5.6m" },
 { k:"reason", title:["Reason","Анализ"],caption:["Question the obvious","Проверяй очевидное"],
   detail:["Regimes, competing hypotheses and invalidation conditions are evaluated together.","Режимы, альтернативные гипотезы и условия отмены оцениваются вместе."],Icon:BrainCircuit,orbit:"120deg 69deg 5.5m" },
 { k:"protect",title:["Protect","Защита"],caption:["The system knows when to refuse","Система умеет отказывать"],
   detail:["Risk Firewall enforces mandates, exposure limits and a valid WAIT / NO TRADE outcome.","Risk Firewall проверяет лимиты, риски и право принять решение WAIT / NO TRADE."],Icon:ShieldCheck,orbit:"195deg 75deg 5.5m"},
 { k:"act",title:["Act","Действие"],caption:["Permission before action","Сначала разрешение, затем действие"],
   detail:["Paper research and separately authorized execution never share a shortcut.","Paper-исследование и отдельно разрешённое исполнение не смешиваются."],Icon:Workflow,orbit:"285deg 74deg 5.7m"},
 { k:"remember",title:["Remember","Память"],caption:["A decision leaves evidence","Каждое решение оставляет след"],
   detail:["Every thesis, veto, event and measured outcome stays linked for review.","Каждая гипотеза, отказ и измеренный результат остаются связаны в памяти."],Icon:Database,orbit:"390deg 69deg 5.6m"},
] as const;

type Viewer = HTMLElement & {
 model?: { materials?: Array<{
  name:string;
  getAlphaMode?:()=>string;
  setAlphaMode?:(mode:"OPAQUE"|"BLEND"|"MASK")=>void;
  pbrMetallicRoughness?: {
   baseColorFactor?:number[];
   setBaseColorFactor?:(factor:number[])=>void;
  };
 }>};
 jumpCameraToGoal?:()=>void;
};
type MaterialState = { alpha:string; base:number[] };

export function VetoBlenderShowcase({ ru }:{ru:boolean}){
 const [stage,setStage]=useState(0);
 const [xray,setXray]=useState(false);
 const [playing,setPlaying]=useState(true);
 const [loaded,setLoaded]=useState(false);
 const viewer=useRef<Viewer|null>(null);
 const original=useRef<Map<string,MaterialState>>(new Map());
 const active=chapters[stage];
 const locale=ru?1:0;
 useEffect(()=>{
  const el=viewer.current;if(!el)return;
  const handle=()=>{
   setLoaded(true);
   // Portable GLB now contains actual Blender-keyed gyro animation.
   const clips=(el as Viewer & {availableAnimations?:string[]}).availableAnimations??[];
   if(clips.length){
     el.setAttribute("animation-name",clips[0]!);
     el.setAttribute("autoplay","");
   }
   const list=el.model?.materials??[];
   for(const mat of list){
    const factor=mat.pbrMetallicRoughness?.baseColorFactor;
    if(factor) original.current.set(mat.name,{alpha:mat.getAlphaMode?.()??"OPAQUE",base:[...factor]});
   }
  };
  el.addEventListener("load",handle);
  return()=>el.removeEventListener("load",handle);
 },[]);
 useEffect(()=>{
  const el=viewer.current;if(!el)return;
  el.setAttribute("camera-orbit",active.orbit);
  // model-viewer eases the camera orbit to its new, stage-specific angle.
 },[stage,active.orbit]);
 useEffect(()=>{
  const el=viewer.current;if(!el||!loaded)return;
  for(const mat of el.model?.materials??[]){
   const saved=original.current.get(mat.name);
   if(!saved)continue;
   const isShell=/Obsidian|Dark_Burgundy|VETO_Burgundy|Satin_Titanium/.test(mat.name);
   const alpha=xray&&isShell?.19:saved.base[3]??1;
   if(isShell){
    mat.setAlphaMode?.(xray?"BLEND":saved.alpha as "OPAQUE"|"BLEND"|"MASK");
    mat.pbrMetallicRoughness?.setBaseColorFactor?.([...saved.base.slice(0,3),alpha]);
   }
  }
 },[xray,loaded]);
 useEffect(()=>{
  if(!playing)return;
  if(loaded)viewer.current?.setAttribute("autoplay","");
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  if(media.matches)return;
  const observer=new IntersectionObserver(([entry])=>{
   if(entry?.isIntersecting){
    viewer.current?.setAttribute("auto-rotate","");
   }else{
    viewer.current?.removeAttribute("auto-rotate");
   }
  });
  const el=viewer.current;if(el)observer.observe(el);
  return()=>observer.disconnect();
 },[playing,loaded]);
 useEffect(()=>{
  if(playing)return;
  viewer.current?.removeAttribute("auto-rotate");
  viewer.current?.removeAttribute("autoplay");
 },[playing]);
 const caption=useMemo(()=>chapters.map(c=>c.caption[locale]),[locale]);
 const inc=(v:number)=>setStage(v);
 return <section id="inside-helix" className="vb-section" data-step={active.k} data-open={xray}>
   <div className="vb-head">
     <div><p className="vb-kicker"><span className="vb-live"/> VETO / HELIX PRIVATE <span className="vb-mark">ARCHITECTURE 01—05</span></p>
       <h2>{ru?"Внутри интеллекта HELIX.":"Inside HELIX Intelligence."}</h2></div>
     <p>{ru?"Не просто сигнал. Полный путь от рыночного наблюдения до доказуемого решения.":"Not just another signal. The complete path from market observation to an accountable decision."}</p>
   </div>
   <div className="vb-console">
     <div className="vb-topbar">
       <span className="vb-ident"><i/> H E L I X <small>DECISION REACTOR</small></span>
       <div className="vb-topactions">
         <span className="vb-workflow">OBSERVE → REASON → PROTECT → ACT → REMEMBER</span>
         <button type="button" onClick={()=>setXray(!xray)} aria-pressed={xray} aria-label={xray?"Close X-ray inspection":"Inspect internal core"}><ScanEye size={16}/> {xray?"CLOSE X-RAY":"EXPLORE CORE"}</button>
       </div>
     </div>
     <div className="vb-stage">
       <div className="vb-hud vb-hud-left">
         <div className="vb-hud-caption">DECISION / 0{stage+1}</div>
         <strong>{active.title[locale]}</strong>
         <p>{active.detail[locale]}</p>
         <span className="vb-hud-sub">EVIDENCE FIRST / {xray?"INTERIOR EXPOSED":"PROTECTED MODEL"}</span>
       </div>
       <div className="vb-hero-3d">
         {React.createElement("model-viewer",{
           ref:viewer,src:"/assets/helix-engine.glb",poster:"/assets/helix-engine-preview.png",
           alt:"Interactive original HELIX mechanical decision reactor",
           "camera-controls":"", "interaction-prompt":"none",
           "auto-rotate":"", "rotation-per-second":"6deg",
           "camera-orbit":active.orbit,
           "min-camera-orbit":"auto 30deg 3.5m",
           "max-camera-orbit":"auto 145deg 9m",
           "environment-image":"neutral",
           "shadow-intensity":"0.5",
           exposure:"1.30",
           style:{display:"block",width:"100%",height:"100%",background:"transparent"}
         })}
         {!loaded&&<img className="vb-poster" src="/assets/helix-engine-preview.png" alt="HELIX reactor render" />}
         <div className="vb-focus-orbit" aria-hidden="true"><span/><span/><span/></div>
         <span className="vb-core-label">{xray?"CORE / X-RAY MODE":"DRAG TO INSPECT · TAP EXPLORE CORE"}</span>
       </div>
       <div className="vb-hud vb-hud-right">
         <span>DATA CONFIDENCE</span><div className="vb-hud-meter"><i/><i/><i/><i/><i/><i/><i/></div>
         <span>RISK FIREWALL</span><strong className="vb-decision">{stage===2?"WAIT / NO TRADE":"EVIDENCE GATE"}</strong>
         <span>RESULT</span><strong>ARCHIVED / REVIEWABLE</strong>
       </div>
       <div className="vb-stage-bottom"><span>{ru?"ДЕМОНСТРАЦИЯ АРХИТЕКТУРЫ · НЕ ТОРГОВЫЙ СИГНАЛ":"ARCHITECTURE ILLUSTRATION · NOT A TRADING SIGNAL"}</span><span>VETO / CORE ENGINE</span></div>
     </div>
     <div className="vb-navigation">
       <div className="vb-steps" role="group" aria-label="Explore HELIX decision stages">
         {chapters.map(({Icon,title},i)=><button key={i} type="button" className={stage===i?"active":""}
           aria-pressed={stage===i} onClick={()=>inc(i)}>
           <Icon size={19} aria-hidden="true"/><small>0{i+1}</small><strong>{title[locale]}</strong>
         </button>)}
       </div>
       <button className="vb-play" type="button" aria-label={playing?"Pause model motion":"Play model motion"}
         aria-pressed={playing} onClick={()=>setPlaying(x=>!x)}>
         {playing?<Pause size={17}/>:<Play size={17}/>}
       </button>
     </div>
     <div className="vb-lower">
       <div><span>LIVE SYSTEM EXPLANATION</span><strong>{caption[stage]}</strong></div>
       <span className="vb-data-sources">EXAMPLE SOURCES&nbsp; · &nbsp;BINANCE / BYBIT / OKX / HYPERLIQUID</span>
       <a href="https://vetointelligence.com/#veto-helix">HELIX PRIVATE <ArrowUpRight size={15}/></a>
     </div>
   </div>
  </section>;
}