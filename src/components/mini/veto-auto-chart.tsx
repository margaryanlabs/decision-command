import { useEffect,useId,useMemo,useRef,useState } from "react";
import { Activity, ArrowLeft, ArrowRight, BrainCircuit, ChevronDown, Clock3, Eye,
 Download, Radio, RefreshCw, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { AUTO_CHART_SYMBOLS,AUTO_CHART_INTERVALS,analyzeAutoChart,type ChartInterval,type VerifiedChartBar,
 type TechnicalReadout } from "@/domain/veto-auto-chart-analysis";
import { getVetoAutoChart,type AutoChartResponse } from "./veto-auto-chart.functions";
import { explainVetoChart } from "@/domain/veto-chart-explainer";
import { selectChartReplayCutoff } from "@/domain/veto-chart-replay";
import { chartCandleIndexAt } from "@/domain/veto-chart-hit-test";
import { createVetoCandleEvidenceCsv } from "@/domain/veto-chart-evidence-export";
import type { VetoChartAiHandoff } from "@/domain/veto-chart-ai-handoff";
import { VetoAutoChartEvidence } from "./veto-auto-chart-evidence";
import { VetoEngineReadOnly } from "./veto-engine-readonly";
import { usePublicEvidenceClock } from "./use-public-evidence-clock";
import "./veto-auto-chart.css";

type Overlay="EMA"|"ZONES"|"FIB"|"TREND"|"RSI";
type Load={key:string;data:AutoChartResponse|null;status:"LOADING"|"READY"|"UNAVAILABLE";refreshing:boolean};
const tools:Overlay[]=["EMA","ZONES","FIB","TREND","RSI"];
const t=(ru:boolean,a:string,b:string)=>ru?a:b;
const fmt=(n:number)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:n<1?6:n<100?4:2}).format(n);
const when=(at:number,interval:ChartInterval,ru:boolean)=>new Date(at).toLocaleString(ru?"ru-RU":"en-GB",{
 timeZone:"UTC",month:"short",day:"2-digit",hour:interval==="1d"?undefined:"2-digit",
 minute:interval==="1d"?undefined:"2-digit",
});
function ChartCanvas({data,analysis,visible,offset,active,ru}:{
 data:AutoChartResponse;analysis:TechnicalReadout;visible:VerifiedChartBar[];offset:number;active:Overlay[];ru:boolean;
}) {
 const uid=useId().replaceAll(":","");
 const viewport=useRef<HTMLDivElement|null>(null);
 const [selectedAt,setSelectedAt]=useState<number|null>(null);
 const [scrubMode,setScrubMode]=useState(false);
 const activePointer=useRef<number|null>(null);
 const selectedIndex=visible.findIndex(b=>b.at===selectedAt);
 const inspected=selectedIndex>=0?visible[selectedIndex]??null:null;
 const inspectStep=(direction:-1|1)=>{
  const next=selectedIndex<0?visible.length-1:
   Math.max(0,Math.min(visible.length-1,selectedIndex+direction));
  const bar=visible[next];
  if(bar)setSelectedAt(bar.at);
 };
 useEffect(()=>{
   const el=viewport.current;
   if(el)el.scrollLeft=el.scrollWidth-el.clientWidth;
 },[data.symbol,data.interval,offset]);
 useEffect(()=>{
  const el=viewport.current;
  const svg=el?.querySelector("svg");
  if(!el||!svg||selectedIndex<0)return;
  const width=svg.getBoundingClientRect().width;
  if(!width)return;
  const point=(45+(selectedIndex+.5)*814/visible.length)/960*width;
  const margin=Math.min(90,el.clientWidth*.2);
  if(point<el.scrollLeft+margin)el.scrollLeft=Math.max(0,point-margin);
  else if(point>el.scrollLeft+el.clientWidth-margin)
   el.scrollLeft=point-el.clientWidth+margin;
 },[selectedIndex,visible.length,data.symbol,data.interval,offset]);
 const read=analysis,values=visible.flatMap(b=>[b.high,b.low]);
 const baseLo=Math.min(...values),baseHi=Math.max(...values);
 const pad=Math.max((baseHi-baseLo)*.16,baseHi*.0025);
 const low=baseLo-pad,high=baseHi+pad;
 const x=(i:number)=>45+(i+.5)*814/visible.length;
 const y=(n:number)=>33+(high-n)/(high-low)*295;
 // The selected historical window MUST NOT use pivots/EMA/Fibonacci from
 // any bar after its end. analysis ends at exactly that observed candle.
 const first=analysis.count-visible.length;
 const width=Math.max(2.5,Math.min(12,814/visible.length*.68));
 const shown=(name:Overlay)=>active.includes(name);
 const curve=(series:(number|null)[])=>{
  let d="",started=false;
  for(let i=0;i<visible.length;i++){
   const v=series[first+i];
   if(v==null||!Number.isFinite(v)){started=false;continue;}
   d+=(started?"L":"M")+x(i).toFixed(2)+" "+y(v).toFixed(2)+" ";started=true;
  }return d;
 };
 const grid=[0,1,2,3,4].map(i=>({price:low+(high-low)*i/4,pos:y(low+(high-low)*i/4)}));
 const volumeMax=Math.max(1,...visible.map(c=>c.volume));
 const last=visible.at(-1)!;
 // Scrubbing is opt-in. Outside of this mode, horizontal swipes keep scrolling
 // the chart. Touch positions use the same screen->SVG transform as taps.
 const inspectPointer=(svg:SVGSVGElement,clientX:number,clientY:number)=>{
  const matrix=svg.getScreenCTM();
  if(!matrix||!visible.length)return;
  try{
   const point=svg.createSVGPoint();
   point.x=clientX;point.y=clientY;
   const {x:px,y:py}=point.matrixTransform(matrix.inverse());
   const index=chartCandleIndexAt(px,py,visible.length);
   if(index===null)return;
   const bar=visible[index];
   if(bar)setSelectedAt(previous=>previous===bar.at?previous:bar.at);
  }catch{
   // A noninvertible transform or an unmounted SVG is never candle evidence.
  }
 };
 return <div className="vc-chart__interactive"><div className="vc-chart__viewport" ref={viewport} tabIndex={0}
  onKeyDown={event=>{
   if(event.key==="ArrowLeft"||event.key==="ArrowRight"){
    event.preventDefault();
    inspectStep(event.key==="ArrowLeft"?-1:1);
   }else if(event.key==="Home"){
    event.preventDefault();setSelectedAt(visible[0]?.at??null);
   }else if(event.key==="End"){
    event.preventDefault();setSelectedAt(visible.at(-1)?.at??null);
   }
  }}
  aria-label={t(ru,"График: касание или стрелки влево/вправо выбирают свечу, Home и End переходят к краям",
    "Chart: tap or use left/right arrows to select a candle; Home and End jump to the edges")}>
  <svg viewBox="0 0 960 468" preserveAspectRatio="xMidYMid meet" role="img"
   style={{touchAction:scrubMode?"none":"auto"}}
   onPointerDown={event=>{
    if(!scrubMode||!event.isPrimary)return;
    activePointer.current=event.pointerId;
    inspectPointer(event.currentTarget,event.clientX,event.clientY);
    try{event.currentTarget.setPointerCapture(event.pointerId);}catch{/* capture optional */}
   }}
   onPointerMove={event=>{
    if(!scrubMode||activePointer.current!==event.pointerId)return;
    inspectPointer(event.currentTarget,event.clientX,event.clientY);
   }}
   onPointerUp={event=>{
    if(activePointer.current===event.pointerId)activePointer.current=null;
   }}
   onPointerCancel={event=>{
    if(activePointer.current===event.pointerId)activePointer.current=null;
   }}
   onClick={event=>{
    // getBoundingClientRect does not account for viewBox letterboxing,
    // scroll offsets or SVG transforms. Map the tap to real SVG coordinates.
    const svg=event.currentTarget;
    const matrix=svg.getScreenCTM();
    if(!matrix||!visible.length)return;
    const point=svg.createSVGPoint();
    point.x=event.clientX;
    point.y=event.clientY;
    const {x:px,y:py}=point.matrixTransform(matrix.inverse());
    const index=chartCandleIndexAt(px,py,visible.length);
    if(index===null)return;
    const bar=visible[index];
    if(bar)setSelectedAt(bar.at);
   }}
   aria-label={t(ru,"Проверенные свечи Hyperliquid. Коснись свечи для OHLC и объёма.",
     "Verified Hyperliquid candles. Tap a candle to inspect OHLC and volume.")}>
   <defs><clipPath id={uid+"plot"}><rect x="42" y="22" width="829" height="315"/></clipPath></defs>
   <rect x="0" y="0" width="960" height="468" fill="#101216"/>
   {grid.map((p,i)=><g key={i}><line x1="42" x2="869" y1={p.pos} y2={p.pos}
     stroke="#fff" strokeOpacity=".09" strokeDasharray="3 6"/>
     <text x="878" y={p.pos+4} fontSize="12" fill="#a4a9b3">{fmt(p.price)}</text></g>)}
   <g clipPath={"url(#"+uid+"plot)"}>
    {shown("ZONES")&&read.bands.map((band,i)=><g key={band.kind+i}>
      <rect x="42" y={y(band.upper)} width="825" height={Math.max(1,y(band.lower)-y(band.upper))}
       fill={band.kind==="support"?"#56c9a9":"#f18a79"} opacity=".13"/>
      <line x1="42" x2="869" y1={y(band.price)} y2={y(band.price)} strokeWidth="1.8"
       stroke={band.kind==="support"?"#62d9b6":"#fda18d"} strokeDasharray="7 5"/>
     </g>)}
    {shown("FIB")&&read.fibonacci?.levels.map(level=><line key={level.ratio} x1="42" x2="869"
      y1={y(level.price)} y2={y(level.price)} stroke="#bcadff" strokeOpacity=".6" strokeDasharray="3 7"/>)}
    {visible.map((bar,i)=>{
      const up=bar.close>=bar.open;
      return <g key={bar.at} stroke={up?"#67d9b4":"#ed887c"}>
        <line x1={x(i)} x2={x(i)} y1={y(bar.high)} y2={y(bar.low)} strokeWidth="1.6"/>
        <rect x={x(i)-width/2} y={y(Math.max(bar.open,bar.close))} width={width}
          height={Math.max(1.9,Math.abs(y(bar.open)-y(bar.close)))} rx="1" strokeWidth=".5"
          fill={up?"#67d9b4":"#ed887c"}/>
      </g>;
    })}
    {shown("EMA")?<><path d={curve(read.ema20)} fill="none" stroke="#f4bd7b" strokeWidth="2.6"/>
      <path d={curve(read.ema50)} fill="none" stroke="#7fb8ed" strokeWidth="2.2"/></>:null}
    {shown("TREND")&&read.lines.map((line,i)=>{
      const slope=(line.endPrice-line.startPrice)/(line.endIndex-line.startIndex);
      return <line key={i} x1={x(0)} x2={x(visible.length-1)}
       y1={y(line.startPrice+(first-line.startIndex)*slope)}
       y2={y(line.startPrice+(first+visible.length-1-line.startIndex)*slope)}
       stroke={line.kind==="support"?"#8be3ca":"#f3b2a2"} strokeWidth="2"
       strokeDasharray="6 6"/>;
    })}
    <line x1="42" x2="869" y1={y(last.close)} y2={y(last.close)} stroke="#dce0e8"
      strokeOpacity=".5" strokeDasharray="2 5"/>
    {inspected&&selectedIndex>=0?<g aria-hidden="true">
      <rect x={x(selectedIndex)-width*1.5} y="23" width={width*3}
        height="312" rx="3" fill="#eab9a9" fillOpacity=".09"/>
      <line x1={x(selectedIndex)} x2={x(selectedIndex)} y1="22" y2="338"
        stroke="#e9ae9b" strokeWidth="1.3" strokeDasharray="3 5"/>
      <circle cx={x(selectedIndex)} cy={y(inspected.close)} r="5"
        fill="#f2baaa" stroke="#14151a" strokeWidth="2"/>
    </g>:null}
   </g>
   {shown("ZONES")&&read.bands.filter(b=>y(b.price)>30&&y(b.price)<331).map((b,i)=>
    <text key={i} x="51" y={y(b.price)-7} fill={b.kind==="support"?"#89edd3":"#ffb8a8"}
      fontSize="11">{b.kind==="support"?"SUPPORT":"RESISTANCE"} · {b.touches}x</text>)}
   {shown("FIB")&&read.fibonacci?.levels.filter(b=>y(b.price)>31&&y(b.price)<330).map((b,i)=>
    <text key={i} x="770" y={y(b.price)-4} fill="#c6b9ff" fontSize="10">FIB {b.ratio}</text>)}
   <text x="46" y="17" fill="#b5b9c2" fontSize="11">HYPERLIQUID · CLOSED CANDLES</text>
   <text x="865" y="17" fill="#eeeef4" fontSize="11" textAnchor="end">{fmt(read.latest)} USDT</text>
   {visible.map((bar,i)=><rect key={bar.at} x={x(i)-width/2}
     y={380-bar.volume/volumeMax*28} width={width} height={bar.volume/volumeMax*28}
     fill={bar.close>=bar.open?"#438a78":"#a26564"} opacity=".75"/>)}
   <text x="44" y="394" fill="#9297a2" fontSize="10">VOLUME</text>
   {shown("RSI")&&read.rsi14!==null?<g>
    <rect x="44" y="405" width="822" height="30" rx="7" fill="#24242d"/>
    {[30,70].map(n=><line key={n} x1={44+n/100*822} x2={44+n/100*822}
      y1="405" y2="435" stroke="#a88af0" strokeDasharray="2 3"/>)}
    <line x1={44+read.rsi14/100*822} x2={44+read.rsi14/100*822}
      y1="404" y2="436" stroke="#c5a9ff" strokeWidth="3"/>
    <text x="44" y="449" fontSize="11" fill="#d2c2fa">RSI14 · {fmt(read.rsi14)} / 30–70</text>
   </g>:null}
   {visible.map((bar,i)=>i%Math.max(1,Math.floor(visible.length/5))===0?
     <text key={bar.at} x={x(i)} y="464" fill="#a2a6b0" textAnchor="middle" fontSize="10">
       {when(bar.at,data.interval,ru)}</text>:null)}
  </svg>
  </div>
  <div className="vc-chart__inspector" aria-live="polite">
    <div className="vc-chart__inspector-head">
      <div><strong>{inspected?t(ru,"Выбранная свеча","Selected candle"):t(ru,"Инспектор свечей","Candle inspector")}</strong>
       <small>{inspected?when(inspected.at,data.interval,ru)+" UTC":
        t(ru,"Коснись свечи или нажми стрелку — только исторические данные",
          "Tap a candle or use the arrows — historical data only")}</small></div>
      <div className="vc-chart__inspector-nav">
       <button type="button" disabled={selectedIndex===0}
        onClick={()=>inspectStep(-1)} aria-label={t(ru,"Предыдущая свеча","Previous candle")}><ArrowLeft size={16}/></button>
       <button type="button" disabled={selectedIndex===visible.length-1}
        onClick={()=>inspectStep(1)} aria-label={t(ru,"Следующая свеча","Next candle")}><ArrowRight size={16}/></button>
      </div>
    </div>
    <div className="vc-chart__inspect-actions" role="group" aria-label={t(ru,"Управление инспектором свечей","Candle inspector controls")}>
      <button type="button" className="vc-chart__scrub-toggle" aria-pressed={scrubMode}
        onClick={()=>{activePointer.current=null;setScrubMode(value=>!value);}}>
        {scrubMode?t(ru,"Режим: изучение","Mode: inspect"):t(ru,"Режим: прокрутка","Mode: scroll")}
      </button>
      <button type="button" className="vc-chart__latest-candle"
        onClick={()=>setSelectedAt(last.at)}
        disabled={selectedAt===last.at}
        aria-label={t(ru,"Выбрать последнюю закрытую свечу","Select latest completed candle")}>
        {t(ru,"Последняя свеча","Latest candle")}<ArrowRight size={15}/>
      </button>
    </div>
    <p className="vc-chart__inspect-hint">{scrubMode?
      t(ru,"Веди пальцем по свечам. Чтобы листать график, верни режим прокрутки.",
        "Drag across candles to inspect. Switch back to scroll mode to pan the chart."):
      t(ru,"Листай график горизонтально. Коснись свечи или включи режим изучения.",
        "Swipe to scroll. Tap a candle or turn on inspect mode to scrub.")}</p>
    {inspected?<div className="vc-chart__inspector-values">
      <span><small>OPEN</small><b>{fmt(inspected.open)}</b></span>
      <span><small>HIGH</small><b>{fmt(inspected.high)}</b></span>
      <span><small>LOW</small><b>{fmt(inspected.low)}</b></span>
      <span><small>CLOSE</small><b>{fmt(inspected.close)}</b></span>
      <span><small>VOL</small><b>{fmt(inspected.volume)}</b></span>
    </div>:null}
  </div>
 </div>;
}
function Interpretation({a,ru}:{a:TechnicalReadout;ru:boolean}){
 const direction=a.trend==="UP"?t(ru,"Восходящий EMA-тренд","EMA uptrend"):a.trend==="DOWN"?
   t(ru,"Нисходящий EMA-тренд","EMA downtrend"):t(ru,"Неопределённая структура","Inconclusive structure");
 const nearest=[...a.bands].sort((x,y)=>Math.abs(x.price-a.latest)-Math.abs(y.price-a.latest))[0];
 return <div className="vc-chart__analysis"><div className="vc-chart__analysis-head">
   <BrainCircuit size={20}/><span>VETO AUTO ANALYSIS<small>DETERMINISTIC · VERIFIED BARS</small></span></div>
   <p><b>{direction}.</b> {a.rsi14==null?"":t(ru,
    "RSI14 = "+fmt(a.rsi14)+". "+(a.rsi14>=70?"Зона перекупленности.":a.rsi14<=30?"Зона перепроданности.":"Нет экстремального RSI."),
    "RSI14 = "+fmt(a.rsi14)+". "+(a.rsi14>=70?"Overbought zone.":a.rsi14<=30?"Oversold zone.":"No extreme RSI."))}</p>
   <p>{nearest?t(ru,
    "Ближайшая зона: "+(nearest.kind==="support"?"поддержка ":"сопротивление ")+fmt(nearest.price)+", подтверждённых касаний: "+nearest.touches+".",
    "Closest "+nearest.kind+" zone: "+fmt(nearest.price)+" with "+nearest.touches+" pivot touches."):
    t(ru,"Подтверждённые зоны в этом окне не найдены.","No repeatable confirmed zones in this window.")}</p>
   <p>{t(ru,"Фибоначчи: фактические экстремумы последних 55 свечей. Линии не являются прогнозом.",
     "Fibonacci: observed 55-bar extremes. These lines are not forecasts.")}</p>
   <div className="vc-chart__disclosure"><ShieldCheck size={15}/>{t(ru,
    "Это математические правила, не LLM-прогноз и не разрешение торговать. Разметка может ошибаться.",
    "These are deterministic methods, not an LLM forecast or trading authorization. Technical interpretations can fail.")}</div>
  </div>;
}
/** In-chart Q&A never calls the original decision engine or a generative model. */
function ChartQuestions({analysis,symbol,interval,ru}:{
 analysis:TechnicalReadout;symbol:string;interval:ChartInterval;ru:boolean;
}){
 const [draft,setDraft]=useState("");
 const [question,setQuestion]=useState("");
 const suggestions=[
  t(ru,"Где поддержка и сопротивление?","Where are support and resistance?"),
  t(ru,"Что показывает тренд EMA?","What does the EMA trend show?"),
  t(ru,"Объясни RSI и ATR","Explain RSI and ATR"),
  t(ru,"Откуда линии Fibonacci?","Where do Fibonacci lines come from?"),
 ];
 const answer=useMemo(()=>question?explainVetoChart(question,analysis,{symbol,interval},ru):null,
  [question,analysis,symbol,interval,ru]);
 const ask=(q:string)=>{setQuestion(q.slice(0,300));setDraft("");};
 return <section className="vc-chart__questions" aria-label={t(ru,"Объяснения VETO по графику","VETO chart explanations")}>
   <div className="vc-chart__questions-head"><BrainCircuit size={19}/>
     <div><strong>{t(ru,"Спроси VETO о графике","Ask VETO about this chart")}</strong>
       <small>{t(ru,"ОТВЕТЫ ПО ПРОВЕРЕННЫМ СВЕЧАМ · НЕ ТОРГОВЫЙ ДВИЖОК","VERIFIED BAR EXPLANATIONS · NOT TRADE ENGINE")}</small></div>
   </div>
   <div className="vc-chart__question-options">
     {suggestions.map(q=><button key={q} type="button" onClick={()=>ask(q)}>{q}</button>)}
   </div>
   <form className="vc-chart__question-form" onSubmit={e=>{e.preventDefault();if(draft.trim())ask(draft.trim());}}>
      <input value={draft} maxLength={300} onChange={e=>setDraft(e.currentTarget.value)}
        placeholder={t(ru,"Спроси об уровнях, индикаторах, источнике…","Ask about levels, indicators, sources…")}
        aria-label={t(ru,"Вопрос по графику","Chart question")}/>
      <button type="submit" disabled={!draft.trim()} aria-label={t(ru,"Получить объяснение","Get explanation")}><ArrowRight size={18}/></button>
   </form>
   {answer?<div className="vc-chart__answer" role="status">
      <p>{answer.answer}</p>
      <small>{t(ru,"Основание: ","Evidence: ")}{answer.evidence.join(" · ")}</small>
   </div>:null}
 </section>;
}

export function VetoAutoChart({ru,initialSymbol="BTC",selectionRevision=0,active=true,onAskAI,onOpenLive,onSymbolChange}:{
 ru:boolean;initialSymbol?:string;selectionRevision?:number;
 active?:boolean;onAskAI?:(symbol:string,handoff?:VetoChartAiHandoff)=>void;onOpenLive?:(symbol:string)=>void;onSymbolChange?:(symbol:string)=>void;
}){
 const [symbol,setSymbol]=useState(()=>AUTO_CHART_SYMBOLS.some(a=>a===initialSymbol)?initialSymbol:"BTC");
 const [interval,setInterval]=useState<ChartInterval>("1h");
 const [selected,setSelected]=useState<Overlay[]>(["EMA","ZONES","FIB","TREND","RSI"]);
 const [replayAt,setReplayAt]=useState<number|null>(null);
 const [cycle,setCycle]=useState(0);
 const [load,setLoad]=useState<Load>({key:"",data:null,status:"LOADING",refreshing:false});
 const [exportError,setExportError]=useState(false);
 const evidenceRef=useRef<HTMLDivElement|null>(null);
 const sourceNow=usePublicEvidenceClock(active);
 const previousSelection=useRef({symbol:initialSymbol,revision:selectionRevision});
 const key=symbol+"/"+interval;
 // Preserve chart controls when navigating between Mini App tabs, but honor a
 // NEW asset chosen through the LIVE -> Chart shortcut.
 useEffect(()=>{
  if(previousSelection.current.symbol===initialSymbol&&
     previousSelection.current.revision===selectionRevision)return;
  previousSelection.current={symbol:initialSymbol,revision:selectionRevision};
  if(AUTO_CHART_SYMBOLS.some(s=>s===initialSymbol)){
   setSymbol(initialSymbol);
   setReplayAt(null);
  }
 },[initialSymbol,selectionRevision]);
 useEffect(()=>{
  if(!active)return;
  let cancelled=false;
  let inFlight=false;
  const refresh=async()=>{
   // Do not poll when Telegram is backgrounded, or overlap requests that can
   // finish out of order. Resume immediately on visibility/focus.
   if(cancelled||inFlight||document.visibilityState==="hidden")return;
   inFlight=true;
   const started=Date.now();
   setLoad(prev=>{
    const fresh=prev.key===key&&prev.data&&prev.data.expiresAt>started?prev.data:null;
    return {key,data:fresh,status:fresh?"READY":"LOADING",refreshing:true};
   });
   try{
    const response=await getVetoAutoChart({data:{symbol,interval}});
    if(cancelled)return;
    const now=Date.now();
    setLoad(prev=>{
     // A transient upstream error must not blank a STILL-FRESH verified chart.
     // Expired data is never rendered, labeled LIVE, or carried as a fallback.
     const verified=response&&response.symbol===symbol&&response.interval===interval&&
      response.expiresAt>now?response:null;
     const fallback=prev.key===key&&prev.data&&prev.data.expiresAt>now?prev.data:null;
     const data=verified??fallback;
     return {key,data,status:data?"READY":"UNAVAILABLE",refreshing:false};
    });
   }catch{
    if(!cancelled)setLoad(prev=>{
     const data=prev.key===key&&prev.data&&prev.data.expiresAt>Date.now()?prev.data:null;
     return {key,data,status:data?"READY":"UNAVAILABLE",refreshing:false};
    });
   }finally{inFlight=false;}
  };
  void refresh();
  const timer=window.setInterval(()=>void refresh(),35_000);
  const onForeground=()=>{if(document.visibilityState==="visible")void refresh();};
  document.addEventListener("visibilitychange",onForeground);
  window.addEventListener("focus",onForeground);
  return ()=>{
   cancelled=true;
   window.clearInterval(timer);
   document.removeEventListener("visibilitychange",onForeground);
   window.removeEventListener("focus",onForeground);
  };
 },[symbol,interval,key,cycle,active]);
 const data=load.key===key&&load.status==="READY"&&load.data&&load.data.expiresAt>sourceNow?load.data:null;
 const refreshing=load.key===key&&load.refreshing;
 const expired=load.key===key&&load.data!==null&&load.data.expiresAt<=sourceNow;
 const loading=load.key!==key||(load.status==="LOADING"&&refreshing);
 const maxOffset=Math.max(0,(data?.bars.length??0)-55);
 // An absolute candle timestamp keeps replay fixed even as new bars arrive.
 const replay=useMemo(()=>selectChartReplayCutoff(data?.bars??[],replayAt),[data,replayAt]);
 const offset=replay.offset;
 const cappedOffset=Math.min(offset,maxOffset);
 const end=data&&!replay.missing?data.bars.length-cappedOffset:0;
 // Point-in-time reconstruction: all calculations are based exclusively on
 // candles at or before the user's selected historical end timestamp.
 const analysis=useMemo(()=>data&&!replay.missing?analyzeAutoChart(data.bars.slice(0,end)):null,[data,end,replay.missing]);
 const visible=useMemo(()=>data&&!replay.missing?data.bars.slice(Math.max(0,end-64),end):[],[data,end,replay.missing]);
 const toggle=(name:Overlay)=>setSelected(a=>a.includes(name)?a.filter(x=>x!==name):[...a,name]);
 const downloadEvidence=()=>{
  if(!data||!analysis)return;
  const file=createVetoCandleEvidenceCsv(data,Date.now(),
    replayAt!==null?analysis.at:undefined);
  if(!file){setExportError(true);return;}
  setExportError(false);
  const blob=new Blob(["\uFEFF",file.csv],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);
  const anchor=document.createElement("a");
  anchor.href=url;anchor.download=file.filename;anchor.hidden=true;
  document.body.append(anchor);anchor.click();anchor.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1_000);
 };
 return <section className="vc-chart" aria-label="VETO AUTO CHART" aria-busy={refreshing}>
   <header className="vc-chart__hero"><span className="vc-chart__kicker"><Radio size={14}/> VETO / AUTO CHART</span>
    <h1>{t(ru,"Рынок. Понятно.","Market. Explained.")}</h1>
    <p>{t(ru,"Реальные свечи · уровни · тренд · Fibonacci · RSI. VETO автоматически объясняет график.",
      "Real candles · zones · trend · Fibonacci · RSI. VETO computes and explains the chart.")}</p>
    {onAskAI||onOpenLive?<div className="vc-chart__hero-actions">
      {onOpenLive?<button className="vc-chart__open-live" type="button" onClick={()=>onOpenLive(symbol)}>
        <Activity size={17}/>{t(ru,"LIVE · "+symbol,"LIVE · "+symbol)}<ArrowRight size={16}/>
      </button>:null}
      {onAskAI?<button className="vc-chart__ask-core" type="button" onClick={()=>
        onAskAI(symbol,data&&analysis?{
          symbol,interval,source:"HYPERLIQUID_PUBLIC_CLOSED",
          computedAt:data.computedAt,expiresAt:data.expiresAt,analysis,
        }:undefined)}>
        <BrainCircuit size={17}/>{t(ru,"Объяснить в VETO AI","Explain in VETO AI")}<ArrowRight size={16}/>
      </button>:null}
    </div>:null}
   </header>
   <div className="vc-chart__market"><label>{t(ru,"Актив","Asset")}
    <select value={symbol} onChange={e=>{const next=e.currentTarget.value;if(!AUTO_CHART_SYMBOLS.some(s=>s===next))return;setSymbol(next);setReplayAt(null);onSymbolChange?.(next);}}>
     {AUTO_CHART_SYMBOLS.map(v=><option value={v} key={v}>{v}/USDT</option>)}</select><ChevronDown size={15}/></label>
    <button type="button" className={refreshing?"vc-chart__refreshing":""} disabled={refreshing} aria-label={t(ru,"Обновить","Refresh")} onClick={()=>setCycle(x=>x+1)}><RefreshCw size={19}/></button>
   </div>
   <div className="vc-chart__interval" role="group" aria-label={t(ru,"Таймфрейм","Timeframe")}>
    {AUTO_CHART_INTERVALS.map(tf=><button key={tf} type="button" aria-pressed={tf===interval}
      onClick={()=>{setInterval(tf);setReplayAt(null);}}>{tf.toUpperCase()}</button>)}
   </div>
   <div className="vc-chart__tools"><div><SlidersHorizontal size={15}/> {t(ru,"Автоматические инструменты","Auto overlays")}</div>
    <nav aria-label={t(ru,"Графические инструменты","Chart overlays")}>
     {tools.map(name=><button type="button" key={name} aria-pressed={selected.includes(name)}
       onClick={()=>toggle(name)}>{name==="ZONES"?t(ru,"Зоны","Zones"):
         name==="TREND"?t(ru,"Тренд","Trend"):name==="FIB"?"Fibonacci":name}</button>)}
    </nav>
    <button type="button" className="vc-chart__why-lines" disabled={!data || !analysis}
      onClick={() => evidenceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
      <ShieldCheck size={15}/>{t(ru,"Почему VETO нарисовал эти линии?","Why did VETO draw these lines?")}
      <ArrowRight size={15}/>
    </button>
   </div>
   {refreshing&&data?<div className="vc-chart__fetch-state" role="status">{t(ru,"Проверяем новые закрытые свечи…","Checking new closed candles…")}</div>:null}
   {data&&analysis?<><div className="vc-chart__source"><span><i/> HYPERLIQUID / CLOSED
       {cappedOffset>0? <b className="vc-chart__replay-badge">{t(ru,"ИСТОРИЯ · БЕЗ БУДУЩИХ СВЕЧЕЙ","HISTORICAL · NO FUTURE BARS")}</b>:null}
     </span>
     <span><Clock3 size={13}/> {when(analysis.at,interval,ru)} UTC</span>
     <button type="button" className="vc-chart__export" onClick={downloadEvidence}
       aria-label={t(ru,"Скачать проверенные свечи CSV","Download verified candle CSV")}>
       <Download size={15}/> {t(ru,"CSV доказательства","Evidence CSV")}
     </button></div>
    {exportError?<p className="vc-chart__export-error" role="alert">{t(ru,
      "Экспорт заблокирован: источник устарел или история не подтверждена. Обнови свечи.",
      "Export blocked: source expired or history unverified. Refresh candles.")}</p>:null}
    {visible.length>0?<ChartCanvas key={key} data={data} analysis={analysis} visible={visible} offset={cappedOffset} active={selected} ru={ru}/>:null}
    <div className="vc-chart__history"><button type="button" disabled={cappedOffset>=maxOffset}
      onClick={()=>{const next=Math.min(maxOffset,cappedOffset+23);setReplayAt(data!.bars[data!.bars.length-1-next]!.at);}}><ArrowLeft size={15}/>{t(ru,"Назад","Older")}</button>
      <span>{replayAt!==null?t(ru,"История: закреплённое время","Replay: fixed timestamp"):t(ru,"Последние свечи","Latest bars")}</span>
      <button type="button" disabled={cappedOffset===0} onClick={()=>{const next=Math.max(0,cappedOffset-23);setReplayAt(next?data!.bars[data!.bars.length-1-next]!.at:null);}}>
       {t(ru,"Вперёд","Newer")}<ArrowRight size={15}/></button></div>
    <div className="vc-chart__metrics">
      <div><span>EMA 20 / 50</span><strong>{analysis.ema20.at(-1)==null?"—":fmt(analysis.ema20.at(-1)!)} / {analysis.ema50.at(-1)==null?"—":fmt(analysis.ema50.at(-1)!)}</strong></div>
      <div><span>RSI 14</span><strong>{analysis.rsi14===null?"—":fmt(analysis.rsi14)}</strong></div>
      <div><span>ATR 14</span><strong>{analysis.atr14===null?"—":fmt(analysis.atr14)}</strong></div>
      <div><span>{t(ru,"Свечей","Candles")}</span><strong>{analysis.count}</strong></div>
    </div>
    <div ref={evidenceRef} className="vc-chart__proof-anchor" id="veto-chart-proof">
      <VetoAutoChartEvidence key={key+"/"+analysis.at} analysis={analysis} interval={interval} ru={ru}/>
    </div>
    <Interpretation a={analysis} ru={ru}/>
    <ChartQuestions key={key} analysis={analysis} symbol={symbol} interval={interval} ru={ru}/>
   </>:replay.missing&&data?<div className="vc-chart__empty" role="status"><Activity size={27}/>
     <strong>{t(ru,"Историческая свеча больше не доступна","Historical candle no longer available")}</strong>
     <p>{t(ru,"Источник больше не отдаёт выбранный момент. VETO не подменяет его более новыми свечами.",
       "The source no longer includes this cutoff. VETO will not replace it with newer candles.")}</p>
     <button type="button" className="vc-chart__back-live" onClick={()=>setReplayAt(null)}>
       {t(ru,"Вернуться к последним свечам","Return to latest bars")}</button>
   </div>:<div className="vc-chart__empty" role="status"><Activity size={27}/>
      <strong>{expired?t(ru,"Наблюдения устарели","Observations expired"):
        loading?t(ru,"Загружаем реальные свечи","Loading verified candles"):
        t(ru,"Нет достоверных свечей","No verified candles")}</strong>
      <p>{expired?t(ru,"Срок подтверждения свечей истёк. Обнови источник, чтобы продолжить анализ.",
        "Verified candle evidence expired. Refresh the source to resume analysis."):
        t(ru,"Пропущенные или старые данные не дорисовываются. Попробуй другой таймфрейм.",
         "Missing or stale observations are never invented. Try another timeframe.")}</p>
      {!loading?<button type="button" className="vc-chart__back-live"
        disabled={refreshing} onClick={()=>setCycle(x=>x+1)}>
        <RefreshCw size={16}/>{refreshing?t(ru,"Проверяем…","Checking…"):t(ru,"Повторить проверку","Retry verified data")}
      </button>:null}
    </div>}
   <VetoEngineReadOnly ru={ru} symbol={symbol} active={active}/>
   <footer className="vc-chart__footer"><Eye size={15}/>{t(ru,
    "Обновление каждые ~35 с. Анализ только закрытых свечей, не поток тиков, не финансовый совет и не торговый сигнал.",
    "Refreshed about every 35s. Completed-bar research only; not a tick feed, financial advice or trade signal.")}</footer>
  </section>;
}
