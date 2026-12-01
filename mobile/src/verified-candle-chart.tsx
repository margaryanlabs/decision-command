import {useState} from "react";
import {readScenario} from "./shared/veto-ai-research-visuals.ts";
import {verifiedCandles,type Reply,type Asset} from "./shared/veto-ai-dialogue.ts";
export function VerifiedCandleChart({reply,asset,ru,archived}:{reply:Reply;asset:Asset;ru:boolean;archived:boolean}){
 const [count,setCount]=useState<24|64>(64);
 const [showLevels,setShowLevels]=useState(true);
 const chart=verifiedCandles(reply);
 if(!chart)return null;
 const scenario=readScenario(reply.evidence.find(e=>e.tool==="challenge")?.payload,reply.evidence.find(e=>e.tool==="market")?.payload,asset);
 const bars=chart.bars.slice(-count),low=Math.min(...bars.map(b=>b.low)),high=Math.max(...bars.map(b=>b.high));
 const pad=Math.max((high-low)*.06,high*.00001),min=low-pad,max=high+pad;
 const w=640,h=280,left=12,right=84,top=12,priceH=184,volumeH=38,plotW=w-left-right;
 const step=plotW/bars.length,x=(i:number)=>left+(i+.5)*step,y=(p:number)=>top+(max-p)/(max-min)*priceH;
 const maxVolume=Math.max(...bars.map(b=>b.volume)),base=top+priceH+volumeH+12;
 const fmt=(p:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:7}).format(p);
 const tr=(en:string,r:string)=>ru?r:en;
 const last=bars.at(-1);
 if(!last)return null;
 return <figure className="vai-candle-chart">
  <figcaption><div><strong>{asset} · Binance.US Spot · 1h</strong><small>{archived||chart.stale?tr("Historical snapshot","Исторический срез"):tr("Verified closed candles","Проверенные закрытые свечи")} · {new Date(chart.observedMs).toISOString()}</small></div>
   <div className="vai-candle-controls"><button type="button" aria-pressed={count===24} onClick={()=>setCount(24)}>24H</button><button type="button" aria-pressed={count===64} onClick={()=>setCount(64)}>64H</button>{scenario&&<button type="button" aria-pressed={showLevels} onClick={()=>setShowLevels(v=>!v)}>{tr("Levels","Уровни")}</button>}</div></figcaption>
  <svg viewBox="0 0 640 280" role="img" aria-label={tr("Verified hourly OHLCV candles and volume","Проверенные часовые свечи OHLCV и объём")}>
   {[0,1,2,3,4].map(i=>{const price=max-(max-min)*i/4;return <g key={i}><line x1={left} x2={w-right} y1={y(price)} y2={y(price)} className="vai-candle-grid"/><text x={w-right+6} y={y(price)+4}>{fmt(price)}</text></g>;})}
   {showLevels&&scenario&&[...new Set([scenario.low,scenario.high])].map(p=><line key={p} x1={left} x2={w-right} y1={y(p)} y2={y(p)} className="vai-scenario-line"/>)}
   {bars.map((b,i)=>{const color=b.close>=b.open?"#16a085":"#df5266",bodyTop=y(Math.max(b.open,b.close)),bodyHeight=Math.max(1,Math.abs(y(b.open)-y(b.close))),vol=maxVolume>0?b.volume/maxVolume*volumeH:0;
    return <g key={b.time}><title>{new Date(b.time).toISOString()} · O {fmt(b.open)} H {fmt(b.high)} L {fmt(b.low)} C {fmt(b.close)} V {fmt(b.volume)}</title><line x1={x(i)} x2={x(i)} y1={y(b.high)} y2={y(b.low)} stroke={color}/><rect x={x(i)-step*.32} y={bodyTop} width={step*.64} height={bodyHeight} fill={color}/><rect x={x(i)-step*.32} y={base-vol} width={step*.64} height={vol} fill={color} opacity={.55}/></g>;})}
   <line x1={left} x2={w-right} y1={y(last.close)} y2={y(last.close)} stroke="currentColor" strokeDasharray="3 4" opacity={.55}/>
   {[0,Math.floor((bars.length-1)/2),bars.length-1].map(i=>{const b=bars[i];return b&&<text key={i} x={x(i)} y={h-8} textAnchor={i===0?"start":i===bars.length-1?"end":"middle"}>{new Date(b.time).toISOString().slice(5,16).replace("T"," ")}</text>;})}
  </svg>
  {showLevels&&scenario&&<small>{tr("Scenario range boundaries","Границы диапазона сценариев")}: {fmt(scenario.low)} – {fmt(scenario.high)} USDT · {tr("Not entry levels","Не точки входа")}</small>}
  <div className="vai-candle-footer"><span>{tr("Last closed price","Последнее закрытие")}: <strong>{fmt(last.close)} USDT</strong></span><span>{bars.length} {tr("closed bars · UTC","закрытых свечей · UTC")}</span></div>
  <small>{tr("Evidence","Доказательство")}: <code>{chart.evidenceId}</code> · {tr("Not live quotes or a trade signal","Не текущие котировки и не торговый сигнал")}</small>
 </figure>;
}
