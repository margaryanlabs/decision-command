import {useEffect,useRef,useState,type PointerEvent,type KeyboardEvent} from "react";
import {chartWindowOptions,verifiedChartGeometry,verifiedPriceBounds} from "./verified-chart-layout.mjs";
import {readScenario} from "./shared/veto-ai-research-visuals.ts";
import {verifiedCandles,candleIndexAtFraction,moveCandleSelection,type Reply,type Asset} from "./shared/veto-ai-dialogue.ts";
export function VerifiedCandleChart({reply,asset,ru,archived}:{reply:Reply;asset:Asset;ru:boolean;archived:boolean}){
 const [count,setCount]=useState<24|64>(64);
 const [showLevels,setShowLevels]=useState(true);
 const [selectedTime,setSelectedTime]=useState<number|null>(null);
 const svgRef=useRef<SVGSVGElement|null>(null),[width,setWidth]=useState(640);
 const chart=verifiedCandles(reply),hasChart=Boolean(chart);
 useEffect(()=>{
  const element=svgRef.current;if(!hasChart||!element)return;
  const update=()=>{const next=Math.round(element.getBoundingClientRect().width);if(next>0)setWidth(old=>old===next?old:next)};
  update();
  if(typeof ResizeObserver==="undefined"){window.addEventListener("resize",update);return()=>window.removeEventListener("resize",update)}
  const observer=new ResizeObserver(update);observer.observe(element);return()=>observer.disconnect();
 },[hasChart]);
 if(!chart)return null;
 const scenario=readScenario(reply.evidence.find(e=>e.tool==="challenge")?.payload,reply.evidence.find(e=>e.tool==="market")?.payload,asset);
 const bars=chart.bars.slice(-count),low=Math.min(...bars.map(b=>b.low),...(showLevels&&scenario?[scenario.low]:[])),high=Math.max(...bars.map(b=>b.high),...(showLevels&&scenario?[scenario.high]:[]));
 const bounds=verifiedPriceBounds(low,high),geometry=verifiedChartGeometry(width,bars.length);
 if(!bounds||!geometry)return null;
 const {min,max}=bounds,{w,h,left,right,top,priceH,volumeH,plotW,tickIndices}=geometry;
 const options=chartWindowOptions(chart.bars.length),displayCount=bars.length;
 const step=plotW/bars.length,x=(i:number)=>left+(i+.5)*step,y=(p:number)=>top+(max-p)/(max-min)*priceH;
 const maxVolume=Math.max(...bars.map(b=>b.volume)),base=top+priceH+volumeH+12;
 const fmt=(p:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:7}).format(p);
 const tr=(en:string,r:string)=>ru?r:en;
 const last=bars.at(-1);
 if(!last)return null;
 const selectedIndex=bars.findIndex(b=>b.time===selectedTime),selected=selectedIndex>=0?bars[selectedIndex]:undefined;
 const inspected=selected??last;
 function selectPointer(event:PointerEvent<SVGSVGElement>){
  const matrix=event.currentTarget.getScreenCTM();
  if(!matrix)return;
  const point=event.currentTarget.createSVGPoint();
  point.x=event.clientX;point.y=event.clientY;
  const local=point.matrixTransform(matrix.inverse());
  if(local.y<top||local.y>base)return;
  const index=candleIndexAtFraction((local.x-left)/plotW,bars.length);
  if(index!==null)setSelectedTime(bars[index]?.time??null);
 }
 function move(step:-1|1){setSelectedTime(moveCandleSelection(bars,selected?.time??null,step));}
 function onKey(event:KeyboardEvent<SVGSVGElement>){
  if(event.key==="ArrowLeft"||event.key==="ArrowRight"){event.preventDefault();move(event.key==="ArrowLeft"?-1:1);}
  else if(event.key==="Escape"){event.preventDefault();setSelectedTime(null);}
 }
 return <figure className="vai-candle-chart">
  <figcaption><div><strong>{asset} · Binance.US Spot · 1h</strong><small>{archived||chart.stale?tr("Historical snapshot","Исторический срез"):tr("Verified closed candles","Проверенные закрытые свечи")} · {new Date(chart.observedMs).toISOString()}</small></div>
   <div className="vai-candle-controls">{options.map((n:number)=><button key={n} type="button" aria-pressed={displayCount===n} onClick={()=>{setCount(n===24?24:64);setSelectedTime(null);}}>{n}H</button>)}{scenario&&<button type="button" aria-pressed={showLevels} onClick={()=>setShowLevels(v=>!v)}>{tr("Levels","Уровни")}</button>}</div></figcaption>
  <svg ref={svgRef} viewBox={`0 0 ${w} ${h}`} role="img" tabIndex={0} onPointerDown={selectPointer} onPointerMove={e=>{if(e.pointerType==="mouse")selectPointer(e);}} onKeyDown={onKey} aria-label={tr("Verified hourly candles; select by touch or arrow keys","Проверенные часовые свечи; выбор касанием или стрелками")}>
   {[0,1,2,3,4].map(i=>{const price=max-(max-min)*i/4;return <g key={i}><line x1={left} x2={w-right} y1={y(price)} y2={y(price)} className="vai-candle-grid"/><text x={w-right+6} y={y(price)+4}>{fmt(price)}</text></g>;})}
   {showLevels&&scenario&&[...new Set([scenario.low,scenario.high])].map(p=><line key={p} x1={left} x2={w-right} y1={y(p)} y2={y(p)} className="vai-scenario-line"/>)}
   {bars.map((b,i)=>{const color=b.close>=b.open?"#16a085":"#df5266",bodyTop=y(Math.max(b.open,b.close)),bodyHeight=Math.max(1,Math.abs(y(b.open)-y(b.close))),vol=maxVolume>0?b.volume/maxVolume*volumeH:0;
    return <g key={b.time}><title>{new Date(b.time).toISOString()} · O {fmt(b.open)} H {fmt(b.high)} L {fmt(b.low)} C {fmt(b.close)} V {fmt(b.volume)}</title><line x1={x(i)} x2={x(i)} y1={y(b.high)} y2={y(b.low)} stroke={color}/><rect x={x(i)-step*.32} y={bodyTop} width={step*.64} height={bodyHeight} fill={color}/><rect x={x(i)-step*.32} y={base-vol} width={step*.64} height={vol} fill={color} opacity={.55}/></g>;})}
   {selected&&<g className="vai-candle-crosshair" pointerEvents="none"><line x1={x(selectedIndex)} x2={x(selectedIndex)} y1={top} y2={base}/><line x1={left} x2={w-right} y1={y(selected.close)} y2={y(selected.close)}/><circle cx={x(selectedIndex)} cy={y(selected.close)} r={3}/></g>}
   <line x1={left} x2={w-right} y1={y(last.close)} y2={y(last.close)} stroke="currentColor" strokeDasharray="3 4" opacity={.55}/>
   {tickIndices.map((i:number)=>{const b=bars[i];return b&&<text key={i} x={i===0?left:i===bars.length-1?w-right:x(i)} y={h-8} textAnchor={i===0?"start":i===bars.length-1?"end":"middle"}>{new Date(b.time).toISOString().slice(5,16).replace("T"," ")}</text>;})}
  </svg>
  <section className="vai-candle-inspector" aria-label={tr("Candle inspector","Данные свечи")}>
   <div className="vai-candle-inspector-head"><div><strong>{selected?tr("Selected closed candle","Выбранная закрытая свеча"):tr("Latest closed candle","Последняя закрытая свеча")}</strong><small>{new Date(inspected.time).toISOString().slice(0,16).replace("T"," ")} UTC</small></div><div className="vai-candle-controls"><button type="button" aria-label={tr("Previous candle","Предыдущая свеча")} disabled={(selectedIndex===0)||bars.length<2} onClick={()=>move(-1)}>←</button><button type="button" aria-label={tr("Next candle","Следующая свеча")} disabled={!selected||selectedIndex===bars.length-1} onClick={()=>move(1)}>→</button><button type="button" disabled={!selected} onClick={()=>setSelectedTime(null)}>{tr("Reset","Сброс")}</button></div></div>
   <div className="vai-candle-inspector-grid">{[{label:"O",value:inspected.open},{label:"H",value:inspected.high},{label:"L",value:inspected.low},{label:"C",value:inspected.close},{label:"V",value:inspected.volume}].map(v=><div key={v.label}><small>{v.label}</small><strong>{fmt(v.value)}</strong></div>)}</div>
  </section>
  {showLevels&&scenario&&<small>{tr("Scenario range boundaries","Границы диапазона сценариев")}: {fmt(scenario.low)} – {fmt(scenario.high)} USDT · {tr("Not entry levels","Не точки входа")}</small>}
  <div className="vai-candle-footer"><span>{tr("Last closed price","Последнее закрытие")}: <strong>{fmt(last.close)} USDT</strong></span><span>{bars.length} {tr("closed bars · UTC","закрытых свечей · UTC")}</span></div>
  <details className="vai-chart-source"><summary>{tr("Evidence receipt","Паспорт доказательства")}</summary><code>{chart.evidenceId}</code></details><small>{tr("Not live quotes or a trade signal","Не текущие котировки и не торговый сигнал")}</small>
 </figure>;
}
