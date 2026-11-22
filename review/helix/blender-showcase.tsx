import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, BrainCircuit, Database, Eye, Pause, Play, ScanEye, ShieldCheck, Workflow } from "lucide-react";
import "./blender-showcase.css";

const chapters = [
 { k:"observe", title:["Observe","Наблюдение"], caption:["From market signals to trustworthy evidence","От рыночных сигналов к проверяемым данным"],
   detail:["Venue, instrument and source freshness are inspected before a hypothesis exists.","Источник, инструмент и свежесть данных проверяются до появления гипотезы."], Icon:Eye, orbit:"42deg 73deg 3.85m" },
 { k:"reason", title:["Reason","Анализ"],caption:["Question the obvious","Проверяй очевидное"],
   detail:["Regimes, competing hypotheses and invalidation conditions are evaluated together.","Режимы, альтернативные гипотезы и условия отмены оцениваются вместе."],Icon:BrainCircuit,orbit:"112deg 72deg 3.9m" },
 { k:"protect",title:["Protect","Защита"],caption:["The system knows when to refuse","Система умеет отказывать"],
   detail:["Risk Firewall enforces mandates, exposure limits and a valid WAIT / NO TRADE outcome.","Risk Firewall проверяет лимиты, риски и право принять решение WAIT / NO TRADE."],Icon:ShieldCheck,orbit:"191deg 76deg 3.85m"},
 { k:"act",title:["Act","Действие"],caption:["Permission before action","Сначала разрешение, затем действие"],
   detail:["Paper research and separately authorized execution never share a shortcut.","Paper-исследование и отдельно разрешённое исполнение не смешиваются."],Icon:Workflow,orbit:"277deg 71deg 3.9m"},
 { k:"remember",title:["Remember","Память"],caption:["A decision leaves evidence","Каждое решение оставляет след"],
   detail:["Every thesis, veto, event and measured outcome stays linked for review.","Каждая гипотеза, отказ и измеренный результат остаются связаны в памяти."],Icon:Database,orbit:"340deg 70deg 3.85m"},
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
 play?:()=>void;
 pause?:()=>void;
 jumpCameraToGoal?:()=>void;
};
type MaterialState = { alpha:string; base:number[] };

export function VetoBlenderShowcase({ ru }:{ru:boolean}){
 const [stage,setStage]=useState(0);
 const [xray,setXray]=useState(false);
 const [inspectedLayer,setInspectedLayer]=useState(0);
 const [playing,setPlaying]=useState(true);
 const [loaded,setLoaded]=useState(false);
 const [mobile,setMobile]=useState(false);
 const viewer=useRef<Viewer|null>(null);
 const original=useRef<Map<string,MaterialState>>(new Map());
 const active=chapters[stage];
 const locale=ru?1:0;
 useEffect(()=>{
  const el=viewer.current;if(!el)return;
  const handle=()=>{
   setLoaded(true);
   if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)el.play?.();
   // Portable GLB now contains actual Blender-keyed gyro animation.
   const clips=(el as Viewer & {availableAnimations?:string[]}).availableAnimations??[];
   if(clips.length){
     el.setAttribute("animation-name",clips[0]!);
     if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches)el.play?.();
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
  el.setAttribute("camera-orbit",window.matchMedia("(max-width: 700px)").matches?active.orbit:active.orbit.replace(/3\.(85|9)m/g,"4.45m"));
  // model-viewer eases the camera orbit to its new, stage-specific angle.
 },[stage,active.orbit,mobile]);
 useEffect(()=>{
  const el=viewer.current;if(!el||!loaded)return;
  const focusMaterials=["MAT_Ice_Data","MAT_Satin_Titanium","MAT_VETO_Burgundy","MAT_Core_Oxblood_Emission"];
  const materialFocus=focusMaterials[inspectedLayer];
  for(const mat of el.model?.materials??[]){
   const saved=original.current.get(mat.name);
   if(!saved)continue;
   const shell=/Obsidian|Dark_Burgundy|VETO_Burgundy|Satin_Titanium/.test(mat.name);
   const selected=xray&&mat.name===materialFocus;
   const alpha=xray&&shell&&!selected?.23:(saved.base[3]??1);
   const color=selected
     ? saved.base.slice(0,3).map(channel=>Math.min(1,channel*1.2+.08))
     : saved.base.slice(0,3);
   mat.setAlphaMode?.(xray&&shell&&!selected?"BLEND":saved.alpha as "OPAQUE"|"BLEND"|"MASK");
   mat.pbrMetallicRoughness?.setBaseColorFactor?.([...color,alpha]);
  }
 },[xray,loaded,inspectedLayer]);
 useEffect(()=>{
  if(!playing)return;
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  if(media.matches){viewer.current?.pause?.();return;}
  if(loaded)viewer.current?.play?.();
  const observer=new IntersectionObserver(([entry])=>{
   if(entry?.isIntersecting){
    viewer.current?.play?.();
   }else{
    viewer.current?.pause?.();
   }
  });
  const el=viewer.current;if(el)observer.observe(el);
  return()=>observer.disconnect();
 },[playing,loaded]);
 useEffect(()=>{
  if(playing)return;
  viewer.current?.pause?.();
 },[playing]);
 useEffect(()=>{
   const query=window.matchMedia("(max-width: 700px)");
   const update=()=>setMobile(query.matches);
   update();query.addEventListener("change",update);
   return()=>query.removeEventListener("change",update);
 },[]);
 const layers=[
   {id:"signal",name:["SIGNAL","СИГНАЛ"],sub:["Source integrity · normalization","Источник · нормализация"]},
   {id:"reason",name:["REASON","ЛОГИКА"],sub:["Regime · alternate thesis","Режим · альтернативная гипотеза"]},
   {id:"risk",name:["RISK","РИСК"],sub:["Mandate · rejection · WAIT","Мандат · отказ · WAIT"]},
   {id:"memory",name:["MEMORY","ПАМЯТЬ"],sub:["Evidence · decision outcome","Доказательства · результат"]},
 ] as const;
 const stageStreams=[
   [["MARKET INPUT","РЫНОЧНЫЕ ДАННЫЕ"],["SOURCE VERIFIED","ИСТОЧНИК ПРОВЕРЕН"]],
   [["COMPETING THESES","ГИПОТЕЗЫ"],["CHALLENGE ENGINE","ПРОВЕРКА ГИПОТЕЗ"]],
   [["RISK LIMITS","ЛИМИТЫ РИСКА"],["VETO / WAIT","ЗАПРЕТ / WAIT"]],
   [["PERMISSION GATE","КОНТРОЛЬ ДОПУСКА"],["PAPER / AUTHORIZED","PAPER / РАЗРЕШЕНО"]],
   [["TRACE & OUTCOME","ИСТОРИЯ РЕШЕНИЯ"],["DECISION MEMORY","ПАМЯТЬ РЕШЕНИЙ"]],
 ] as const;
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
       <div className="vb-hero-3d" data-inspection={inspectedLayer}>
         {React.createElement("model-viewer",{
           ref:viewer,src:"/assets/helix-engine.glb",poster:"/assets/helix-engine-preview.png",
           alt:"Interactive original HELIX mechanical decision reactor",
           "camera-controls":"", "interaction-prompt":"none",
           "disable-zoom":"", "touch-action":"pan-y",
           "orbit-sensitivity":"0.72",
           "camera-orbit":mobile?active.orbit:active.orbit.replace(/3\.(85|9)m/g,"4.45m"),
           "field-of-view":"39deg",
           "min-field-of-view":"39deg",
           "max-field-of-view":"39deg",
           "min-camera-orbit":"auto 30deg 3.45m",
           "max-camera-orbit":"auto 145deg 4.8m",
           "environment-image":"neutral",
           "shadow-intensity":"0.5",
           exposure:"1.30",
           style:{display:"block",width:"100%",height:"100%",background:"transparent"}
         })}
         {!loaded&&<img className="vb-poster" src="/assets/helix-engine-preview.png" alt="HELIX reactor render" />}

         <div className="vb-signal-path" aria-hidden="true">
           <div className="vb-signal-endpoint"><span className="vb-dot" />{stageStreams[stage][0][locale]}</div>
           <div className="vb-signal-track"><i/><i/><i/></div>
           <div className="vb-signal-endpoint vb-signal-destination">{stageStreams[stage][1][locale]}</div>
         </div>
         <div className="vb-stage-indicator" aria-live="polite">
           <b>0{stage+1} / 05</b><span>{active.caption[locale]}</span>
         </div>
                  <div className="vb-focus-orbit" aria-hidden="true"><span/><span/><span/></div>
         <span className="vb-core-label">{xray?"CORE / X-RAY MODE":"DRAG TO INSPECT · TAP EXPLORE CORE"}</span>
       </div>
         {xray && <div className="vb-anatomy" aria-label={ru?"Слои HELIX":"HELIX inspection layers"}>
           <div className="vb-anatomy-head">
             <span>{ru?"ИНТЕРАКТИВНАЯ СХЕМА":"INTERACTIVE ANATOMY"}</span>
             <small>{ru?"Не реальные показатели":"Conceptual architecture"}</small>
           </div>
           <div className="vb-anatomy-choices">
             {layers.map((layer,i)=><button type="button" key={layer.id} aria-pressed={inspectedLayer===i}
               onClick={()=>setInspectedLayer(i)}>
               <span className="vb-anatomy-dot"/><b>0{i+1}</b>{layer.name[locale]}
             </button>)}
           </div>
           <p><strong>{layers[inspectedLayer].name[locale]}</strong> — {layers[inspectedLayer].sub[locale]}</p>
         </div>}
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
       <div><span>SYSTEM ARCHITECTURE / ILLUSTRATIVE</span><strong>{caption[stage]}</strong></div>
       <span className="vb-data-sources">EXAMPLE SOURCES&nbsp; · &nbsp;BINANCE / BYBIT / OKX / HYPERLIQUID</span>
       <a href="https://vetointelligence.com/#veto-helix">HELIX PRIVATE <ArrowUpRight size={15}/></a>
     </div>
   </div>
  </section>;
}