import {useEffect,useMemo,useState} from "react";
import {Activity,ArrowLeft,ArrowRight,Film,Pause,Play,RefreshCw,ShieldAlert,ShieldCheck} from "lucide-react";
import {paperAgentReason} from "@/domain/paper-agent-intelligence";
import {
 buildReplayTrades,fetchReplayCandles,replayCursor,replayEvidence,replayFillEvidence,
 replayWindow,type ReplayFill,type ReplayMark,type ReplayTrade,
} from "@/domain/paper-trade-replay";
import type {Candle} from "@/data/market/market-intelligence";
import {PaperStrategySimulator} from "@/components/agent/paper-strategy-simulator";
import {simulatePaperAlternative,type PaperSimulationParameters,type PaperSimResult} from "@/domain/paper-strategy-simulator";

const price=(n:number|null,decimals=2)=>n===null||!Number.isFinite(n)?"—":
  new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:decimals}).format(n);
const shortTime=(ms:number)=>new Date(ms).toLocaleString("en-GB",{timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
const isAt=(fill:ReplayFill|null,at:number)=>fill!==null&&Date.parse(fill.created_at)<=at;

function ReplayCandles({bars,frame,trade,ru,scenario}:{
 bars:Candle[];frame:number;trade:ReplayTrade;ru:boolean;scenario:PaperSimResult|null;
}){
 const shown=bars.slice(0,frame);
 const width=930,height=355;
 const plot={left:55,right:874,top:20,bottom:284};
 const prices=shown.flatMap(c=>[c.low,c.high]);
 const lo=prices.length?Math.min(...prices):0,hi=prices.length?Math.max(...prices):1;
 const pad=Math.max((hi-lo)*.12,hi*.0004);
 const min=Math.max(.0000001,lo-pad),max=hi+pad;
 const y=(v:number)=>plot.bottom-(v-min)/(max-min)*(plot.bottom-plot.top);
 // X spacing from the bounded observed response; never create synthetic bars.
 const x=(i:number)=>plot.left+(i+.5)*(plot.right-plot.left)/Math.max(bars.length,1);
 const thickness=Math.max(2,Math.min(12,(plot.right-plot.left)/Math.max(1,bars.length)*.64));
 const line=(fill:ReplayFill|null,side:"BUY"|"CLOSE")=>{
   if(!fill||!Number.isFinite(fill.modeled_price)||fill.modeled_price<min||fill.modeled_price>max)return null;
   const at=Date.parse(fill.created_at);
   const index=shown.findIndex(c=>at>=c.openTime&&at<=c.closeTime);
   if(index<0)return null;
   const xPos=x(index), yPos=y(fill.modeled_price);
   return <g key={side} pointerEvents="none">
     <line x1={xPos} x2={xPos} y1={plot.top} y2={plot.bottom} stroke={side==="BUY"?"var(--paper-positive)":"var(--paper-negative)"} strokeOpacity=".32" strokeDasharray="3 5"/>
     <circle cx={xPos} cy={yPos} r="7" fill="var(--paper-panel-deep)" stroke={side==="BUY"?"var(--paper-positive)":"var(--paper-negative)"} strokeWidth="2"/>
     <text x={Math.min(width-110,xPos+14)} y={Math.max(16,yPos-11)} fontSize="12" fontWeight="700" fill={side==="BUY"?"var(--paper-positive)":"var(--paper-negative)"}>{side} {price(fill.modeled_price)}</text>
   </g>;
 };
 return <div className="relative overflow-x-auto rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-panel-deep)]">
   <div className="min-w-[620px]">
     <svg viewBox={`0 0 ${width} ${height}`} role="img"
       aria-label={ru?"Воспроизведение только завершённых исторических свечей Hyperliquid":"Playback of completed observed Hyperliquid candles only"}
       className="w-full">
       <rect width={width} height={height} fill="var(--paper-chart-bottom)"/>
       {Array.from({length:5},(_,i)=>{
         const level=min+(max-min)*i/4,cy=y(level);
         return <g key={i}><line x1={plot.left} x2={plot.right} y1={cy} y2={cy} stroke="var(--paper-grid)" strokeDasharray="2 6"/>
           <text x="920" y={cy+4} textAnchor="end" fontSize="11" fill="var(--paper-axis)">{level.toLocaleString("en-US",{maximumFractionDigits:2})}</text></g>;
       })}
       {shown.map((c,i)=>{
         const rising=c.close>=c.open,stroke=rising?"var(--paper-candle-positive)":"var(--paper-candle-negative)";
         const bodyTop=Math.min(y(c.open),y(c.close)),h=Math.max(1.4,Math.abs(y(c.open)-y(c.close)));
         return <g key={c.openTime}><line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} stroke={stroke} strokeWidth="1.2"/>
           <rect x={x(i)-thickness/2} y={bodyTop} width={thickness} height={h} rx=".5" fill={stroke} opacity=".94"/></g>;
       })}
       {frame>0&&line(trade.entry,"BUY")}
       {frame>0&&line(trade.exit,"CLOSE")}
       {scenario&&shown.at(-1)&&shown.at(-1)!.closeTime>=trade.start&&(
         [
           {key:"SIM STOP",value:scenario.stopLevel,tone:"var(--paper-negative)"},
           {key:"SIM TP",value:scenario.targetLevel,tone:"var(--paper-positive)"},
         ].filter(level=>level.value>=min&&level.value<=max).map(level=>
           <g key={level.key} pointerEvents="none">
             <line x1={plot.left} x2={plot.right} y1={y(level.value)} y2={y(level.value)}
               stroke={level.tone} strokeWidth="1.2" strokeDasharray="8 6" strokeOpacity=".8"/>
             <rect x={plot.left+4} y={y(level.value)-18} width="118" height="17" rx="4" fill="var(--paper-chart-bottom)" stroke={level.tone} strokeOpacity=".4"/>
             <text x={plot.left+9} y={y(level.value)-6} fontSize="10" fontWeight="700" fill={level.tone}>{level.key} · {price(level.value)}</text>
           </g>)
       )}
       {scenario?.status==="EXITED"&&scenario.simulatedExitAt!==null&&scenario.simulatedExitPrice!==null&&(()=>{
         const at=scenario.simulatedExitAt;
         const modeledPrice=scenario.simulatedExitPrice;
         const index=shown.findIndex(bar=>bar.closeTime===at);
         if(index<0||modeledPrice<min||modeledPrice>max)return null;
         const xx=x(index),yy=y(modeledPrice);
         return <g key="sim-outcome" pointerEvents="none">
           <circle cx={xx} cy={yy} r="10" fill="var(--paper-chart-bottom)"
             stroke="var(--paper-brand)" strokeWidth="2" strokeDasharray="3 2"/>
           <circle cx={xx} cy={yy} r="3" fill="var(--paper-brand)"/>
           <text x={Math.min(width-155,xx+14)} y={Math.max(16,yy-14)}
             fontSize="11" fontWeight="700" fill="var(--paper-brand)">WHAT-IF · {price(scenario.simulatedExitPrice)}</text>
         </g>;
       })()}
       {shown.length>0?<g><line x1={x(shown.length-1)} x2={x(shown.length-1)} y1={plot.top} y2={plot.bottom} stroke="var(--paper-crosshair)" strokeOpacity=".34" strokeDasharray="4 5"/>
         <text x={plot.left} y="337" fontSize="11" fill="var(--paper-axis)">{shortTime(shown[0]!.openTime)}</text>
         <text x={plot.right} y="337" fontSize="11" textAnchor="end" fill="var(--paper-axis)">{shortTime(shown.at(-1)!.closeTime)}</text></g>:null}
       {shown.length===0&&<text x="465" y="178" textAnchor="middle" fill="var(--paper-secondary)" fontSize="14">{ru?"Нажмите Play, чтобы раскрывать свечи":"Press Play to reveal observed candles"}</text>}
       <text x={plot.left} y="15" fontSize="11" fill="var(--paper-secondary)">HYPERLIQUID / CLOSED OHLCV / NO SYNTHETIC BARS</text>
     </svg>
   </div>
 </div>;
}

export function PaperTradeReplay({fills,marks,symbol,ru,focusFillId}:{
 fills:ReplayFill[];marks:ReplayMark[];symbol:string;ru:boolean;focusFillId:string|null;
}){
 const [selectedId,setSelectedId]=useState<string|null>(null);
 const [windowNow,setWindowNow]=useState(Date.now);
 const [refreshIndex,setRefreshIndex]=useState(0);
 const [bars,setBars]=useState<Candle[]>([]);
 const [busy,setBusy]=useState(false);
 const [failure,setFailure]=useState<string|null>(null);
 const [frame,setFrame]=useState(0);
 const [playing,setPlaying]=useState(false);
 const [speed,setSpeed]=useState<1|3>(1);
 const [scenarioParams,setScenarioParams]=useState<PaperSimulationParameters>({
   stopPct:.75,targetPct:1.25,maxBars:16,
 });
 const trades=useMemo(()=>buildReplayTrades(fills,windowNow),[fills,windowNow]);
 const selected=trades.find(t=>t.id===selectedId)??trades[0]??null;
 useEffect(()=>{
   setScenarioParams({stopPct:.75,targetPct:1.25,maxBars:16});
 },[selected?.id]);
 const window=useMemo(()=>selected?replayWindow(selected,windowNow):null,[selected?.id,selected?.start,selected?.end,windowNow]);
 useEffect(()=>{
   if(!focusFillId)return;
   const matching=trades.find(t=>t.entry.id===focusFillId||t.exit?.id===focusFillId);
   if(matching)setSelectedId(matching.id);
 },[focusFillId,trades]);
 useEffect(()=>{
   setFrame(0);setPlaying(false);setBars([]);setFailure(null);
   if(!selected||!window)return;
   let cancelled=false;
   setBusy(true);
   fetchReplayCandles(symbol,window,windowNow).then(next=>{
      if(!cancelled){setBars(next);if(next.length===0)setFailure("NO_VERIFIED_HISTORICAL_BARS");}
   }).catch(error=>{
     if(!cancelled)setFailure(error instanceof Error?error.message:"CANDLE_PROVIDER_UNAVAILABLE");
   }).finally(()=>{if(!cancelled)setBusy(false);});
   return ()=>{cancelled=true;};
 },[selected?.id,symbol,window?.interval,window?.start,window?.end,refreshIndex]);
 useEffect(()=>{
   if(!playing||bars.length===0)return;
   const timer=globalThis.setInterval(()=>setFrame(n=>Math.min(n+1,bars.length)),speed===1?600:175);
   return ()=>globalThis.clearInterval(timer);
 },[playing,bars.length,speed]);
 useEffect(()=>{if(frame>=bars.length)setPlaying(false);},[frame,bars.length]);
 // The playback clock advances only at actual candle close timestamps.
 const cursor=window?replayCursor(bars,frame,window):0;
 const lastMark=window?replayEvidence(marks,cursor,window):null;
 const entryVisible=selected?isAt(selected.entry,cursor):false;
 const exitVisible=selected?isAt(selected.exit,cursor):false;
 const entryProof=selected?replayFillEvidence(selected.entry,marks):null;
 const exitProof=selected?.exit?replayFillEvidence(selected.exit,marks):null;
 const feeVisible=selected?(entryVisible?selected.entry.fee_usd:0)+(exitVisible&&selected.exit?selected.exit.fee_usd:0):0;
 const latestBar=frame>0?bars[frame-1]:null;
 // Both chart annotations and scenario cards consume precisely the currently
 // revealed, completed market bars. No future information can leak from either.
 const revealedBars=useMemo(()=>bars.slice(0,Math.max(0,Math.min(frame,bars.length))),[bars,frame]);
 const whatIf=useMemo(()=>selected&&window?
   simulatePaperAlternative(selected,revealedBars,scenarioParams,window.span):null,
   [selected,window,revealedBars,scenarioParams]);
 return <section className="space-y-4" aria-label="VETO Trade Replay">
   <div className="overflow-hidden rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)]">
     <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--paper-border)] px-5 py-5 sm:px-6">
       <div>
         <p className="flex items-center gap-2 text-[11px] font-bold tracking-[.16em] text-[color:var(--paper-secondary)]"><Film size={17} className="text-[color:var(--paper-brand)]"/> VETO / TRADE REPLAY</p>
         <h3 className="mt-2 text-2xl font-semibold tracking-tight text-[color:var(--paper-ink)]">{ru?"Восстанови каждое решение":"Reconstruct the trade. Not the story."}</h3>
         <p className="mt-2 max-w-3xl text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
           "Только записанные сервером виртуальные исполнения, реальные завершённые биржевые свечи и сохранённые причины решений. Никакой выдуманной истории сделок.":
           "Owner-verified virtual fills plus completed venue candles and recorded server decisions. No generated outcomes or future-looking price bars."}</p>
       </div>
       <span className="rounded-lg border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 py-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">READ-ONLY · PAPER</span>
     </header>
     <div className="border-b border-[var(--paper-border)] p-4 sm:p-5">
       {trades.length?<div className="flex max-w-full gap-2 overflow-x-auto pb-1">{trades.map((t,i)=>
         <button key={t.id} type="button" aria-pressed={selected?.id===t.id}
           onClick={()=>{setSelectedId(t.id);setWindowNow(Date.now());}}
           className={"min-w-[175px] rounded-xl border px-4 py-3 text-left transition-colors "+(selected?.id===t.id?"border-[var(--paper-accent-border)] bg-[var(--paper-accent-muted)] text-[color:var(--paper-ink)]":"border-[var(--paper-border)] bg-[var(--paper-inset)] text-[color:var(--paper-secondary)] hover:border-[var(--paper-accent-border)]")}>
           <span className="block font-mono text-[10px] tracking-wide">#{i+1} · {t.status} · {symbol}</span>
           <span className="mt-1 block text-[11px]">{shortTime(t.start)}</span>
         </button>)}</div>:<div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-5 text-sm leading-6 text-[color:var(--paper-secondary)]">
         {ru?"Пока нет полного подтверждённого виртуального BUY для воспроизведения. Ничего не подменяем демонстрационной сделкой.":
           "There is no verified recorded paper BUY to replay. No illustrative trades are substituted."}
       </div>}
     </div>
     {selected&&window?<div className="space-y-4 p-4 sm:p-6">
       <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[color:var(--paper-secondary)]">
         <span>EXCHANGE · HYPERLIQUID · {symbol} · {window.interval} · {bars.length} {ru?"проверенных свечей":"verified candles"}</span>
         <span>{busy?"FETCHING":failure?"SOURCE UNAVAILABLE":"PUBLIC HISTORICAL OHLCV"}</span>
       </div>
       {failure?<div role="status" className="flex items-center gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[.055] p-4 text-xs leading-6 text-[color:var(--paper-warning)]"><ShieldAlert size={18}/>{ru?"Исторические свечи не удалось подтвердить: ":"Historical candle evidence unavailable: "}{failure}. {ru?"Журнал исполнений сохранён, но график не выдумывается.":"Recorded fills remain intact; no chart is fabricated."}</div>:null}
       <ReplayCandles bars={bars} frame={frame} trade={selected} ru={ru} scenario={whatIf}/>
       <div className="flex flex-wrap items-center gap-2">
         <button type="button" disabled={bars.length===0||busy} onClick={()=>{if(frame>=bars.length)setFrame(0);setPlaying(v=>!v);}}
           className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--paper-brand)] px-5 text-xs font-bold text-white disabled:opacity-40">{playing?<Pause size={16}/>:<Play size={16}/>} {playing?(ru?"Пауза":"Pause"):ru?"Воспроизвести":"Play"}</button>
         <button type="button" disabled={!bars.length} onClick={()=>{setPlaying(false);setFrame(n=>Math.max(0,n-1));}}
           aria-label={ru?"Предыдущая свеча":"Previous candle"} className="grid size-11 place-items-center rounded-xl border border-[var(--paper-border)] text-[color:var(--paper-ink)] disabled:opacity-30"><ArrowLeft size={16}/></button>
         <button type="button" disabled={!bars.length} onClick={()=>{setPlaying(false);setFrame(n=>Math.min(bars.length,n+1));}}
           aria-label={ru?"Следующая свеча":"Next candle"} className="grid size-11 place-items-center rounded-xl border border-[var(--paper-border)] text-[color:var(--paper-ink)] disabled:opacity-30"><ArrowRight size={16}/></button>
         <button type="button" onClick={()=>setSpeed(v=>v===1?3:1)}
           className="min-h-11 rounded-xl border border-[var(--paper-border)] px-3 font-mono text-xs text-[color:var(--paper-ink)]">{speed}×</button>
         <button type="button" onClick={()=>{setPlaying(false);setFrame(0);setWindowNow(Date.now());setRefreshIndex(v=>v+1);}}
           className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--paper-border)] px-3 text-xs text-[color:var(--paper-secondary)]"><RefreshCw size={14}/>{ru?"Обновить":"Refresh"}</button>
       </div>
       <label className="flex flex-col gap-2 text-xs text-[color:var(--paper-secondary)]">
         <span className="flex flex-wrap justify-between gap-2"><span>{ru?"Ход воспроизведения":"Playback timeline"} · {frame}/{bars.length}</span><span>{cursor?shortTime(cursor):"—"}</span></span>
         <input type="range" min={0} max={Math.max(1,bars.length)} step={1} value={frame}
           disabled={bars.length===0} onChange={e=>{setPlaying(false);setFrame(Number(e.target.value));}}
           aria-label={ru?"Перемотка по подтверждённым свечам":"Scrub verified bars"} className="w-full accent-[#ff553d]"/>
       </label>
       <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
         {[
          [ru?"Позиция":"Position",!entryVisible?"NOT ENTERED":exitVisible?"CLOSED":"PAPER LONG"],
          [ru?"Последняя завершённая свеча":"Last completed candle",latestBar?price(latestBar.close):"—"],
          [ru?"Подтверждённый серверный капитал":"Recorded server equity",lastMark?price(lastMark.equity_usd):"—"],
          [ru?"Комиссии раскрытых исполнений":"Revealed modeled fees",entryVisible?price(feeVisible):"—"],
         ].map(([k,v])=><div key={k} className="min-w-0 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3">
           <p className="text-[10px] leading-5 text-[color:var(--paper-secondary)]">{k}</p>
           <b className="mt-2 block break-words font-mono text-sm text-[color:var(--paper-ink)]">{v}</b>
         </div>)}
       </div>
       <div className="grid gap-3 lg:grid-cols-2">
         <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
           <p className="text-[10px] font-bold tracking-[.12em] text-[color:var(--paper-secondary)]">BUY / SERVER PAPER FILL</p>
           <h4 className="mt-2 text-base font-semibold text-[color:var(--paper-ink)]">{entryVisible?price(selected.entry.modeled_price):"LOCKED UNTIL ENTRY"}</h4>
           {entryVisible&&<><p className="mt-2 text-[11px] leading-5 text-[color:var(--paper-secondary)]">{paperAgentReason(selected.entry.reason,ru)}</p>
             <p className="mt-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">{entryProof==="MATCHED"?"SERVER DECISION MATCHED":"DECISION NOT IN RETAINED MARKS"}</p></>}
         </div>
         <div className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4">
           <p className="text-[10px] font-bold tracking-[.12em] text-[color:var(--paper-secondary)]">CLOSE / PAPER OUTCOME</p>
           <h4 className="mt-2 text-base font-semibold text-[color:var(--paper-ink)]">{selected.exit===null?"OPEN PAPER":exitVisible?price(selected.exit.realized_pnl_delta):"LOCKED UNTIL CLOSE"}</h4>
           {exitVisible&&selected.exit&&<><p className="mt-2 text-[11px] leading-5 text-[color:var(--paper-secondary)]">{paperAgentReason(selected.exit.reason,ru)}</p>
             <p className="mt-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">{exitProof==="MATCHED"?"SERVER DECISION MATCHED":"DECISION NOT IN RETAINED MARKS"}</p></>}
         </div>
       </div>
       <PaperStrategySimulator key={selected.id} trade={selected} cursor={cursor} ru={ru}
         controls={scenarioParams} onControlsChange={setScenarioParams} result={whatIf}/>
       <div className="flex items-start gap-2 rounded-xl border border-[var(--paper-border)] p-3 text-[11px] leading-6 text-[color:var(--paper-secondary)]">
         {lastMark?<ShieldCheck size={17} className="mt-1 shrink-0 text-[color:var(--paper-positive)]"/>:<ShieldAlert size={17} className="mt-1 shrink-0 text-[color:var(--paper-warning)]"/>}
         <span>{lastMark?<>{ru?"Последний доступный серверный факт: ":"Last retained server evidence: "}<b>{lastMark.decision}</b> · {paperAgentReason(lastMark.reason,ru)} · {shortTime(Date.parse(lastMark.slot))}</>:
           ru?"На этой точке нет сохранённого серверного решения. Ограничение журнала: последние 240 минутных наблюдений. Не выводим причину по будущим свечам.":
           "No retained server decision at this playback point. The dashboard returns only the last 240 minute marks; no attribution is inferred from future candles."}</span>
       </div>
       <p className="text-[10px] leading-6 text-[color:var(--paper-secondary)]">{ru?
         "REPLAY — только просмотр. Результат взят из сохранённого виртуального CLOSE, не вычислен из свечных OHLC. Биржевые свечи и минутные решения — разные источники. Не учитывает реальные очереди, доступную историческую ликвидность или фактическое исполнение.":
         "REPLAY is read-only. Outcome comes from the saved modeled CLOSE, never candle-derived P&L. Exchange OHLC and retained minute decisions are distinct evidence streams. Historical order-book execution is not verified."}</p>
     </div>:null}
   </div>
 </section>;
}
