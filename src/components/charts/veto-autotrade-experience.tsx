/**
 * VETO Charts / Auto Trade. Native overlay inside the existing V73 chart,
 * not a parallel branded app. The market chart, header, mode and inspector
 * remain mounted while this private experiment opens and closes.
 *
 * Research-only retrospective replay. No live execution, no forward paper
 * track record, no exchange API, no trading guarantees.
 */
import {useCallback,useEffect,useMemo,useState} from "react";
import {
 Activity,ArrowLeft,ArrowRight,ArrowUpRight,BarChart3,Bot,Check,
 CirclePause,Clock3,History,LockKeyhole,Play,RefreshCw,
 ShieldAlert,ShieldCheck,SkipForward,SlidersHorizontal,X,
} from "lucide-react";
import {fetchCandles,type Candle} from "@/data/market/market-intelligence";
import {
 AUTOTRADE_MODES,autotradeDrawdown,autotradePreviewCursor,buildRetrospectiveTrades,
 buildBestCaseRetrospectiveTrades,
 illustrativeAutotradeCandles,validAutotradeBalance,
 type AutotradeFill,type AutotradeRisk,type AutotradeHypothesis,
} from "@/domain/veto-autotrade-private";
import "./veto-autotrade.css";

type Source="loading"|"observed"|"illustrative";
type V74Props={ru:boolean;onClose:()=>void;initialSymbol?:string};
const riskIds:AutotradeRisk[]=["conservative","balanced","aggressive"];
const hypotheses:AutotradeHypothesis[]=["H01","H02","H03","H04"];
const riskLabels={
 conservative:{ru:"Консервативный",en:"Conservative",ruDesc:"Редкие входы · 12% капитала",enDesc:"Less activity · 12% equity"},
 balanced:{ru:"Сбалансированный",en:"Balanced",ruDesc:"Средняя частота · 25% капитала",enDesc:"Medium cadence · 25% equity"},
 aggressive:{ru:"Агрессивный",en:"Aggressive",ruDesc:"Больше сделок · 42% капитала",enDesc:"More trades · 42% equity"},
} as const;
const hypothesisLabels={
 H01:{ru:"Momentum",en:"Momentum",ruDesc:"Направление завершённой свечи",enDesc:"Closed candle direction"},
 H02:{ru:"Mean Reversion",en:"Mean Reversion",ruDesc:"Историческое отклонение от среднего",enDesc:"Historical mean deviation"},
 H03:{ru:"Breakout",en:"Breakout",ruDesc:"Закрытие выше предыдущего",enDesc:"Close above previous bar"},
 H04:{ru:"Volume Pulse",en:"Volume Pulse",ruDesc:"Свечи с записанным объёмом",enDesc:"Bars with recorded volume"},
} as const;
const usd=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const pct=(n:number)=>`${n>=0?"+":""}${n.toFixed(2)}%`;
const utc=(n:number,ru:boolean)=>new Date(n).toLocaleString(ru?"ru-RU":"en-GB",{timeZone:"UTC",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit"});

function ClosedBarChart({bars,trades,selected,onSelect,ru}:{
 bars:readonly Candle[];trades:readonly AutotradeFill[];
 selected:string|null;onSelect:(id:string)=>void;ru:boolean;
}){
 const recent=bars.slice(-68);
 if(recent.length<2)return <div className="v74-at-empty">{ru?"Нет завершённых свечей":"No completed bars"}</div>;
 const w=920,h=315,L=12,R=87,T=18,B=28;
 const min=Math.min(...recent.map(c=>c.low)),max=Math.max(...recent.map(c=>c.high));
 const span=Math.max(max-min,1);
 const lo=min-span*.12,hi=max+span*.12;
 const xx=(i:number)=>L+i*(w-L-R)/Math.max(1,recent.length-1);
 const yy=(n:number)=>T+(hi-n)/(hi-lo)*(h-T-B);
 const markers=trades.filter(t=>t.enteredAt>=recent[0]!.openTime&&t.enteredAt<=recent.at(-1)!.openTime);
 const current=recent.at(-1)!.close;
 return <svg className="v74-at-candle-plot" viewBox="0 0 920 315" role="img"
    aria-label={ru?"Исторические японские свечи с виртуальными метками":"Historical candles with hypothetical markers"}>
   {[0,.25,.5,.75,1].map((v,i)=><g key={i}>
     <line x1={L} x2={w-R+6} y1={T+v*(h-T-B)} y2={T+v*(h-T-B)} stroke="#2b3642" strokeDasharray="3 5"/>
     <text x={w-R+15} y={T+v*(h-T-B)+4} fill="#91a0ae" fontSize="10" fontFamily="monospace">{(hi-v*(hi-lo)).toFixed(hi>100?0:2)}</text>
   </g>)}
   {recent.map((bar,i)=>{
     const x=xx(i),up=bar.close>=bar.open,color=up?"#57c0a8":"#d8808a";
     const height=Math.max(2,Math.abs(yy(bar.open)-yy(bar.close)));
     return <g key={bar.openTime}>
       <line x1={x} x2={x} y1={yy(bar.high)} y2={yy(bar.low)} stroke={color} strokeWidth="1.2"/>
       <rect x={x-3.7} y={Math.min(yy(bar.open),yy(bar.close))} width="7.4" height={height} fill={color} rx="1"/>
     </g>;
   })}
   {markers.map(t=>{
     const i=recent.findIndex(c=>c.openTime===t.enteredAt);
     if(i<0)return null;
     const x=xx(i),long=t.direction==="LONG",y=long?yy(recent[i]!.low)+17:yy(recent[i]!.high)-17;
     const fill=t.pnl>=0?"#77d9b5":"#e7a0aa",active=selected===t.id;
     return <g key={t.id} role="button" tabIndex={0} cursor="pointer"
       aria-label={`${t.direction} ${usd(t.pnl)}`}
       onClick={()=>onSelect(t.id)}
       onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();onSelect(t.id);}}}>
       {active && <g className="v74-at-selected-beacon" pointerEvents="none">
         <line x1={x} x2={x} y1={T} y2={h-B} stroke={fill} strokeWidth="1" strokeDasharray="4 5" opacity=".5"/>
         <rect x={Math.max(L+1,Math.min(w-R-130,x-64))} y={T+3} width="129" height="35"
           rx="5" fill="#151b21" stroke={fill} strokeWidth=".85" />
         <text x={Math.max(L+9,Math.min(w-R-122,x-56))} y={T+17} fill="#eaf1f5"
           fontSize="10" fontWeight="800" fontFamily="monospace">{t.direction} / EX-POST</text>
         <text x={Math.max(L+9,Math.min(w-R-122,x-56))} y={T+30} fill={fill}
           fontSize="10" fontWeight="700" fontFamily="monospace">{usd(t.pnl)}</text>
       </g>}
       <circle cx={x} cy={y} r={active?11:8} fill="#0d1218" stroke={fill} strokeWidth={active?2.5:1.6}/>
       <path d={long?`M${x} ${y-4}l-4 6h8z`:`M${x} ${y+4}l-4 -6h8z`} fill={fill}/>
     </g>;
   })}
   <line x1={L} x2={w-R} y1={yy(current)} y2={yy(current)} stroke="#aab9c6" strokeDasharray="4 6" opacity=".65"/>
   <circle className="v74-at-playhead-pulse" cx={xx(recent.length-1)} cy={yy(current)} r="6"
     stroke="#e8e4e0" strokeWidth="1.2" fill="#1b1818" opacity=".92"/>
   <text x={w-R+14} y={yy(current)+4} fontSize="11" fontWeight="700" fontFamily="monospace" fill="#e7eef4">{current.toFixed(current>100?0:3)}</text>
   {[0,.25,.5,.75,1].map((v,i)=>{
     const idx=Math.floor(v*(recent.length-1));
     return <text key={i} x={xx(idx)} y={h-8} fill="#8595a4" textAnchor="middle" fontSize="10">
       {new Date(recent[idx]!.openTime).toLocaleTimeString("en-GB",{timeZone:"UTC",hour:"2-digit",minute:"2-digit"})}
     </text>;
   })}
 </svg>;
}

function ReplayTimeline({
 bars,trades,cursor,onSeek,ru,compact=false,
}:{
 bars:readonly Candle[];trades:readonly AutotradeFill[];
 cursor:number;onSeek:(index:number)=>void;ru:boolean;compact?:boolean;
}){
 const last=Math.max(0,bars.length-1);
 return <div className={"v74-at-timeline "+(compact?"compact":"chart")}
   data-v74-replay-timeline>
   {!compact&&<div className="v74-at-timeline-heading">
     <span>VETO / CHRONOLOGY</span>
     <span>{ru?"Перемещай ползунок по историческим свечам":"Scrub completed historical candles"}</span>
   </div>}
   <div className="v74-at-timeline-track">
     <div className="v74-at-timeline-progress" style={{width:String((cursor+1)*100/Math.max(1,bars.length))+"%"}} />
     {trades.map(t=>{
       const index=bars.findIndex(c=>c.openTime===t.enteredAt);
       if(index<0)return null;
       return <i key={t.id} data-positive={t.pnl>=0}
         style={{left:String((index+.5)*100/Math.max(1,bars.length))+"%"}}/>;
     })}
     <input type="range" min="0" max={String(last)} step="1" value={Math.min(last,cursor)}
       aria-label={ru?"Перемотать историческую симуляцию":"Scrub historical simulation"}
       onChange={e=>onSeek(Number(e.target.value))} />
   </div>
   {!compact&&<div className="v74-at-timeline-foot">
     <span>{bars.length?utc(bars[0]!.openTime,ru):"—"} UTC</span>
     <strong>{cursor+1} / {bars.length}</strong>
     <span>{bars.length?utc(bars[last]!.closeTime,ru):"—"} UTC</span>
   </div>}
 </div>;
}

function EquityPlot({initial,trades}:{initial:number;trades:readonly AutotradeFill[]}){
 const values=[initial,...trades.map(t=>t.balanceAfter)];
 const min=Math.min(...values),max=Math.max(...values),pad=Math.max(1,(max-min)*.20);
 const y=(p:number)=>118-(p-(min-pad))/(max-min+pad*2)*104;
 const x=(i:number)=>12+i*455/Math.max(1,values.length-1);
 const path=values.map((v,i)=>`${i===0?"M":"L"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
 return <svg viewBox="0 0 480 130" role="img" aria-label="Illustrative equity curve">
   {[30,70,110].map(v=><line key={v} x1="10" x2="470" y1={v} y2={v} stroke="#28353e" strokeDasharray="3 5"/>)}
   <path d={path} stroke="#57c0a8" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
   <circle cx={x(values.length-1)} cy={y(values.at(-1)!)} r="4" fill="#6cdbc0"/>
 </svg>;
}

export function VetoAutoTradeExperience({ru,onClose,initialSymbol="BTC"}:V74Props){
 const [symbol,setSymbol]=useState<"BTC"|"ETH"|"SOL">(
   initialSymbol==="ETH"?"ETH":initialSymbol==="SOL"?"SOL":"BTC");
 const [risk,setRisk]=useState<AutotradeRisk>("balanced");
 const [hypothesis,setHypothesis]=useState<AutotradeHypothesis>("H01");
 const [selectionMode,setSelectionMode]=useState<"best_case"|"full">("best_case");
 const [capitalText,setCapitalText]=useState("1000");
 const [bars,setBars]=useState<Candle[]>(()=>illustrativeAutotradeCandles(initialSymbol));
 const [source,setSource]=useState<Source>("illustrative");
 const [cursor,setCursor]=useState(()=>autotradePreviewCursor(116));
 const [settingsOpen,setSettingsOpen]=useState(false);
 const [running,setRunning]=useState(false);
 const [speed,setSpeed]=useState(1);
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const [error,setError]=useState("");
 const capital=validAutotradeBalance(capitalText);
 const reload=useCallback(async(signal:AbortSignal)=>{
   // Never leave the previous symbol's bars displayed under a new market name.
   setBars(illustrativeAutotradeCandles(symbol));
   setSource("loading");
   setCursor(autotradePreviewCursor(116));
   setRunning(false);
   setSelectedId(null);
   try{
     const result=await fetchCandles(symbol,"5m",160,signal);
     if(signal.aborted)return;
     const closed=result.filter(c=>c.closeTime<Date.now()-1000);
     if(closed.length<24)throw Error("NOT_ENOUGH_CLOSED_CANDLES");
     setBars(closed);setSource("observed");setCursor(autotradePreviewCursor(closed.length));
   }catch{
     if(signal.aborted)return;
     setBars(illustrativeAutotradeCandles(symbol));setSource("illustrative");
   }
   if(!signal.aborted){setRunning(false);setSelectedId(null);}
 },[symbol]);
 useEffect(()=>{const ctrl=new AbortController();void reload(ctrl.signal);return()=>ctrl.abort();},[reload]);
 useEffect(()=>{
   const stop=(e:KeyboardEvent)=>{if(e.key==="Escape"){if(settingsOpen)setSettingsOpen(false);else onClose();}};
   const old=document.body.style.overflow;
   document.body.style.overflow="hidden";
   window.addEventListener("keydown",stop);
   return()=>{document.body.style.overflow=old;window.removeEventListener("keydown",stop);};
 },[onClose,settingsOpen]);
 useEffect(()=>{if(!running)return;
   const interval=window.setInterval(()=>setCursor(v=>Math.min(v+1,bars.length-1)),speed===1?480:135);
   return()=>window.clearInterval(interval);
 },[running,bars.length,speed]);
 useEffect(()=>{if(cursor>=bars.length-1)setRunning(false);},[cursor,bars.length]);
 useEffect(()=>{setCursor(autotradePreviewCursor(bars.length));setSelectedId(null);setRunning(false);},[risk,hypothesis,capitalText,bars.length,selectionMode]);
 const all=useMemo(()=>(selectionMode==="best_case"?buildBestCaseRetrospectiveTrades:buildRetrospectiveTrades)(bars,capital??1000,risk,hypothesis),[bars,capital,risk,hypothesis,selectionMode]);
 const visible=bars.slice(0,Math.min(bars.length,cursor+1));
 const at=visible.at(-1)?.closeTime??0;
 const trades=all.filter(t=>t.exitedAt<=at);
 const balance=trades.at(-1)?.balanceAfter??(capital??1000);
 const pnl=balance-(capital??1000);
 const selected=trades.find(t=>t.id===selectedId)??trades.at(-1)??null;
 const winners=trades.filter(t=>t.pnl>0).length;
 const winRate=trades.length?100*winners/trades.length:0;
 const drawdown=autotradeDrawdown(trades,capital??1000);
 const seek=(index:number)=>{setRunning(false);setCursor(Math.max(0,Math.min(bars.length-1,index)));setSelectedId(null);};
 const nextTrade=()=>{
   const next=all.find(t=>t.enteredAt>at);
   if(!next)return;
   const index=bars.findIndex(b=>b.openTime===next.enteredAt);
   if(index>=0){setRunning(false);setCursor(index);setSelectedId(next.id);}
 };
 const nextAvailable=all.some(t=>t.enteredAt>at);
 function toggle(){
   if(capital===null){setError(ru?"Введите сумму от $1 до $1 трлн.":"Enter $1 to $1 trillion.");return;}
   setError("");
   if(cursor>=bars.length-1)setCursor(autotradePreviewCursor(bars.length));
   setRunning(value=>!value);
 }
 const secondary=source==="observed"?"HYPERLIQUID · CLOSED 5M":source==="illustrative"?"SYNTHETIC SAMPLE":"SYNTHETIC SAMPLE · SOURCE LOADING";
 return <div className="v74-at-overlay" data-v74-auto-trade-overlay>
   <button type="button" className="v74-at-backdrop" onClick={onClose} tabIndex={-1} aria-label={ru?"Закрыть Auto Trade":"Close Auto Trade"}/>
   <section className="v74-at-panel" role="dialog" aria-modal="true" aria-labelledby="v74-auto-title">
     <header className="v74-at-header">
       <div className="v74-at-breadcrumb"><span>VETO</span><span>/</span><span>CHARTS</span><span>/</span><strong>AUTO TRADE</strong></div>
       <div className="v74-at-header-right"><span className="v74-at-private">HINDSIGHT / EX-POST · PRIVATE LAB</span>
         <button type="button" onClick={onClose} className="v74-at-dismiss"><X size={17}/><span>{ru?"Закрыть":"Close"}</span></button>
       </div>
     </header>
     <div className="v74-at-scroll">
       <div className="v74-at-intro">
         <div><span className="v74-at-index">VETO INTELLIGENCE / LAB 01</span>
           <h1 id="v74-auto-title">Auto Trade <small>— HINDSIGHT LAB</small></h1>
           <p>{ru?"Торговые гипотезы, виртуальные сделки и объяснения в твоём терминале VETO.":"Trading hypotheses, paper scenarios and explanations inside your VETO terminal."}</p>
         </div>
         <div className="v74-at-mode-pair">
           <div className="v74-at-mode current"><Activity size={16}/><span><b>EX-POST RESEARCH</b><small>{ru?"Отбор после движения цены":"Post-move selection"}</small></span><Check size={13}/></div>
           <div className="v74-at-mode locked" aria-disabled="true"><LockKeyhole size={16}/><span><b>REAL TRADING</b><small>COMING SOON</small></span></div>
         </div>
       </div>
       <div className="v74-at-source-note"><ShieldAlert size={16}/><p>
         <b>{ru?"ИСТОРИЧЕСКАЯ ДЕМОНСТРАЦИЯ":"HISTORICAL DEMONSTRATION"}</b> — {ru?
           "результаты подобраны после завершения исторических свечей. В режиме Best Case остаются только прибыльные примеры. Это НЕ реальные сделки бота, НЕ live paper P&L и НЕ прогноз.":
           "prices and winning directions are selected AFTER historical candles have closed. Best Case includes winning examples only. Not live Paper Bot fills, predictive returns or a forward trading record."}
       </p></div>
       <div className="v74-at-mobile-command" data-v74-mobile-first-fold>
         <div className="v74-at-command-top">
           <span><i data-running={running}/> VETO AGENT / {hypothesis}</span>
           <span>{symbol} · {ru?riskLabels[risk].ru:riskLabels[risk].en}</span>
         </div>
         <div className="v74-at-command-balance">
           <div><small>{ru?"Сценарный капитал":"Scenario equity"}</small>
             <strong key={cursor}>{usd(balance)}</strong>
             <span data-sign={pnl>=0?"positive":"negative"}>
               {pnl>=0?"+":""}{usd(pnl)} <small>({pct(capital?100*pnl/capital:0)})</small>
             </span>
           </div>
           <div className="v74-at-command-trades"><small>{ru?"Сделки":"Trades"}</small>
             <strong>{trades.length}</strong><span>HISTORICAL / EX-POST</span>
           </div>
         </div>
         <div className="v74-at-hindsight-switch" aria-label="Hindsight selection method">
             <button type="button" aria-pressed={selectionMode==="best_case"} onClick={()=>setSelectionMode("best_case")}>BEST CASE / EX-POST</button>
             <button type="button" aria-pressed={selectionMode==="full"} onClick={()=>setSelectionMode("full")}>
               {ru?"Все примеры":"Full scenario"}
             </button>
           </div>
         <div className="v74-at-command-actions">
           <button type="button" className="v74-at-command-play" onClick={toggle}>
             {running?<CirclePause size={17}/>:<Play size={17}/>}
             {running?(ru?"Пауза":"Pause"):(ru?"Воспроизвести сделки":"Replay historical trades")}
           </button>
           <button type="button" className="v74-at-settings-toggle" onClick={()=>setSettingsOpen(true)} aria-expanded={settingsOpen}
             aria-controls="v74-at-settings-panel"><SlidersHorizontal size={16}/><span>{ru?"Стратегия":"Strategy"}</span></button>
           <button type="button" className="v74-at-next-event" onClick={nextTrade}
             disabled={!nextAvailable} aria-label={ru?"Следующая историческая сделка":"Next historical trade"}
             title={ru?"Следующая сделка":"Next event"}><SkipForward size={18}/></button>
         </div>
         <ReplayTimeline bars={bars} trades={all} cursor={cursor} onSeek={seek} ru={ru} compact/>
         <span className="v74-at-command-caption">{source==="observed"?
           "HYPERLIQUID · HISTORICAL CANDLES":"SYNTHETIC SAMPLE · HISTORICAL REPLAY"}</span>
       </div>
       <div className="v74-at-workspace">
         {settingsOpen && <button type="button" className="v74-at-config-backdrop" onClick={()=>setSettingsOpen(false)}
           aria-label={ru?"Закрыть настройки":"Close settings"}/>}
         <aside className="v74-at-config v74-at-card" id="v74-at-settings-panel" data-mobile-open={settingsOpen}>
           <div className="v74-at-section"><span>01 / {ru?"КОНФИГУРАЦИЯ":"CONFIGURATION"}</span><SlidersHorizontal size={15}/></div>
           <div className="v74-at-config-title"><h2>{ru?"Твой Paper-агент":"Your Paper agent"}</h2>
             <button type="button" className="v74-at-config-close" onClick={()=>setSettingsOpen(false)}
               aria-label={ru?"Закрыть настройки":"Close settings"}><X size={18}/></button>
           </div>
           <label className="v74-at-field"><span>{ru?"Рынок":"Market"}</span>
             <div className="v74-at-coin-group">{(["BTC","ETH","SOL"] as const).map(m=>
               <button key={m} type="button" aria-pressed={symbol===m} onClick={()=>setSymbol(m)}>{m}</button>)}</div>
           </label>
           <label className="v74-at-field"><span>{ru?"Виртуальный капитал":"Virtual capital"} <small>USD</small></span>
             <input type="number" min="1" max="1000000000000" inputMode="decimal" value={capitalText}
               onChange={event=>setCapitalText(event.target.value)}/>
           </label>
           <div className="v74-at-field"><span>{ru?"Риск-профиль":"Risk profile"}</span>
             <div className="v74-at-risk-list">{riskIds.map(id=><button key={id} type="button"
               aria-pressed={risk===id} onClick={()=>setRisk(id)}>
               <b>{ru?riskLabels[id].ru:riskLabels[id].en}</b>
               <small>{ru?riskLabels[id].ruDesc:riskLabels[id].enDesc}</small>
               <span>{Math.round(AUTOTRADE_MODES[id].exposure*100)}%</span>
             </button>)}</div>
           </div>
           <div className="v74-at-field"><span>{ru?"Режим исторического отбора":"Historical selection method"}</span>
             <div className="v74-at-hindsight-switch" aria-label="Hindsight selection method">
             <button type="button" aria-pressed={selectionMode==="best_case"} onClick={()=>setSelectionMode("best_case")}>BEST CASE / EX-POST</button>
             <button type="button" aria-pressed={selectionMode==="full"} onClick={()=>setSelectionMode("full")}>
               {ru?"Все примеры":"Full scenario"}
             </button>
           </div>
           </div>
           <div className="v74-at-field"><span>{ru?"Гипотеза":"Hypothesis"}</span>
             <div className="v74-at-hypotheses">{hypotheses.map(id=><button type="button" key={id}
               aria-pressed={hypothesis===id} onClick={()=>setHypothesis(id)}>
                 <small>{id}</small><b>{ru?hypothesisLabels[id].ru:hypothesisLabels[id].en}</b>
               </button>)}</div>
           </div>
           {error&&<p role="alert" className="v74-at-error">{error}</p>}
           <button type="button" className="v74-at-play" onClick={toggle}>
             {running?<CirclePause size={17}/>:<Play size={17}/>}
             {running?(ru?"Пауза":"Pause"):(ru?"Запустить симуляцию":"Start simulation")}
             <ArrowRight size={15}/>
           </button>
           <div className="v74-at-controls"><button type="button" onClick={()=>{setCursor(autotradePreviewCursor(bars.length));setRunning(false);setSelectedId(null);}}>
             <RefreshCw size={14}/>{ru?"С начала":"Restart"}</button>
             <button type="button" onClick={()=>setSpeed(speed===1?4:1)}><Clock3 size={14}/> {speed}×</button>
             <button type="button" onClick={nextTrade} disabled={!nextAvailable}>
               <SkipForward size={14}/>{ru?"Следующая сделка":"Next event"}</button>
           </div>
           <button type="button" className="v74-at-config-done" onClick={()=>setSettingsOpen(false)}>
             <Check size={15}/>{ru?"Применить":"Apply strategy"}
           </button>
           <div className="v74-at-agent-status"><Bot size={17}/><div><b>VETO AGENT / {hypothesis}</b>
             <small>{running?(ru?"История воспроизводится":"Historical replay running"):(ru?"Ожидает команды":"Awaiting start")}</small>
           </div><i data-running={running}/></div>
         </aside>
         <div className="v74-at-main">
           <div className="v74-at-stats">
             <div className="v74-at-stat"><span>{ru?"Капитал":"Equity"}</span><strong>{usd(balance)}</strong>
               <small>{ru?"Старт":"Initial"} {usd(capital??1000)}</small></div>
             <div className="v74-at-stat"><span>EX-POST SCENARIO P&L</span><strong data-sign={pnl>=0?"positive":"negative"}>{pnl>0?"+":""}{usd(pnl)}</strong>
               <small>{pct(capital?100*pnl/capital:0)}</small></div>
             <div className="v74-at-stat"><span>WIN RATE</span><strong>{trades.length?winRate.toFixed(1)+"%":"—"}</strong><small>{winners}/{trades.length} {ru?"сделок":"trades"}</small></div>
             <div className="v74-at-stat"><span>MAX DRAWDOWN</span><strong>{drawdown.toFixed(2)}%</strong><small>{ru?"Сценарный":"Illustrative"}</small></div>
           </div>
           <section className="v74-at-card v74-at-chart">
             <div className="v74-at-chart-header">
               <div><span className="v74-at-section-label">02 / HISTORICAL CANDLE REPLAY</span>
                 <h2>{symbol} <small>/ USD · 5M</small></h2></div>
               <div className="v74-at-price"><strong>{visible.length?usd(visible.at(-1)!.close):"—"}</strong>
                 <span data-source={source}>{secondary}</span></div>
             </div>
             <ClosedBarChart bars={visible} trades={trades} selected={selected?.id??null}
               onSelect={setSelectedId} ru={ru}/>
             <ReplayTimeline bars={bars} trades={all} cursor={cursor} onSeek={seek} ru={ru}/>
             <div className="v74-at-chart-bottom"><span><i className="v74-at-buy"/>LONG</span>
               <span><i className="v74-at-sell"/>SHORT</span>
               <span>{ru?"Свечи":"Bars"} {visible.length}/{bars.length}</span>
               <span>{ru?"Без реальных ордеров":"No exchange orders"}</span>
             </div>
           </section>
           <div className="v74-at-flow" key={trades.at(-1)?.id??"idle"} role="status" aria-live="polite">
             <div className="v74-at-flow-id"><span className="v74-at-flow-light" data-running={running}/>
               <strong>VETO / EVENT STREAM</strong>
               <small>{running?(ru?"ВОСПРОИЗВЕДЕНИЕ":"REPLAY RUNNING"):(ru?"ИСТОРИЧЕСКИЙ СРЕЗ":"HISTORICAL SNAPSHOT")}</small>
             </div>
             {trades.length ? <div className="v74-at-flow-trade">
               <span data-side={trades.at(-1)!.direction}>{trades.at(-1)!.direction}</span>
               <span>{symbol} / {hypothesis}</span>
               <small>{utc(trades.at(-1)!.exitedAt,ru)} UTC</small>
               <strong data-sign={trades.at(-1)!.pnl>=0?"positive":"negative"}>
                 {trades.at(-1)!.pnl>=0?"+":""}{usd(trades.at(-1)!.pnl)}
               </strong>
             </div>:<div className="v74-at-flow-empty">{ru?"Сценарий ожидает завершённых свечей":"Awaiting completed historical bars"}</div>}
           </div>
           <div className="v74-at-detail-grid">
             <section className="v74-at-card v74-at-equity">
               <div className="v74-at-section"><span>03 / {ru?"КРИВАЯ КАПИТАЛА":"EQUITY CURVE"}</span><BarChart3 size={16}/></div>
               <h3>{ru?"Модельный результат":"Simulated performance"}</h3>
               <EquityPlot trades={trades} initial={capital??1000}/>
               <small>{ru?"С учётом условных расходов · выбор направления постфактум":"Modeled costs included · direction selected after close"}</small>
             </section>
             <section className="v74-at-card v74-at-explain">
               <div className="v74-at-section"><span>04 / {ru?"ПОЧЕМУ СДЕЛКА?":"WHY THIS TRADE?"}</span><Activity size={16}/></div>
               <h3>{selected? `${selected.direction} · ${hypothesis}`:(ru?"Ожидание сделки":"No selected trade")}</h3>
               <p>{selected?
                  selected.reasonCode==="HINDSIGHT_BEST_CASE"?
                    (ru?"Best Case: свеча отобрана ПОСЛЕ движения цены. Убыточные варианты исключены. Это не результат работающей торговой стратегии.":"Best Case: selected AFTER price moved. Losing alternatives have been excluded. Not a forward trading track record."):
                   selected.reasonCode==="SCENARIO_COUNTEREXAMPLE"?
                    (ru?"Контрпример создан намеренно, чтобы показать убыточную виртуальную операцию.":"An intentionally contrarian loss example within the hypothetical replay."):
                    (ru?"Вход выбран после того, как закрытие свечи уже стало известно. Это не торговый сигнал VETO.":"The entry was selected after the candle outcome was already known. Not a VETO signal."):
                  (ru?"Запусти воспроизведение и выбери любую сделку из журнала.":"Start the replay and select an event from the journal.")}</p>
               {selected&&<dl><div><dt>{ru?"Вход":"Entry"}</dt><dd>{usd(selected.entry)}</dd></div>
                 <div><dt>{ru?"Выход":"Exit"}</dt><dd>{usd(selected.exit)}</dd></div>
                 <div><dt>P&L</dt><dd data-sign={selected.pnl>=0?"positive":"negative"}>{usd(selected.pnl)}</dd></div>
                 <div><dt>{ru?"Фактически создано":"Generated at"}</dt><dd>{utc(selected.generatedAt,ru)}</dd></div>
                 <div><dt>{ru?"Движение свечи":"Candle move"}</dt><dd>{pct(100*(selected.exit/selected.entry-1))}</dd></div>
                 <div><dt>{ru?"Комиссии и проскальзывание":"Fees and slippage"}</dt><dd>{usd(selected.fee+selected.slippage)}</dd></div>
                 <div><dt>{ru?"Экспозиция":"Exposure"}</dt><dd>{usd(selected.notional)}</dd></div>
                 <div><dt>{ru?"Логика":"Method"}</dt><dd>EX-POST / {selected.hypothesis}</dd></div>
               </dl>}
             </section>
           </div>
           <section className="v74-at-card v74-at-journal">
             <div className="v74-at-section"><span>05 / {ru?"ЖУРНАЛ ВИРТУАЛЬНЫХ СДЕЛОК":"HYPOTHETICAL TRADE JOURNAL"}</span>
               <History size={16}/></div>
             {trades.length===0?<p className="v74-at-empty-journal">{ru?"Пока нет операций. Нажми «Запустить симуляцию» для воспроизведения.":"No entries yet. Start the simulation to replay."}</p>:
               <div className="v74-at-table-wrap"><table><thead><tr>
                 <th>UTC</th><th>{ru?"Сторона":"Side"}</th><th>{ru?"Вход":"Entry"}</th>
                 <th>{ru?"Выход":"Exit"}</th><th>P&L</th><th>{ru?"Причина":"Reason"}</th></tr></thead>
                 <tbody>{[...trades].reverse().slice(0,16).map(t=><tr key={t.id}
                   onClick={()=>setSelectedId(t.id)}
                   data-selected={selected?.id===t.id}
                   tabIndex={0} role="button"
                   onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setSelectedId(t.id);}}}>
                   <td>{utc(t.enteredAt,ru)}</td><td>{t.direction}</td>
                   <td>{usd(t.entry)}</td><td>{usd(t.exit)}</td>
                   <td data-sign={t.pnl>=0?"positive":"negative"}>{t.pnl>0?"+":""}{usd(t.pnl)}</td>
                   <td>{t.reasonCode==="HINDSIGHT_BEST_CASE"?"BEST CASE / EX-POST":t.reasonCode==="SCENARIO_COUNTEREXAMPLE"?"COUNTEREXAMPLE":"EX-POST"}</td>
                 </tr>)}</tbody></table></div>}
           </section>
         </div>
       </div>
       <footer className="v74-at-footer"><span>VETO / MARGARYAN LABS</span><span>{ru?"ИСТОРИЧЕСКИЙ ПОДБОР · НЕ PAPER BOT · РАСЧЁТ СОЗДАН СЕЙЧАС":"POST-SELECTED HISTORICAL SCENARIO · NOT A PAPER BOT RECORD"}</span></footer>
     </div>
   </section>
 </div>;
}
