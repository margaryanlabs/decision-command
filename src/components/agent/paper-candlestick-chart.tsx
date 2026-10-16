import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { BarChart3, CandlestickChart, ChartNoAxesCombined, CircleHelp, Expand, Minimize2, MoveLeft, MoveRight, Plus, Minus, RefreshCw, ShieldCheck, Waves } from "lucide-react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import { visiblePaperLevels, type PaperPositionView } from "@/domain/paper-position-view";

type Interval = "1m" | "5m" | "15m" | "1h" | "4h" | "1d";
type ChartMode = "CANDLES" | "LINE";
type Indicator = "EMA20" | "EMA50" | "BB20";
type TradeMarker = { side: string; created_at: string; modeled_price: number; reason?: string };
type Source = { symbol: string; interval: Interval; rows: Candle[]; fetchedAt: number; error: boolean };
const INTERVALS: Interval[] = ["1m", "5m", "15m", "1h", "4h", "1d"];
const SPAN: Record<Interval, number> = { "1m": 60_000, "5m": 300_000, "15m": 900_000, "1h": 3_600_000, "4h": 14_400_000, "1d": 86_400_000 };
const GREEN = "#77c2a2";
const RED = "#e38e8b";
const fmt = (n: number) => new Intl.NumberFormat("en-US", {maximumFractionDigits: n < 10 ? 4 : n < 100 ? 3 : 2}).format(n);
const compact = (n: number) => new Intl.NumberFormat("en-US", {notation:"compact", maximumFractionDigits:1}).format(n);

/** Only display individually verified, completed venue bars; never synthesize missing history. */
export function verifiedPaperCandles(rows: readonly Candle[], now: number, interval: Interval): Candle[] {
  if (!Number.isFinite(now) || !Array.isArray(rows)) return [];
  const period = SPAN[interval];
  const valid = rows.filter(c => Number.isFinite(c.openTime) && Number.isFinite(c.closeTime) &&
    c.openTime >= now - period * 501 && c.openTime < now &&
    c.closeTime >= c.openTime && c.closeTime <= now &&
    [c.open, c.high, c.low, c.close].every(v => Number.isFinite(v) && v > 0) &&
    c.low <= Math.min(c.open, c.close) && c.high >= Math.max(c.open, c.close) &&
    c.high >= c.low && Number.isFinite(c.volume) && c.volume >= 0);
  const indexed = new Map<number, Candle>();
  valid.sort((a,b) => a.openTime - b.openTime).forEach(c => indexed.set(c.openTime,c));
  return Array.from(indexed.values()).slice(-180);
}

/** Leave gaps and pre-warmup periods unplotted; no invented EMA points. */
function ema(rows: readonly Candle[], period: number, intervalMs: number): Array<number | null> {
  const result: Array<number | null> = [];
  let previous: number | null = null;
  let count = 0;
  let seed = 0;
  for (let i = 0; i < rows.length; i++) {
    if (i > 0 && rows[i]!.openTime - rows[i - 1]!.openTime !== intervalMs) {previous = null; count = 0; seed = 0;}
    const close = rows[i]!.close;
    count++;
    if (count < period) {seed += close; result.push(null); continue;}
    if (count === period) {previous = (seed + close) / period; result.push(previous); continue;}
    previous = previous! + (2 / (period + 1)) * (close - previous!);
    result.push(previous);
  }
  return result;
}

export function PaperCandlestickChart({ symbol, fills = [], position = null, draftStopPrice=null, draftTargetPrice=null, onDraftPrice, ru }: {
  symbol: string; fills?: TradeMarker[]; position?: PaperPositionView|null;
  draftStopPrice?:number|null;draftTargetPrice?:number|null;
  onDraftPrice?:(kind:"STOP"|"TARGET",price:number)=>void; ru: boolean;
}) {
  const [interval, setInterval] = useState<Interval>("15m");
  const [mode, setMode] = useState<ChartMode>("CANDLES");
  const [showVolume, setShowVolume] = useState(true);
  const [indicators, setIndicators] = useState<Indicator[]>(["EMA20"]);
  const [barCount, setBarCount] = useState(72);
  const [rightOffset, setRightOffset] = useState(0);
  const [focus, setFocus] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [dragLevel,setDragLevel]=useState<"STOP"|"TARGET"|null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const [refreshId, setRefreshId] = useState(0);
  const [source, setSource] = useState<Source>({symbol, interval, rows: [], fetchedAt: 0, error: false});

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const rows = await fetchCandles(symbol, interval, 181);
        if (!cancelled) setSource({symbol, interval, rows: verifiedPaperCandles(rows, Date.now(), interval), fetchedAt: Date.now(), error:false});
      } catch {
        if (!cancelled) setSource({symbol, interval, rows:[], fetchedAt:Date.now(), error:true});
      }
    };
    setHover(null);
    setRightOffset(0);
    setSource({symbol, interval, rows:[], fetchedAt:0, error:false});
    void load();
    const timer = window.setInterval(() => {setClock(Date.now());void load();},60_000);
    return () => {cancelled = true;window.clearInterval(timer);};
  }, [symbol, interval, refreshId]);

  const history = source.symbol === symbol && source.interval === interval ? source.rows : [];
  // Pan and zoom only viewport the actual observed candles, never synthesize missing history.
  const first = Math.max(0, history.length-rightOffset-barCount);
  const lastExclusive = Math.max(0,history.length-rightOffset);
  const rows = history.slice(first,lastExclusive);
  const ready = rows.length >= 8;
  useEffect(()=>{
    if(!focus)return;
    const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape")setFocus(false);};
    document.addEventListener("keydown",onKey);
    const previous=document.body.style.overflow;
    document.body.style.overflow="hidden";
    return ()=>{document.removeEventListener("keydown",onKey);document.body.style.overflow=previous;};
  },[focus]);
  const historicalWindow=rightOffset>0;
  const stale = ready && !historicalWindow && clock - rows[rows.length-1]!.closeTime > SPAN[interval] + 3*60_000;
  const last = rows.at(-1);
  const selectedIndex = ready ? Math.max(0,Math.min(rows.length-1,hover ?? rows.length-1)) : -1;
  const selected = selectedIndex >= 0 ? rows[selectedIndex] : null;
  const plotted = useMemo(() => {
    if (rows.length < 8) return null;
    const lo = Math.min(...rows.map(c => c.low));
    const hi = Math.max(...rows.map(c => c.high));
    const range = Math.max(hi-lo,hi*.0005);
    const min = lo-range*.1;
    const max = hi+range*.1;
    const priceY = (p: number) => 48 + (max-p)/(max-min)*276;
    const x = (i: number) => 30 + (i+.5)*956/rows.length;
    const width = Math.max(2.2,Math.min(12,956/rows.length*.62));
    const maxVolume = Math.max(...rows.map(c => c.volume),1);
    const moving20 = ema(rows,20,SPAN[interval]);
    const moving50 = ema(rows,50,SPAN[interval]);
    // Source-close Bollinger(20), no interpolation across missing exchange bars.
    const upper: Array<number|null> = [], lower: Array<number|null> = [];
    for(let i=0;i<rows.length;i++){
      if(i<19 || rows[i]!.openTime-rows[i-19]!.openTime!==19*SPAN[interval]){
        upper.push(null);lower.push(null);continue;
      }
      const window=rows.slice(i-19,i+1).map(c=>c.close);
      const mean=window.reduce((sum,n)=>sum+n,0)/20;
      const sigma=Math.sqrt(window.reduce((sum,n)=>sum+(n-mean)**2,0)/20);
      upper.push(mean+2*sigma);lower.push(Math.max(0,mean-2*sigma));
    }
    const buildPath = (values: Array<number|null>) => {
      let result = "";
      for(let i=0;i<values.length;i++) {
        const value=values[i];
        if(value == null){continue;}
        const starts=i===0||values[i-1]===null;
        result += (starts ? "M" : "L") + x(i).toFixed(2) + " " + priceY(value).toFixed(2) + " ";
      }
      return result;
    };
    return {min,max,priceY,x,width,maxVolume,ma20:buildPath(moving20),ma50:buildPath(moving50),bbUp:buildPath(upper),bbLow:buildPath(lower)};
  },[rows,interval]);

  // Only overlay the live open SERVER paper position on the newest candle window.
  // A historical pan cannot turn today's triggers into old exchange orders.
  const overlayPosition=position?.symbol===symbol?position:null;
  const levels=visiblePaperLevels(overlayPosition,plotted,!historicalWindow).map(level=>
    level.name==="STOP"&&draftStopPrice!==null?{...level,price:draftStopPrice}:
    level.name==="TARGET"&&draftTargetPrice!==null?{...level,price:draftTargetPrice}:level
  ).filter(level=>plotted!==null&&level.price>=plotted.min&&level.price<=plotted.max);
  const editable=Boolean(overlayPosition&&onDraftPrice&&!historicalWindow);
  function moveLevel(event:PointerEvent<SVGSVGElement>){
    if(!dragLevel||!editable||!plotted||!overlayPosition||!onDraftPrice)return false;
    const rect=event.currentTarget.getBoundingClientRect();
    const y=(event.clientY-rect.top)/rect.height*452;
    const candidate=plotted.max-(y-48)/276*(plotted.max-plotted.min);
    const entry=overlayPosition.entryPrice;
    const short=overlayPosition.positionSide==="SHORT";
    const min=short
      ?(dragLevel==="STOP"?entry*1.0025:entry*.90)
      :(dragLevel==="STOP"?entry*.97:entry*1.0025);
    const max=short
      ?(dragLevel==="STOP"?entry*1.03:entry*.9975)
      :(dragLevel==="STOP"?entry*.9975:entry*1.10);
    if(!Number.isFinite(candidate))return true;
    onDraftPrice(dragLevel,Math.max(min,Math.min(max,candidate)));
    return true;
  }
  const change = ready ? ((last!.close / rows[0]!.open)-1)*100 : null;
  const recentTime = last?.closeTime ? new Date(last.closeTime).toLocaleString(ru?"ru-RU":"en-US",{hour:"2-digit",minute:"2-digit",timeZone:"UTC"})+" UTC" : "—";
  const label = (at: number) => new Date(at).toLocaleString(ru?"ru-RU":"en-US",{day:"2-digit",month:"short",hour:interval==="1d"?undefined:"2-digit",minute:interval==="1d"?undefined:"2-digit",timeZone:"UTC"});
  function toggle(v: Indicator) {setIndicators(prev => prev.includes(v)?prev.filter(x=>x!==v):[...prev,v]);}
  function onMove(event: PointerEvent<SVGSVGElement>) {
    if(moveLevel(event))return;
    if (!plotted || rows.length < 1) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * 1080;
    setHover(Math.max(0,Math.min(rows.length-1,Math.floor((x-30)/956*rows.length))));
  }
  const step=Math.max(10,Math.round(barCount*.5));
  const older=()=>{setRightOffset(v=>Math.min(Math.max(0,history.length-barCount),v+step));setHover(null);};
  const newer=()=>{setRightOffset(v=>Math.max(0,v-step));setHover(null);};
  const zoomIn=()=>{setBarCount(v=>Math.max(24,v-20));setRightOffset(0);setHover(null);};
  const zoomOut=()=>{setBarCount(v=>Math.min(180,v+20));setRightOffset(0);setHover(null);};
  return <section aria-label={ru?"Рыночный свечной терминал":"Market candle terminal"} className={"paper-chart-window relative min-w-0 overflow-hidden rounded-[24px] border border-[var(--paper-border)] bg-[var(--paper-panel)] shadow-[0_22px_70px_rgba(0,0,0,.18)] "+(focus?"paper-chart-window--focus flex flex-col":"")}>
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[.075] px-4 py-4 sm:px-6">
      <div className="flex min-w-0 items-start gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[.04] text-[color:var(--paper-secondary)]"><CandlestickChart size={22}/></div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[color:var(--paper-secondary)]">VETO / MARKET TERMINAL <span className="mx-1 text-[color:var(--paper-secondary)]">·</span> {ru?"ИСТОРИЧЕСКИЕ СВЕЧИ":"HISTORICAL CANDLES"}</p>
          <div className="mt-1 flex flex-wrap items-baseline gap-3">
            <h3 className="font-mono text-[clamp(1.35rem,2.5vw,2rem)] font-semibold tracking-[-.045em] text-[color:var(--paper-secondary)]">{symbol} / USD</h3>
            {ready && <strong className="font-mono text-sm text-[color:var(--paper-ink)]">{fmt(last!.close)}</strong>}
            {change!==null && <span className={"text-xs font-bold "+(change>=0?"text-[color:var(--paper-positive)]":"text-[color:var(--paper-negative)]")}>{change>=0?"+":""}{change.toFixed(2)}%</span>}
          </div>
          <p className="mt-1 text-[10px] text-[color:var(--paper-secondary)]">HYPERLIQUID · CANDLE SNAPSHOT · {ru?"Только закрытые свечи":"Completed exchange bars only"}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className={"inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-[10px] font-semibold "+(!ready?"border-amber-300/15 bg-amber-300/[.05] text-[color:var(--paper-warning)]":stale?"border-amber-300/15 bg-amber-300/[.05] text-[color:var(--paper-warning)]":"border-emerald-300/15 bg-emerald-300/[.05] text-[color:var(--paper-positive)]")}>
          <span className={"size-1.5 rounded-full "+(ready&&!stale?"bg-emerald-300":"bg-amber-300")}/>{!ready?"UNAVAILABLE":historicalWindow?"HISTORICAL":stale?"HISTORY STALE":"OBSERVED"} 
        </span>
        <button type="button" onClick={()=>setRefreshId(v=>v+1)} aria-label={ru?"Обновить свечи":"Refresh candles"} className="grid size-10 place-items-center rounded-lg border border-white/10 text-[color:var(--paper-secondary)] transition hover:bg-white/[.06]"><RefreshCw size={15}/></button>
        <button type="button" aria-label={focus?(ru?"Выйти из фокус-режима":"Exit focus mode"):(ru?"Увеличить график":"Focus chart")} onClick={()=>setFocus(v=>!v)} className="grid size-10 place-items-center rounded-lg border border-[var(--paper-border)] text-[color:var(--paper-secondary)] hover:bg-white/[.07]">{focus?<Minimize2 size={17}/>:<Expand size={17}/>}</button>
      </div>
    </header>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.06] px-4 py-3 sm:px-6">
      <div className="flex flex-wrap items-center gap-1" aria-label={ru?"Таймфрейм":"Candle interval"}>
        {INTERVALS.map(value=><button key={value} type="button" aria-pressed={interval===value} onClick={()=>setInterval(value)} className={"min-h-9 rounded-lg px-3 font-mono text-xs transition "+(interval===value?"border border-[var(--paper-accent-border)]/45 bg-[var(--paper-accent-muted)] text-[color:var(--paper-ink)] shadow-[0_0_18px_rgba(119,170,194,.09)]":"border border-transparent text-[color:var(--paper-secondary)] hover:bg-white/[.06]")}>{value.toUpperCase()}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-1 text-xs">
        <button type="button" aria-pressed={mode==="CANDLES"} onClick={()=>setMode("CANDLES")} className={"inline-flex min-h-9 items-center gap-2 rounded-lg px-3 "+(mode==="CANDLES"?"bg-white/10 text-[color:var(--paper-ink)]":"text-[color:var(--paper-secondary)] hover:bg-white/[.05]")}><CandlestickChart size={14}/>{ru?"Свечи":"Candles"}</button>
        <button type="button" aria-pressed={mode==="LINE"} onClick={()=>setMode("LINE")} className={"inline-flex min-h-9 items-center gap-2 rounded-lg px-3 "+(mode==="LINE"?"bg-white/10 text-[color:var(--paper-ink)]":"text-[color:var(--paper-secondary)] hover:bg-white/[.05]")}><ChartNoAxesCombined size={14}/>{ru?"Линия":"Line"}</button>
        <button type="button" aria-pressed={showVolume} onClick={()=>setShowVolume(v=>!v)} className={"inline-flex min-h-9 items-center gap-2 rounded-lg px-3 "+(showVolume?"bg-white/[.075] text-[color:var(--paper-secondary)]":"text-[color:var(--paper-secondary)]")}><BarChart3 size={14}/>{ru?"Объём":"Volume"}</button>
        {(["EMA20","EMA50","BB20"] as Indicator[]).map(value=><button type="button" key={value} aria-pressed={indicators.includes(value)} onClick={()=>toggle(value)} className={"min-h-9 rounded-lg border px-3 font-mono text-[11px] "+(indicators.includes(value)?"border-[var(--paper-accent-border)]/40 bg-[var(--paper-accent-muted)] text-[color:var(--paper-secondary)]":"border-white/10 text-[color:var(--paper-secondary)]")}>{value}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label={ru?"Масштаб и навигация по свечам":"Candle chart zoom and pan"}>
        <button type="button" onClick={older} disabled={history.length<=barCount || rightOffset>=Math.max(0,history.length-barCount)} className="paper-chart-tool" aria-label={ru?"Более ранние свечи":"Older candles"}><MoveLeft size={15}/></button>
        <button type="button" onClick={newer} disabled={rightOffset===0} className="paper-chart-tool" aria-label={ru?"Более новые свечи":"Newer candles"}><MoveRight size={15}/></button>
        <span className="px-2 font-mono text-[10px] text-[color:var(--paper-secondary)]">{rows.length}/{history.length} {ru?"свечей":"bars"}</span>
        <button type="button" onClick={zoomOut} disabled={barCount>=180} className="paper-chart-tool" aria-label={ru?"Отдалить свечи":"Zoom out"}><Minus size={15}/></button>
        <button type="button" onClick={zoomIn} disabled={barCount<=24} className="paper-chart-tool" aria-label={ru?"Приблизить свечи":"Zoom in"}><Plus size={15}/></button>
        <button type="button" onClick={()=>{setRightOffset(0);setBarCount(72);setHover(null);}} className="ml-1 rounded-lg border border-[var(--paper-border)] px-2.5 py-2 text-[10px] text-[color:var(--paper-secondary)] hover:bg-white/[.05]">{ru?"Сброс":"Reset"}</button>
      </div>
    </div>
    <div className={"relative min-w-0 "+(focus?"paper-chart-focus-visual flex-1 overflow-auto":"")}>
      {ready && selected && <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-white/[.06] bg-[var(--paper-panel-deep)] px-5 py-3 font-mono text-[11px]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[color:var(--paper-secondary)]">{label(selected.openTime)}</span>
          <span className="text-[color:var(--paper-secondary)]">O <b className="text-[color:var(--paper-ink)]">{fmt(selected.open)}</b></span>
          <span className="text-[color:var(--paper-secondary)]">H <b className="text-[color:var(--paper-ink)]">{fmt(selected.high)}</b></span>
          <span className="text-[color:var(--paper-secondary)]">L <b className="text-[color:var(--paper-ink)]">{fmt(selected.low)}</b></span>
          <span className="text-[color:var(--paper-secondary)]">C <b className="text-[color:var(--paper-ink)]">{fmt(selected.close)}</b></span>
        </div>
        <span className="text-[color:var(--paper-secondary)]">VOL <b className="text-[color:var(--paper-secondary)]">{compact(selected.volume)}</b></span>
      </div>}
      {!ready ? <div className="flex h-[390px] flex-col items-center justify-center gap-3 px-6 text-center sm:h-[480px]">
        <Waves size={32} className="text-[color:var(--paper-secondary)]"/>
        <p className="text-sm font-semibold text-[color:var(--paper-secondary)]">{source.error?(ru?"История свечей сейчас недоступна":"Candle history unavailable"):(ru?"Получаем настоящие свечи...":"Loading observed candles...")}</p>
        <p className="max-w-md text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?"Источник Hyperliquid. При ошибке не подменяем реальные данные демонстрационным графиком.":"Source: Hyperliquid. No demonstration chart is substituted when venue history cannot be retrieved."}</p>
      </div> : <div className="overflow-x-auto overscroll-x-contain"><div className="min-w-[660px] px-2 pb-2 sm:px-4">
        <svg viewBox="0 0 1080 452" preserveAspectRatio="xMidYMid meet" role="img" aria-label={(ru?"Свечи и объёмы":"Candles and volume")+" "+symbol+" "+interval} className="w-full select-none" onPointerMove={onMove} onPointerUp={()=>setDragLevel(null)} onPointerCancel={()=>setDragLevel(null)} onPointerLeave={()=>{if(!dragLevel)setHover(null);}}>
          <defs>
            <linearGradient id="paper-chart-panel-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--paper-chart-top)" stopOpacity=".9"/><stop offset="1" stopColor="var(--paper-chart-bottom)" stopOpacity=".3"/></linearGradient>
            <clipPath id="paper-chart-price-clip"><rect x="26" y="45" width="964" height="286"/></clipPath>
          </defs>
          <rect x="22" y="36" width="974" height="392" fill="url(#paper-chart-panel-shade)"/>
          {Array.from({length:6},(_,i)=>{const value=plotted!.max-(plotted!.max-plotted!.min)*i/5;const y=plotted!.priceY(value);return <g key={"grid"+i}><line x1="24" y1={y} x2="1002" y2={y} stroke="var(--paper-grid)" strokeOpacity=".46" strokeDasharray="2 6"/><text x="1009" y={y+4} fontSize="11" fontFamily="monospace" fill="var(--paper-axis)">{fmt(value)}</text></g>;})}
          {Array.from({length:7},(_,i)=>{const index=Math.min(rows.length-1,Math.round((rows.length-1)*i/6));const x=plotted!.x(index);return <g key={"x"+i}><line x1={x} y1="41" x2={x} y2="422" stroke="var(--paper-grid)" strokeOpacity=".34"/><text x={x} y="444" fontSize="10.5" fill="var(--paper-axis)" textAnchor="middle">{label(rows[index]!.openTime)}</text></g>;})}
          <g clipPath="url(#paper-chart-price-clip)">
            {mode==="CANDLES" && rows.map((c,i)=>{const x=plotted!.x(i), color=c.close>=c.open?"var(--paper-candle-positive)":"var(--paper-candle-negative)";const a=plotted!.priceY(c.open),b=plotted!.priceY(c.close);return <g key={c.openTime}><line x1={x} y1={plotted!.priceY(c.high)} x2={x} y2={plotted!.priceY(c.low)} stroke={color} strokeWidth="1.5"/><rect x={x-plotted!.width/2} y={Math.min(a,b)} width={plotted!.width} height={Math.max(1.5,Math.abs(a-b))} fill={color} rx=".8"/></g>;})}
            {mode==="LINE" && <path d={rows.map((c,i)=>(i?"L":"M")+plotted!.x(i).toFixed(1)+" "+plotted!.priceY(c.close).toFixed(1)).join(" ")} fill="none" stroke="var(--paper-line)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round"/>}
            {indicators.includes("EMA20") && plotted!.ma20 && <path d={plotted!.ma20} fill="none" stroke="var(--paper-line)" strokeWidth="1.55" opacity=".95"/>}
            {indicators.includes("EMA50") && plotted!.ma50 && <path d={plotted!.ma50} fill="none" stroke="var(--paper-line-alt)" strokeWidth="1.55" opacity=".92"/>}
            {indicators.includes("BB20") && plotted!.bbUp && <g><path d={plotted!.bbUp} fill="none" stroke="var(--paper-axis)" strokeWidth="1.1" strokeDasharray="5 4" opacity=".85"/><path d={plotted!.bbLow} fill="none" stroke="var(--paper-axis)" strokeWidth="1.1" strokeDasharray="5 4" opacity=".85"/></g>}
            {fills.filter(f=>["BUY","CLOSE","SELL_SHORT","BUY_TO_COVER"].includes(f.side)).slice(-80).map((f,i)=>{const time=Date.parse(f.created_at);if(!Number.isFinite(time))return null;const index=rows.findIndex(c=>c.openTime<=time && c.openTime+SPAN[interval]>time);if(index<0)return null;const c=rows[index]!,buy=f.side==="BUY"||f.side==="BUY_TO_COVER",x=plotted!.x(index),y=buy?plotted!.priceY(c.low)+16:plotted!.priceY(c.high)-16;return <g key={f.created_at+f.side+i}><circle cx={x} cy={y} r="9.5" fill={buy?"#1d5145":"#603b43"} stroke={buy?GREEN:RED} strokeWidth="1.5"/><text x={x} y={y+3.5} textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">{buy?"B":"S"}</text></g>})}
            {levels.map(level=>{
              const y=plotted!.priceY(level.price);
              const stroke=level.tone==="risk"?"#e98989":level.tone==="reward"?"#65c99c":"#d8d8d8";
              const canDrag=editable&&level.name!=="ENTRY";
              const saved=level.name==="STOP"?overlayPosition?.stopTrigger:overlayPosition?.targetTrigger;
              const isDraft=canDrag&&saved!==undefined&&Math.abs(level.price-saved)>Math.max(1e-8,saved*1e-7);
              return <g key={"model"+level.name} aria-label={"Paper "+level.name+" model price "+fmt(level.price)}
                style={{cursor:canDrag?"ns-resize":"default",touchAction:"none"}}
                onPointerDown={canDrag?(event)=>{
                  event.preventDefault();
                  event.currentTarget.ownerSVGElement?.setPointerCapture(event.pointerId);
                  setDragLevel(level.name as "STOP"|"TARGET");
                }:undefined}>
                <line x1="27" x2="994" y1={y} y2={y} stroke={stroke} strokeWidth="1.5" strokeOpacity=".94" strokeDasharray={isDraft?"2 3":level.name==="ENTRY"?"5 4":"7 5"}/>
                <rect x="33" y={y-12} width={isDraft?151:130} height="24" rx="5" fill="var(--paper-chart-bottom)" stroke={stroke} strokeOpacity=".7"/>
                <text x="40" y={y+4} fill={stroke} fontSize="10" fontWeight="700" fontFamily="monospace">{isDraft?"DRAFT ":canDrag?"↕ ":""}{level.name==="TARGET"?"TP":level.name} · {fmt(level.price)}</text>
                {canDrag&&<rect x="31" y={y-14} width={isDraft?155:132} height="28" fill="transparent" />}
              </g>;
            })}
            {hover !== null && selected && <g><line x1={plotted!.x(selectedIndex)} x2={plotted!.x(selectedIndex)} y1="43" y2="424" stroke="var(--paper-crosshair)" strokeOpacity=".55" strokeDasharray="4 5"/><line x1="25" x2="997" y1={plotted!.priceY(selected.close)} y2={plotted!.priceY(selected.close)} stroke="var(--paper-crosshair)" strokeOpacity=".35" strokeDasharray="4 5"/></g>}
          </g>
          {showVolume && rows.map((c,i)=>{const vHeight=c.volume/plotted!.maxVolume*59;return <rect key={"vol"+c.openTime} x={plotted!.x(i)-plotted!.width/2} y={422-vHeight} width={plotted!.width} height={vHeight} fill={c.close>=c.open?GREEN:RED} opacity=".42"/>;})}
          {last && <g><line x1="25" x2="995" y1={plotted!.priceY(last.close)} y2={plotted!.priceY(last.close)} stroke={last.close>=last.open?"var(--paper-candle-positive)":"var(--paper-candle-negative)"} strokeDasharray="3 4" strokeOpacity=".7"/><rect x="996" y={plotted!.priceY(last.close)-11} width="80" height="22" rx="4" fill={last.close>=last.open?"#264c43":"#543840"}/><text x="1035" y={plotted!.priceY(last.close)+4} fill="#e8f4ef" textAnchor="middle" fontSize="10.5" fontWeight="700">{fmt(last.close)}</text></g>}
          <text x="29" y="24" fill="var(--paper-axis)" fontSize="12" fontWeight="600">HYPERLIQUID / {interval.toUpperCase()} / USD</text>
          <text x="990" y="24" fill={stale?"var(--paper-warning)":"var(--paper-positive)"} fontSize="11" textAnchor="end">{historicalWindow?"HISTORICAL":stale?"DELAYED":"CLOSED"} · {recentTime}</text>
        </svg>
      </div></div>}
    </div>
    <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[.07] px-4 py-3 text-[10px] leading-5 text-[color:var(--paper-secondary)] sm:px-6">
      <span className="inline-flex items-center gap-2"><ShieldCheck size={13} className="text-[color:var(--paper-positive)]"/> {ru?"Реальные биржевые OHLCV · график только для анализа · исполнение агента моделируется отдельно":"Observed exchange OHLCV · read-only chart · agent uses separately modeled executions"}</span>
      <span className="inline-flex items-center gap-1"><CircleHelp size={12}/>{overlayPosition
        ? ru?"ENTRY / STOP / TP — только пороги серверной модели, НЕ биржевые ордера":"ENTRY / STOP / TP are server-model triggers, NOT exchange orders"
        : ru?"Метки B/S — только записанные виртуальные сделки":"B/S markers = recorded virtual fills"}</span>
    </footer>
  </section>;
}
