import { createPortal } from "react-dom";
import { ComparisonDock, EvidenceQuestions, MarketTrace } from "./veto-terminal-insights";
import { isTerminalTimeframe } from "@/domain/chart-timeframe-preferences";
import { analyzeChartStructure } from "@/domain/veto-charts-structure";
import type {ChartContext, ChartIntelligenceObject} from "@/domain/chart-intelligence";
import { useContext,useCallback,useEffect, useId, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {VetoChartsCanvas} from "./veto-charts-canvas";
import {analyzeNativeFixedChart} from "@/domain/auto-chart-analysis";
import {chartObjectFocusViewport,sameChartViewport,type ChartViewport} from "@/domain/chart-viewport";
import type {ChartStudy} from "@/domain/chart-studies";
import {ChevronDown,Maximize2,Minimize2,List} from "lucide-react";
import { fetchCandles, fetchHyperliquidCandleHistory, type Candle } from "@/data/market/market-intelligence";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import { isChartCloseCurrent, isChartSourceFetchRecent, nextChartCandlePollDelay } from "@/domain/chart-source-receipt";
import {
  CHART_WORKSPACE_KEY, WORKSPACE_INTERVALS, WORKSPACE_PANE_RANGES, WORKSPACE_PANE_STUDIES, canReadWorkspaceCandle,
  readChartWorkspace, reuseWorkspaceCandles, alignWorkspaceComparison, planWorkspaceComparisonSources, prepareWorkspaceBarLookup, workspacePaneWindow, workspacePlotBarAt, workspaceTechnicalSummary, workspaceMarketVenue, workspacePaneViewport, updateWorkspacePaneViewport, workspaceWindow, workspaceHistoryLimits, type ChartWorkspace, type WorkspacePane, type WorkspaceInterval,type WorkspaceCursorOwner,
} from "@/domain/chart-workspace";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";
import { NATIVE_FIXED_CHART_INTERVALS } from "@/domain/chart-native-intervals";
import { calculateChartStudy, studyPath } from "@/domain/chart-studies";
import {miniPlotRange} from "@/domain/chart-mini-plot-range";
import { compareClosedChartReturns } from "@/domain/chart-relative-performance";
import { formatVetoPrice } from "@/domain/veto-price-format";
import {DRAWING_TOOLS,isDrawingKind,supportsSharedDrawingHistory,supportsResearchDrawingHistory,applyDrawingHistoryAction,applySharedDrawingAction,drawingHistoryKey,MAX_DRAWINGS_PER_MARKET,MAX_DRAWINGS_TOTAL,type DrawingHistories,type DrawingTool,type SharedDrawingAction,type ManualChartDrawing,type DrawingPoint} from "@/domain/chart-drawings";
import {useResearchDrawings} from "./veto-chart-research-drawings";
import "./veto-chart-workspace.css";

type SharedDrawingAccess={histories:DrawingHistories;setHistories:Dispatch<SetStateAction<DrawingHistories>>;ready:boolean;magnet:boolean};

export function useChartWorkspace(): [ChartWorkspace, Dispatch<SetStateAction<ChartWorkspace>>, "pending"|"saved"|"unavailable"] {
  const [ready, setReady] = useState(false);
  const [workspace, setWorkspace] = useState(() => readChartWorkspace(null));
  const [savedSnapshot,setSavedSnapshot]=useState<string|null>(null);
  const [saveFailed,setSaveFailed]=useState(false);
  const storedRef=useRef<string|null|undefined>(undefined);
  const serialized=JSON.stringify(workspace);
  useEffect(() => {
    try {
      const raw=localStorage.getItem(CHART_WORKSPACE_KEY);
      setWorkspace(readChartWorkspace(JSON.parse(raw ?? "null")));
      storedRef.current=raw;
    } catch {
      storedRef.current=undefined;
      setSaveFailed(true);
    }
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      const baseline=storedRef.current;
      if(baseline===undefined||localStorage.getItem(CHART_WORKSPACE_KEY)!==baseline)throw new Error("WORKSPACE_STORE_CONFLICT");
      localStorage.setItem(CHART_WORKSPACE_KEY, serialized);
      if(localStorage.getItem(CHART_WORKSPACE_KEY)!==serialized)throw new Error("WORKSPACE_SAVE_UNVERIFIED");
      storedRef.current=serialized;
      setSavedSnapshot(serialized);setSaveFailed(false);
    } catch { storedRef.current=undefined;setSavedSnapshot(null);setSaveFailed(true); }
  }, [ready, serialized]);
  return [workspace, setWorkspace, saveFailed?"unavailable":savedSnapshot===serialized?"saved":"pending"];
}

type CandleSnapshot = { rows: Candle[]; status: "loading" | "current" | "unavailable" | "stale"; fetchedAt?:number; scope?:string };
const loading: CandleSnapshot = { rows: [], status: "loading" };

function ComparisonPaneControls({pane,markets,onChange,ru,shared=false}:{pane:WorkspacePane;markets:readonly VetoMarket[];onChange:(pane:WorkspacePane)=>void;ru:boolean;shared?:boolean}){
  const inputId=useId();
  return <header className={shared?"vcd-active-pane-controls":undefined} data-vcd-active-pane-controls={shared?"true":undefined}>
      <label htmlFor={inputId}>{ru ? "Рынок" : "Market"}</label>
      <select id={inputId} aria-label={ru?"Рынок сравнения":"Comparison market"} value={pane.market ?? ""} onChange={event => onChange({ ...pane, market: event.target.value || null, end: undefined })}>
        <option value="">{ru ? "Основной рынок" : "Primary market"}</option>
        {pane.market && !markets.some(item => item.coin === pane.market) &&
          <option disabled value={pane.market}>{pane.market}</option>}
        {markets.map(item => <option key={item.coin} value={item.coin}>
          {item.base}/{item.quote} · {item.venue} {item.kind === "spot" ? "Spot" : "Perp"}
        </option>)}
      </select>
      <select aria-label={ru ? "Интервал сравнения" : "Comparison interval"} value={pane.interval}
        onChange={event => {
          const interval = WORKSPACE_INTERVALS.find(item => item === event.target.value);
          if (interval) onChange({ ...pane, interval, end: undefined });
        }}>
        {WORKSPACE_INTERVALS.map(interval => <option key={interval} value={interval}>{interval.toUpperCase()}</option>)}
      </select>
      <select aria-label={ru ? "Индикатор панели" : "Pane study"} value={pane.study ?? ""}
        onChange={event => onChange({ ...pane, study: WORKSPACE_PANE_STUDIES.find(study => study === event.target.value) })}>
        <option value="">{ru ? "Без индикатора" : "No study"}</option>
        <option value="ema20">EMA 20</option>
        <option value="sma50">SMA 50</option>
      </select>
    </header> ;
}


export function useComparisonCandles(symbol: string | null, interval: WorkspaceInterval, enabled: boolean, limit=120): CandleSnapshot {
  const scope=JSON.stringify([symbol,interval,limit]);
  const [snapshot, setSnapshot] = useState<CandleSnapshot>(loading);
  useEffect(() => {
    if (!enabled || !symbol) return;
    const market = symbol;
    setSnapshot({...loading,scope});
    const markUnavailable=(previous:CandleSnapshot):CandleSnapshot=>previous.scope===scope?
      {...previous,status:previous.rows.length?"stale":"unavailable"}:{...loading,scope,status:"unavailable"};
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelRequest: (() => void) | undefined;
    let backoffUntil = 0;
    let running = false;
    let latest: number | null = null;
    async function poll() {
      if (cancelled || running) return;
      if (document.hidden || !navigator.onLine) {
        setSnapshot(markUnavailable);
        timer = setTimeout(poll, 15_000);
        return;
      }
      const remaining = backoffUntil - Date.now();
      if (remaining > 0) {
        timer = setTimeout(poll, remaining);
        return;
      }
      running = true;
      const requestedAt = Date.now();
      const request = new AbortController();
      // Abort is advisory: a stalled transport must not hold the workspace
      // (including extended-timeframe research) in a permanent loading state.
      let timeout: ReturnType<typeof setTimeout> | undefined;
      const deadline = new Promise<never>((_, reject) => {
        cancelRequest = () => {
          clearTimeout(timeout);
          request.abort();
          reject(new Error("CHART_SOURCE_TIMEOUT"));
        };
        timeout = setTimeout(cancelRequest, 12_000);
      });
      let failed = false;
      try {
        const received = await Promise.race([
          limit>500&&!market.startsWith("BINANCE:")?fetchHyperliquidCandleHistory(market,interval,limit,request.signal):fetchCandles(market, interval, limit, request.signal),
          deadline,
        ]);
        if (cancelled) return;
        if (request.signal.aborted) throw new Error("Chart source timeout");
        if (received.some(bar=>!Number.isSafeInteger(bar.closeTime) ||
          (bar.closeTime<requestedAt&&!canReadWorkspaceCandle(bar,interval,requestedAt))))
          throw new Error("Malformed closed comparison candle");
        const rows = received.filter(bar => canReadWorkspaceCandle(bar, interval, requestedAt));
        if(rows.some((bar,i)=>i>0&&bar.closeTime<=rows[i-1]!.closeTime))
          throw new Error("Duplicate or unordered comparison candle");
        const next = rows.at(-1)?.closeTime ?? null;
        if (next === null || (latest !== null && next < latest)) throw new Error("Unconfirmed snapshot");
        latest = next;
        const fetchedAt=Date.now();
        const status = isChartCloseCurrent(next, interval, fetchedAt)&&!document.hidden&&navigator.onLine ? "current" : "stale";
        setSnapshot(previous=>({rows:reuseWorkspaceCandles(previous.rows,rows,previous.scope===scope),fetchedAt,scope,status}));
      } catch (error) {
        failed = true;
        const code = error instanceof Error ? error.message.match(/(?:HTTP_|info )(429|451)$/)?.[1] : undefined;
        if (code) backoffUntil = Date.now() + (code === "429" ? 120_000 : 300_000);
        if (!cancelled) setSnapshot(markUnavailable);
      } finally {
        clearTimeout(timeout);
        cancelRequest = undefined;
        running = false;
        if (!cancelled) {
          const now = Date.now();
          timer = setTimeout(poll, Math.max(nextChartCandlePollDelay(interval, now, latest, failed), backoffUntil - now));
        }
      }
    }
    const resume = () => {
      clearTimeout(timer);
      if(document.hidden||!navigator.onLine)setSnapshot(markUnavailable);
      void poll();
    };
    void poll();
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("offline", resume);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      cancelRequest?.();
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", resume);
    };
  }, [enabled, symbol, interval,limit,scope]);
  return enabled&&symbol&&snapshot.scope===scope?snapshot:loading;
}

const noop=()=>{};

/** UTC strings are exact close timestamps, including the final millisecond.
 * A form edits all anchors in one history transaction. */
function ComparisonDrawingCoordinates({drawing,observed,ru,onApply}:{drawing:ManualChartDrawing;observed:ReadonlySet<number>;ru:boolean;onApply:(points:DrawingPoint[])=>void}){
  const [fields,setFields]=useState(()=>drawing.points.map(p=>({time:new Date(p.time).toISOString(),price:String(p.price)})));
  const [error,setError]=useState(false);
  return <form className="vcd-pane-coordinate-editor" onSubmit={event=>{
    event.preventDefault();
    const points=fields.map(field=>({time:Date.parse(field.time),price:Number(field.price)}));
    const valid=points.every((p,i)=>Number.isSafeInteger(p.time)&&observed.has(p.time)&&new Date(p.time).toISOString()===fields[i]!.time&&Number.isFinite(p.price)&&p.price>0)&&new Set(points.map(p=>p.time)).size===points.length;
    setError(!valid);if(valid)onApply(points);
  }}>
    {fields.map((field,index)=><fieldset key={index}>
      <legend>{ru?"Опора":"Anchor"} {index+1}</legend>
      <label>UTC <input type="text" value={field.time} required spellCheck={false} onChange={e=>{const value=e.currentTarget.value;setFields(old=>old.map((p,i)=>i===index?{...p,time:value}:p));setError(false);}}/></label>
      <label>{ru?"Цена":"Price"} <input type="text" inputMode="decimal" value={field.price} required onChange={e=>{const value=e.currentTarget.value;setFields(old=>old.map((p,i)=>i===index?{...p,price:value}:p));setError(false);}}/></label>
    </fieldset>)}
    <small>{ru?"Используйте точное время закрытия свечи в формате ISO UTC.":"Use the exact candle close in ISO UTC format."}</small>
    {error&&<p role="alert">{ru?"Нужны разные доступные закрытия и положительные цены.":"Use distinct observed closes and positive prices."}</p>}
    <button type="submit">{ru?"Применить координаты":"Apply coordinates"}</button>
  </form>;
}

function ComparisonPane({ paneId,linked,pane, market, markets, onChange, onCursor, onJump, onLinkedLatest, sharedCursor, cursorOwner, endTime, snapshot, sourceKind, reference, ru, drawingAccess, reviewLayout=false,paneIndex=1,activePane=0,expandedPane=null,onActivate,onExpand,theme="dark",quad=false,showPriceGrid=true,showTimeGrid=true,inspectionBlocked=false }: {
  theme?:"dark"|"light";quad?:boolean;showPriceGrid?:boolean;showTimeGrid?:boolean;
  reviewLayout?:boolean;paneIndex?:number;activePane?:number;expandedPane?:number|null;inspectionBlocked?:boolean;
  onActivate?:(index:number)=>void;onExpand?:(index:number)=>void;
  drawingAccess?:SharedDrawingAccess|undefined;
  paneId:string; linked:boolean;
  pane: WorkspacePane; market: VetoMarket | null; markets: readonly VetoMarket[];
  onChange: (pane: WorkspacePane) => void;
  onCursor: (paneId:string,time: number | null) => void; onJump: (time: number) => void; onLinkedLatest:()=>void;
  sharedCursor: number | null; cursorOwner?:WorkspaceCursorOwner|null; endTime: number | null;
  snapshot:CandleSnapshot; sourceKind:"PRIMARY"|"FETCH"|"SHARED"|"UNAVAILABLE"; reference:{market:VetoMarket|null;interval:AutoChartInterval;rows:Candle[];ready:boolean;fetchedAt:number;endTime:number|null}; ru: boolean;
}) {
  const [cursor, setCursor] = useState<number | null>(null);
  const [showEvidence,setShowEvidence]=useState(false);
  const [selectedObject,setSelectedObject]=useState<string|null>(null);
  const [miniResearch,setMiniResearch]=useState(false);
  const [paneDrawingTool,setPaneDrawingTool]=useState<DrawingTool>("cursor");
  const [paneDrawingId,setPaneDrawingId]=useState<string|null>(null);
  const drawingManager=useRef<HTMLDetailsElement>(null);
  const [drawingManagerRequested,setDrawingManagerRequested]=useState(false);
  useEffect(()=>{setCursor(null);return()=>onCursor(paneId,null);},[paneId,linked,onCursor]);
  const { rows, status:rawStatus, fetchedAt } = snapshot;
  const paneEnd=pane.end,viewCount=pane.viewCount,bars=pane.bars;
  const { history, visible, start, count } = useMemo(() => workspacePaneWindow(rows,{market:null,interval:pane.interval,end:paneEnd,viewCount,...(bars===undefined?{}:{bars})},endTime),
    [rows,pane.interval,paneEnd,viewCount,bars,endTime]);
  const historical=pane.end!=null||endTime!=null;
  const [,setClock]=useState(()=>Date.now());
  useEffect(()=>{const timer=window.setInterval(()=>setClock(Date.now()),5000);return()=>window.clearInterval(timer);},[]);
  const observedAt=Date.now();
  const status=rawStatus==="current"&&(!isChartSourceFetchRecent(fetchedAt??0,observedAt)||!isChartCloseCurrent(rows.at(-1)?.closeTime??null,pane.interval,observedAt))?"stale":rawStatus;
  // Current-time admission above expires the receipt; calculation itself uses the stable receipt time.
  // Pointer movement must not recalculate technical evidence for unchanged candles.
  const summary=useMemo(()=>workspaceTechnicalSummary(history,market,pane.interval,status,historical,fetchedAt??0,fetchedAt??0),[history,market,pane.interval,status,historical,fetchedAt]);
  const displayedEvidence=useMemo(()=>showEvidence&&summary?summary.objects:[],[showEvidence,summary]);
  const activeEvidenceId=displayedEvidence.some(object=>object.id===selectedObject)?selectedObject:null;
  useEffect(()=>{if(selectedObject!==activeEvidenceId)setSelectedObject(activeEvidenceId);},[selectedObject,activeEvidenceId]);
  // The professional full SVG plot has its own admitted studies. Do not
  // build the auxiliary mini-chart until that pane's mini-chart is visible.
  const miniPlotVisible=visible.length>0&&(!reviewLayout||(miniResearch&&activePane===paneIndex));
  const values = useMemo(() => miniPlotVisible&&pane.study
    ? calculateChartStudy(history, NATIVE_FIXED_CHART_INTERVALS[pane.interval], pane.study === "ema20"
      ? { id: "ema", period: 20 } : { id: "sma", period: 50 })[0] ?? [] : [], [miniPlotVisible,history, pane.interval, pane.study]);
  const {low,high,range}=useMemo(()=>miniPlotVisible?miniPlotRange(visible,values,start):{low:Infinity,high:-Infinity,range:Infinity},[miniPlotVisible,visible,values,start]);
  // Reserve a real price-axis gutter instead of letting the last candles touch the labels.
  const x = useCallback((index: number) => 6 + (index + 0.5) * (266 / visible.length),[visible.length]);
  const y = useCallback((price: number) => 11 + (high - price) * 96 / range,[high,range]);
  // Static mini-plot marks stay unchanged during linked cursor frames.
  // The hidden mini-plot allocates no SVG candles.
  const miniCandleMarks=useMemo(()=>miniPlotVisible?visible.map((bar,i)=>{
    const rising=bar.close>=bar.open;
    const color=rising?"#45a185":"#bd5e68";
    return <g key={bar.closeTime} fill={color} stroke={color}>
      <line x1={x(i)} x2={x(i)} y1={y(bar.high)} y2={y(bar.low)} />
      <rect x={x(i)-2} y={y(Math.max(bar.open,bar.close))} width="4"
        height={Math.max(1,Math.abs(y(bar.open)-y(bar.close)))} stroke="none" />
    </g>;
  }):[],[miniPlotVisible,visible,x,y]);
  const barLookup=useMemo(()=>prepareWorkspaceBarLookup(visible),[visible]);
  const index = barLookup(linked?sharedCursor:cursor);
  const inspected = visible[index] ?? ((linked?sharedCursor:cursor)===null?visible.at(-1):undefined);
  const jump=(time:number)=>{
    if(linked)onJump(time);
    else {setCursor(time);onChange({...pane,end:time});}
  };
  const barAtPointer=(svg:SVGSVGElement,clientX:number,clientY:number)=>{
    const matrix=svg.getScreenCTM();
    if(!matrix)return null;
    try{const point=new DOMPoint(clientX,clientY).matrixTransform(matrix.inverse());return workspacePlotBarAt(visible,point.x,point.y);}catch{return null;}
  };
  const path=useMemo(()=>miniPlotVisible?studyPath(values,start,history.length-1,i=>x(i-start),y):"",[miniPlotVisible,values,start,history.length,x,y]);
  // Paint only canonical zones within the current price range; no future
  // evidence, no synthetic extension of the visible price scale.
  const evidenceZones=useMemo(()=>miniPlotVisible&&showEvidence&&summary?summary.layers.filter(layer=>layer.kind==="zone"&&layer.price>=low&&layer.price<=high).slice(0,4):[],[miniPlotVisible,showEvidence,summary,low,high]);
  const previous = start > 0 ? history[Math.max(0, history.length - 1 - Math.floor(count / 2))] : null;
  const firstClose = visible[0]?.close ?? null;
  const lastClose = visible.at(-1)?.close ?? null;
  const windowChange = firstClose !== null && firstClose > 0 && lastClose !== null
    ? (lastClose / firstClose - 1) * 100 : null;
  const referenceCurrent=!!workspaceMarketVenue(reference.market)&&reference.ready&&status==="current"&&
    isChartSourceFetchRecent(reference.fetchedAt,observedAt)&&reference.interval===pane.interval&&
    isChartCloseCurrent(reference.rows.at(-1)?.closeTime??null,pane.interval,observedAt);
  const relative=useMemo(()=>{
    if(!referenceCurrent)return null;
    return compareClosedChartReturns({primary:reference.rows.filter(b=>reference.endTime===null||b.closeTime<=reference.endTime),
      secondary:visible,primaryInterval:pane.interval,secondaryInterval:pane.interval,asOf:Math.min(reference.fetchedAt,fetchedAt??0)});
  },[reference,referenceCurrent,pane.interval,visible,fetchedAt]);
  const relativeReady=relative?.state==="OBSERVED";
  // Reuse the exact admitted closed-candle transport; no extra fetch owner.
  const fullRows=useMemo(()=>workspaceWindow(rows,endTime,rows.length),[rows,endTime]);
  const fullViewport=useMemo(()=>workspacePaneViewport(pane,endTime),[pane,endTime]);
  const venue=workspaceMarketVenue(market);
  const fullAnalysis=useMemo(()=>{
    const stamp=fullRows.at(-1)?.closeTime;
    return analyzeNativeFixedChart(venue?fullRows:[],venue??"hyperliquid",pane.interval,stamp===undefined?0:stamp+1);
  },[fullRows,venue,pane.interval]);
  const fullResult=useMemo(()=>status==="current"?fullAnalysis:{...fullAnalysis,status:fullAnalysis.rows.length?"STALE" as const:"INSUFFICIENT" as const},[fullAnalysis,status]);
  const sharedDrawingSupported=!!market&&supportsSharedDrawingHistory(pane.interval);
  const researchDrawingSupported=!!market&&supportsResearchDrawingHistory(pane.interval);
  const researchStore=useResearchDrawings(market?.coin??"",pane.interval,reviewLayout&&researchDrawingSupported);
  const drawingHistory=sharedDrawingSupported&&market?drawingAccess?.histories[drawingHistoryKey(market.coin,pane.interval)]:researchDrawingSupported?researchStore.history:undefined;
  const paneDrawings=drawingHistory?.present??[];
  const activeDrawing=paneDrawings.find(d=>d.id===paneDrawingId&&!d.hidden);
  const paneDrawingEditable=reviewLayout&&activePane===paneIndex&&(sharedDrawingSupported?!!drawingAccess?.ready:researchDrawingSupported&&researchStore.ready&&!researchStore.failed)&&status==="current"&&fullResult.status==="READY"&&!historical;
  const canCreatePaneDrawing=paneDrawingEditable&&paneDrawings.length<MAX_DRAWINGS_PER_MARKET&&(!sharedDrawingSupported||Object.values(drawingAccess?.histories??{}).reduce((sum,h)=>sum+h.present.length,0)<MAX_DRAWINGS_TOTAL);
  const drawingObserved=useMemo(()=>new Set(fullResult.rows.map(row=>row.closeTime)),[fullResult.rows]);
  useEffect(()=>{if(!paneDrawingEditable)setPaneDrawingTool("cursor");},[paneDrawingEditable]);
  useEffect(()=>{if(reviewLayout&&activePane!==paneIndex){setPaneDrawingId(null);setPaneDrawingTool("cursor");}},[reviewLayout,activePane,paneIndex]);
  useEffect(()=>{if(!activeDrawing&&paneDrawingId)setPaneDrawingId(null);},[activeDrawing,paneDrawingId]);
  const mutatePaneDrawing=(action:SharedDrawingAction)=>{
    if(!paneDrawingEditable||!market)return;
    if(researchDrawingSupported)researchStore.mutate(old=>applyDrawingHistoryAction(old,market.coin,pane.interval,drawingObserved,action,true));
    else drawingAccess?.setHistories(old=>applySharedDrawingAction(old,market.coin,pane.interval,drawingObserved,action));
  };
  const choosePaneDrawingTool=(tool:DrawingTool)=>{
    if(tool!=="cursor"&&!canCreatePaneDrawing)return;
    if(tool!=="cursor"){setPaneDrawingId(null);setSelectedObject(null);}
    setPaneDrawingTool(tool);
  };
  const undoPaneDrawing=()=>{mutatePaneDrawing({kind:"undo"});setPaneDrawingId(null);};
  const redoPaneDrawing=()=>{mutatePaneDrawing({kind:"redo"});setPaneDrawingId(null);};
  const showPaneDrawings=()=>{
    if(!reviewLayout)return;
    setDrawingManagerRequested(true);
    onActivate?.(paneIndex);
  };
  // Wait for React to commit the active pane and mount its manager.
  useEffect(()=>{
    if(!drawingManagerRequested||!reviewLayout||activePane!==paneIndex)return;
    const manager=drawingManager.current;
    setDrawingManagerRequested(false);
    if(!manager)return;
    manager.open=true;
    manager.querySelector("summary")?.focus({preventScroll:true});
    manager.scrollIntoView({block:"nearest"});
  },[drawingManagerRequested,reviewLayout,activePane,paneIndex]);
  const fullStudies=useMemo<ChartStudy[]>(()=>pane.study?[{id:pane.study==="ema20"?"ema":"sma",period:pane.study==="ema20"?20:50,color:"#A7A7AE",dashed:false}]:[],[pane.study]);
  const publishCursor=useCallback((time:number|null)=>{if(linked)onCursor(paneId,time);},[linked,onCursor,paneId]);
  // A pane uses its own local hover, never its own published cursor as an echo.
  const externalCursor=linked&&cursorOwner!==`comparison:${paneId}`?sharedCursor:null;
  useEffect(()=>{if(reviewLayout&&(expandedPane!==null?expandedPane!==paneIndex:activePane!==paneIndex))onCursor(paneId,null);},[reviewLayout,expandedPane,activePane,paneIndex,onCursor,paneId]);
  const updateFullViewport=(next:ChartViewport,intent?:"latest")=>{
    if(sameChartViewport(fullViewport,next))return;
    const updated=updateWorkspacePaneViewport(pane,next,endTime,intent);
    onChange(updated);
    // Existing linked time contract: publish only a completed close, never a
    // containing candle or artificial right-offset slot. Zoom remains local.
    if(linked&&next.endTime!==null&&next.endTime!==fullViewport.endTime&&updated.end!==undefined)onJump(updated.end);
  };
  const statusText = {
    loading: ru ? "Загрузка" : "Loading",
    current: ru ? "Закрытые свечи" : "Closed candles",
    stale: ru ? "Данные устарели" : "Stale snapshot",
    unavailable: ru ? "Источник недоступен" : "Source unavailable",
  };
  const dock=useContext(ComparisonDock);
  const activeDock=activePane===paneIndex&&reviewLayout&&dock?.target;
  const dockContext=useMemo<ChartContext|null>(()=>{
    if(!activeDock||!summary||!market||!isTerminalTimeframe(pane.interval))return null;
    return {
      symbol:market.coin,interval:pane.interval,asOf:summary.asOf+1,replaying:summary.historical,
      result:summary.result,structure:analyzeChartStructure(summary.result),
      objects:summary.objects.filter((o):o is ChartIntelligenceObject=>o.interval===pane.interval&&isTerminalTimeframe(o.interval)),
      selectedObjectId:activeEvidenceId,
    };
  },[activeDock,summary,pane.interval,market,activeEvidenceId]);
  const locatePaneEvidence=(id:string)=>{
    const object=summary?.objects.find(o=>o.id===id);
    if(!object||fullResult.status!=="READY")return;
    setShowEvidence(true);setSelectedObject(id);setPaneDrawingId(null);
    updateFullViewport(chartObjectFocusViewport(fullResult.rows,fullViewport,[...object.anchors.map(a=>a.time),object.confirmedAt],true));
  };
  return <article className="vc-chart-comparison-pane" data-chart-comparison-pane data-chart-coin={market?.coin} data-closed-ready={fullResult.status==="READY"} data-comparison-source-kind={sourceKind}
    data-vcd-pane-index={reviewLayout?paneIndex:undefined} data-vcd-pane-active={reviewLayout?activePane===paneIndex:undefined}
    data-vcd-pane-inactive={reviewLayout?activePane!==paneIndex:undefined} data-vcd-pane-expanded={reviewLayout?expandedPane===paneIndex:undefined}
    data-vcd-pane-excluded={reviewLayout?expandedPane!==null&&expandedPane!==paneIndex:undefined}
    onPointerDown={reviewLayout?()=>onActivate?.(paneIndex):undefined}>
    {activeDock&&createPortal(<div className="vt-observation" data-terminal-pane={paneIndex} onPointerDown={e=>e.stopPropagation()}>
      <div className="vt-focus-chip"><strong>{market?.base}/{market?.quote} · {pane.interval.toUpperCase()}</strong>
        <span>{market?.venue} · {market?.kind}</span>
        <span>{historical?(ru?"История":"Historical"):statusText[status]}</span></div>
      {!summary?<p role="status">{ru?"Подтверждённых данных недостаточно.":"Verified history unavailable."}</p>:<>
        <small>{new Date(summary.asOf).toISOString().slice(0,16).replace("T"," ")} UTC · {summary.bars} {ru?"свечей":"bars"}</small>
        {dock.ask&&(dockContext?<EvidenceQuestions key={dock.owner} context={dockContext} source={market?.venue??""} ru={ru}/>:<p>{ru?"Вопросы недоступны для этого интервала.":"Questions unavailable for this interval."}</p>)}
        {dockContext&&<MarketTrace context={dockContext} ru={ru} onSelect={locatePaneEvidence}/>}
        <dl className="vt-pane-indicators"><div><dt>RSI 14</dt><dd>{summary.rsi?.toFixed(2)??"—"}</dd></div>
          <div><dt>ATR 14</dt><dd>{formatVetoPrice(summary.atr)}</dd></div>
          <div><dt>{ru?"Закрытие":"Close"}</dt><dd>{formatVetoPrice(summary.result.rows.at(-1)?.close??null)}</dd></div></dl>
        <h4>{ru?"Ключевые уровни":"Key levels"}</h4>
        {summary.objects.filter(o=>o.kind==="support_zone"||o.kind==="resistance_zone").map(o=>
          <button className="vt-level" key={o.id} type="button" disabled={fullResult.status!=="READY"} aria-pressed={o.id===activeEvidenceId} onClick={()=>locatePaneEvidence(o.id)}>
            <span>{o.kind==="support_zone"?(ru?"Поддержка":"Support"):(ru?"Сопротивление":"Resistance")}
            <small>{o.source} · {new Date(o.confirmedAt).toISOString().slice(5,16).replace("T"," ")} UTC</small></span>
            <b>{formatVetoPrice(o.price)}</b>
          </button>)}
        <button type="button" aria-pressed={showEvidence} onClick={()=>setShowEvidence(v=>!v)}>{showEvidence?(ru?"Скрыть уровни":"Hide levels"):(ru?"Показать уровни":"Show levels")}</button>
      </>}
    </div>,activeDock)}
    {reviewLayout&&<div className="vcd-workspace-pane-head"><strong>{market?market.base+"/"+market.quote:(ru?"Рынок":"Market")} · {market?.venue??"—"} · {pane.interval.toUpperCase()}</strong><button type="button" data-vcd-pane-drawing-manager aria-label={ru?"Рисунки графика":"Chart drawings"} title={ru?"Рисунки графика":"Chart drawings"} onPointerDown={event=>event.stopPropagation()} onClick={showPaneDrawings}><List size={15}/></button><button type="button" aria-label={expandedPane===paneIndex?(ru?"Вернуть сетку":"Restore chart grid"):(ru?"Развернуть график":"Expand chart")+" "+(paneIndex+1)} onClick={()=>onExpand?.(paneIndex)}>{expandedPane===paneIndex?<Minimize2 size={15}/>:<Maximize2 size={15}/>}</button></div>}
    {!reviewLayout&&<ComparisonPaneControls pane={pane} markets={markets} onChange={onChange} ru={ru}/>}

    <div className="vc-chart-comparison-context" data-comparison-interval={pane.interval}>
      <span className="vc-chart-comparison-source" data-source-state={status}>
        {market ? [market.coin, statusText[status]].join(" · ") : statusText.unavailable}
      </span>
      {status==="current" && windowChange !== null && Number.isFinite(windowChange) && <span className="vc-chart-comparison-change"
        data-direction={windowChange > 0 ? "up" : windowChange < 0 ? "down" : "flat"}
        title={ru ? "Изменение между первой и последней отображёнными закрытыми свечами" :
          "Change between the first and last displayed closed candles"}>
        {ru ? "Δ окна" : "Window Δ"} {windowChange > 0 ? "+" : ""}{windowChange.toFixed(2)}%
      </span>}
    </div>
    {visible.length === 0 && status!=="loading" && (pane.end != null||endTime!==null) && <div className="vc-chart-workspace-options" data-vcd-history-boundary="true">
      <span>{endTime!==null?(ru?"Связанная дата вне доступной истории. Верните все графики к последним свечам.":"Linked date is outside available history. Return all charts to latest."):(ru?"Сохранённая свеча вне доступной истории.":"Saved candle is outside available history.")}</span>
      {endTime===null&&<button type="button" onClick={() => onChange({ ...pane, end: undefined })}>{ru ? "К последней" : "Latest"}</button>}
    </div>}
    {reviewLayout&&activePane===paneIndex&&<details ref={drawingManager} className="vc-chart-comparison-analysis" data-vcd-pane-drawings="true">
      <summary>{ru?"Рисунки":"Drawings"} · {paneDrawings.length}</summary>
      {!sharedDrawingSupported&&!researchDrawingSupported?<p>{ru?"Хранилище недоступно.":"Drawing store unavailable."}</p>:<>
        {!paneDrawingEditable&&<p>{ru?"Редактирование доступно при актуальных данных и открытом локальном хранилище.":"Editing requires current data and available local storage."}</p>}
        <div className="vc-chart-workspace-options">
          <select aria-label={ru?"Инструмент рисования":"Drawing tool"} value={paneDrawingTool} disabled={!canCreatePaneDrawing} onChange={e=>{const v=e.currentTarget.value;if(v==="cursor"||isDrawingKind(v))choosePaneDrawingTool(v);}}>
            <option value="cursor">{ru?"Курсор":"Cursor"}</option>
            {Object.entries(DRAWING_TOOLS).map(([kind,label])=><option key={kind} value={kind}>{ru?label.ru:label.en}</option>)}
          </select>
          <button type="button" disabled={!paneDrawingEditable||!drawingHistory?.past.length} onClick={undoPaneDrawing}>{ru?"Отмена":"Undo"}</button>
          <button type="button" disabled={!paneDrawingEditable||!drawingHistory?.future.length} onClick={redoPaneDrawing}>{ru?"Повтор":"Redo"}</button>
        </div>
        {paneDrawings.map(d=><div key={d.id} className="vc-chart-workspace-options" data-vcd-pane-drawing={d.id}>
          <button type="button" aria-pressed={activeDrawing?.id===d.id} disabled={!!d.hidden} onClick={()=>{setPaneDrawingId(d.id);setSelectedObject(null);setPaneDrawingTool("cursor");}}>{ru?DRAWING_TOOLS[d.kind].ru:DRAWING_TOOLS[d.kind].en} · {formatVetoPrice(d.points[0]?.price)}</button>
          <button type="button" disabled={!paneDrawingEditable} onClick={()=>mutatePaneDrawing({kind:"flag",id:d.id,flag:"locked"})}>{d.locked?(ru?"Разблокировать":"Unlock"):(ru?"Блокировать":"Lock")}</button>
          <button type="button" disabled={!paneDrawingEditable} onClick={()=>mutatePaneDrawing({kind:"flag",id:d.id,flag:"hidden"})}>{d.hidden?(ru?"Показать":"Show"):(ru?"Скрыть":"Hide")}</button>
          <button type="button" disabled={!paneDrawingEditable||!!d.locked} onClick={()=>mutatePaneDrawing({kind:"delete",id:d.id})}>{ru?"Удалить":"Delete"}</button>
        </div>)}
        {activeDrawing&&paneDrawingEditable&&!activeDrawing.locked&&<ComparisonDrawingCoordinates key={JSON.stringify(activeDrawing)} drawing={activeDrawing} observed={drawingObserved} ru={ru} onApply={points=>mutatePaneDrawing({kind:"coordinates",original:activeDrawing,points})}/>}
        <small>{researchDrawingSupported?(ru?"Локальный журнал исследования · рынок и интервал.":"Local research history · market and interval."):(ru?"Общий локальный журнал по рынку и интервалу.":"Shared local history by market and interval.")}</small>
      </>}
    </details>}
    {reviewLayout&&<div className="vcd-full-secondary" data-vcd-secondary-renderer="svg" data-trade-authorized="false">
      <VetoChartsCanvas result={fullResult} openCandle={null} liveMidPrice={null} interval={pane.interval}
        objects={displayedEvidence} selectedId={activeEvidenceId} onSelect={id=>{setSelectedObject(id);if(id)setPaneDrawingId(null);}}
        viewport={fullViewport} onViewport={updateFullViewport} onReturnToLatest={()=>{if(linked&&endTime!==null)onLinkedLatest();}} ema={false} studies={fullStudies} drawings={paneDrawings}
        drawingTool={canCreatePaneDrawing?paneDrawingTool:"cursor"} magnet={drawingAccess?.magnet??false} canAddDrawing={canCreatePaneDrawing} canEditDrawings={paneDrawingEditable}
        onDrawingTool={choosePaneDrawingTool} onUndoDrawing={undoPaneDrawing} canUndoDrawing={paneDrawingEditable&&!!drawingHistory?.past.length} onShowDrawings={showPaneDrawings}
        onCreateDrawing={(kind,points)=>{if(!canCreatePaneDrawing||!market)return;const id=crypto.randomUUID();mutatePaneDrawing({kind:"create",drawing:{id,origin:"USER",symbol:market.coin,interval:pane.interval,kind,points}});setPaneDrawingId(id);setSelectedObject(null);setPaneDrawingTool("cursor");}}
        onMoveDrawingAnchor={(id,index,point)=>mutatePaneDrawing({kind:"anchor",id,index,point})}
        onTranslateDrawing={(original,timeDelta,priceDelta)=>mutatePaneDrawing({kind:"translate",original,timeDelta,priceDelta})}
        selectedDrawingId={activeDrawing?.id??null} onClearDrawing={()=>setPaneDrawingId(null)} onSelectDrawing={id=>{setPaneDrawingId(id);setSelectedObject(null);}}
        ru={ru} waiting={status==="loading"} sourceFailed={status==="unavailable"} replaying={false}
        scenario={null} scenarios={[]} scenarioEvidenceObject={null} onScenarioSelect={noop} onScenarioEvidence={noop} onScenarioDismiss={noop}
        onCandleReplay={noop} replayAvailable={false} focused={false} theme={theme} recoveryLayout
        workspacePane workspaceExpanded={expandedPane===paneIndex} workspaceCompact={quad&&expandedPane===null} showPriceGrid={showPriceGrid} showTimeGrid={showTimeGrid}
        inspectionBlocked={inspectionBlocked||activePane!==paneIndex}
        onTimeCursor={publishCursor} linkedTimeCursor={externalCursor}/>
    </div>}
    {reviewLayout&&visible.length>0&&<details className="vc-chart-comparison-analysis" data-vcd-pane-research="true" hidden={activePane!==paneIndex} onToggle={e=>setMiniResearch(e.currentTarget.open)}><summary>{ru?"Мини-график исследования":"Research mini-chart"}</summary></details>}
    {miniPlotVisible && <>
      <svg viewBox="0 0 344 122" role="group" tabIndex={0}
        aria-label={ru?"Свечи сравнения. Стрелки — выбор свечи, Home/End — края, Enter — переход, Escape — сброс.":"Comparison candles. Arrow keys select a candle, Home/End select edges, Enter jumps, Escape clears."}
        onKeyDown={event=>{
          if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
          if(event.key==="Escape"){event.preventDefault();setCursor(null);if(linked)onCursor(paneId,null);return;}
          if(event.key==="Enter"){if(inspected){event.preventDefault();jump(inspected.closeTime);}return;}
          if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
          event.preventDefault();
          const next=event.key==="Home"?0:event.key==="End"?visible.length-1:
            Math.max(0,Math.min(visible.length-1,(index>=0?index:visible.length-1)+(event.key==="ArrowLeft"?-1:1)));
          const time=visible[next]?.closeTime??null;
          setCursor(time);if(linked)onCursor(paneId,time);
        }}
        onBlur={()=>{setCursor(null);if(linked)onCursor(paneId,null);}}
        data-comparison-price-axis="true" data-comparison-close={visible.at(-1)?.closeTime}
        data-comparison-cursor={index>=0?visible[index]?.closeTime:undefined}
        onPointerMove={event => {
          const bar=barAtPointer(event.currentTarget,event.clientX,event.clientY);
          setCursor(bar?.closeTime ?? null);
          if(linked)onCursor(paneId,bar?.closeTime ?? null);
        }}
        onPointerLeave={() => { setCursor(null); if(linked)onCursor(paneId,null); }}
        onPointerCancel={() => {setCursor(null);if(linked)onCursor(paneId,null);}}
        onClick={event => {
          const bar=barAtPointer(event.currentTarget,event.clientX,event.clientY);
          if (bar) jump(bar.closeTime);
        }}>
        <g className="vc-chart-comparison-gridlines" aria-hidden="true">
          {[12, 60, 108].map(level => <line key={level} x1="1" x2="275" y1={level} y2={level}
            stroke="currentColor" strokeOpacity=".14" strokeDasharray="2 4" />)}
          <line x1="278" x2="278" y1="8" y2="111" stroke="currentColor" strokeOpacity=".25"/>
        </g>
        {miniCandleMarks}
        {evidenceZones.map(layer=>layer.kind==="zone"&&<g key={layer.id} data-comparison-evidence-id={layer.id} pointerEvents="none"><line x1="6" x2="272" y1={y(layer.price)} y2={y(layer.price)} stroke="currentColor" strokeOpacity=".8" strokeWidth="1" strokeDasharray="5 3"/><title>{formatVetoPrice(layer.price)} · {new Date(layer.confirmedAt).toISOString()}</title></g>)}
        {path && <path d={path} data-comparison-study={pane.study} stroke="currentColor" opacity=".85"
          strokeWidth="1.35" fill="none" pointerEvents="none" />}
        {index >= 0 && <line data-comparison-crosshair="true" x1={x(index)} x2={x(index)} y1="0" y2="119" stroke="currentColor" strokeDasharray="3 3" />}
        <g className="vc-chart-comparison-axis" aria-hidden="true">
          <text x="341" y="14" textAnchor="end">{formatVetoPrice(high)}</text>
          <text x="341" y="111" textAnchor="end">{formatVetoPrice(low)}</text>
        </g>
      </svg>
      <footer>
        <span>{inspected && <><time dateTime={new Date(inspected.closeTime).toISOString()}>
          {new Date(inspected.closeTime).toISOString().slice(5, 16).replace("T", " ")} UTC
        </time> · {formatVetoPrice(inspected.close)}</>}</span>
        <button type="button" onClick={() => {
          const index = WORKSPACE_PANE_RANGES.findIndex(range => range === count);
          onChange({ ...pane, bars: WORKSPACE_PANE_RANGES[(index + 1) % WORKSPACE_PANE_RANGES.length] ?? 42,viewCount:undefined,futureBars:undefined });
        }} aria-label={ru ? "Масштаб сравнения" : "Comparison zoom"}>{count} {ru ? "свечей" : "bars"}</button>
        <button type="button" disabled={!previous} onClick={() => previous && onChange({ ...pane, end: previous.closeTime })}>
          {ru ? "Раньше" : "Earlier"}
        </button>
        {pane.end != null && <button type="button" onClick={() => onChange({ ...pane, end: undefined })}>
          {ru ? "К последней" : "Latest"}
        </button>}
        <button type="button" disabled={!inspected} onClick={() => inspected && jump(inspected.closeTime)}>
          {ru ? "К свече" : "Go to candle"}
        </button>
      </footer>
    </>}
    <details className="vc-chart-comparison-analysis" data-vcd-pane-research={reviewLayout?"true":undefined} hidden={reviewLayout&&activePane!==paneIndex} data-comparison-relative={relativeReady?"observed":"withheld"}>
      <summary>{ru?"Сравнительная доходность":"Relative performance"}</summary>
      {relative?.state==="OBSERVED"?<>
        <small>{ru?"К основному графику":"Against primary"} · {reference.market?.coin} · {pane.interval.toUpperCase()}</small>
        <dl>
          <div><dt>{ru?"Основной":"Primary"}</dt><dd>{relative.primaryPct.toFixed(2)}%</dd></div>
          <div><dt>{ru?"Эта панель":"This pane"}</dt><dd>{relative.secondaryPct.toFixed(2)}%</dd></div>
          <div><dt>{ru?"Разница":"Difference"}</dt><dd>{relative.differencePp>0?"+":""}{relative.differencePp.toFixed(2)} {ru?"п.п.":"pp"}</dd></div>
          <div><dt>{ru?"Корреляция лог-доходностей":"Log-return correlation"}</dt><dd>{relative.correlation===null?"—":relative.correlation.toFixed(3)}</dd></div>
        </dl>
        <small>{relative.returns} {ru?"пар доходностей":"paired returns"} · {new Date(relative.from).toISOString().slice(0,16).replace("T"," ")} — {new Date(relative.to).toISOString().slice(0,16).replace("T"," ")} UTC</small>
        <p>{ru?"Доходность в валюте котировки, без FX-конвертации, комиссий и плеча. Корреляция не прогноз.":"Quote-currency returns, without FX conversion, fees or leverage. Correlation is not predictive."}</p>
      </>:<p>{reference.interval!==pane.interval?(ru?"Выберите одинаковый интервал для обеих панелей.":"Use the same interval on both charts."):(ru?"Нужны актуальные источники и минимум 11 совпадающих последовательных закрытий.":"Requires current sources and at least 11 consecutive matching closes.")}</p>}
    </details>
    {visible.length>0&&<details className="vc-chart-comparison-analysis" data-vcd-pane-research={reviewLayout?"true":undefined} hidden={reviewLayout&&activePane!==paneIndex} data-comparison-analysis={summary?"ready":"withheld"}>
      <summary>{ru?"Технический контекст":"Technical context"} · {historical?(ru?"История":"Historical"):(ru?"Закрытые свечи":"Closed bars")}</summary>
      {summary?<dl>
        <div><dt>{ru?"Режим":"Regime"}</dt><dd>{summary.direction==="UP"?(ru?"Восходящий":"Up"):summary.direction==="DOWN"?(ru?"Нисходящий":"Down"):(ru?"Диапазон":"Range")}</dd></div>
        <div><dt>RSI 14</dt><dd>{summary.rsi?.toFixed(1)??"—"}</dd></div>
        <div><dt>ATR 14</dt><dd>{formatVetoPrice(summary.atr)}</dd></div>
        <div><dt>{ru?"Поддержка":"Support"}</dt><dd>{formatVetoPrice(summary.support)}</dd></div>
        <div><dt>{ru?"Сопротивление":"Resistance"}</dt><dd>{formatVetoPrice(summary.resistance)}</dd></div>
        <div><dt>{ru?"Выборка":"Sample"}</dt><dd data-comparison-analysis-bars={summary.bars}>{summary.bars} · <time dateTime={new Date(summary.asOf).toISOString()}>{new Date(summary.asOf).toISOString().slice(5,16).replace("T"," ")} UTC</time></dd></div>
      </dl>:<p>{ru?"Недостаточно подтверждённой непрерывной истории или источник устарел.":"Insufficient confirmed contiguous history or stale source."}</p>}
      {summary&&<button type="button" aria-pressed={showEvidence} data-comparison-evidence-toggle onClick={()=>{setSelectedObject(null);setShowEvidence(v=>!v);}}>{showEvidence?(ru?"Скрыть уровни":"Hide levels"):(ru?"Показать уровни":"Show levels")} · {summary.objects.length} {ru?"объектов анализа":"evidence objects"}</button>}
    </details>}

  </article>;
}

export function ChartWorkspaceComparison({ workspace, onChange, primary, markets, interval, rows, ready, primaryFetchedAt,
  cursor, cursorOwner, onCursor, endTime, onJump, onLatest, drawingAccess, primaryBars, ru,reviewLayout=false,activePane=0,expandedPane=null,onActivate,onExpand,theme="dark",showPriceGrid=true,showTimeGrid=true,inspectionBlocked=false,hidden=false }: {
  theme?:"dark"|"light";showPriceGrid?:boolean;showTimeGrid?:boolean;
  reviewLayout?:boolean;activePane?:number;expandedPane?:number|null;inspectionBlocked?:boolean;hidden?:boolean;
  onActivate?:(index:number)=>void;onExpand?:(index:number)=>void;
  drawingAccess?:SharedDrawingAccess|undefined;
  workspace: ChartWorkspace; onChange: Dispatch<SetStateAction<ChartWorkspace>>;
  primary: VetoMarket | null; markets: readonly VetoMarket[]; interval: AutoChartInterval;
  rows: Candle[]; ready: boolean; primaryFetchedAt:number;
  cursor: number | null; cursorOwner?:WorkspaceCursorOwner|null; onCursor: (paneId:string,time: number | null) => void; endTime: number | null;
  onJump: (time: number) => void; onLatest:()=>void; primaryBars:number; ru: boolean;
}) {
  const sources=useMemo(()=>planWorkspaceComparisonSources(workspace,primary,interval,markets),[workspace,primary,interval,markets]);
  // Fixed hook slots keep fetch ownership deterministic without conditional hooks.
  const historyLimits=workspaceHistoryLimits(workspace,sources,endTime,Date.now());
  const source0=useComparisonCandles(sources[0]?.kind==="FETCH"?sources[0].market?.coin??null:null,sources[0]?.interval??"1h",sources[0]?.kind==="FETCH",historyLimits[0]??120);
  const source1=useComparisonCandles(sources[1]?.kind==="FETCH"?sources[1].market?.coin??null:null,sources[1]?.interval??"1h",sources[1]?.kind==="FETCH",historyLimits[1]??120);
  const source2=useComparisonCandles(sources[2]?.kind==="FETCH"?sources[2].market?.coin??null:null,sources[2]?.interval??"1h",sources[2]?.kind==="FETCH",historyLimits[2]??120);
  const snapshots=[source0,source1,source2];
  const reference=useMemo(()=>({market:primary,interval,rows,ready,fetchedAt:primaryFetchedAt,endTime}),[primary,interval,rows,ready,primaryFetchedAt,endTime]);
  if (workspace.size === 1) return null;
  const size = workspace.size;
  const panes = workspace.layouts[size];
  const activeSecondaryIndex=reviewLayout&&activePane>0&&activePane<size?activePane-1:-1;
  const activeSecondary=panes[activeSecondaryIndex];
  const updatePane=(index:number,next:WorkspacePane)=>onChange(previous=>{
    if(previous.size!==size)return previous;
    const expected=panes[index],current=previous.layouts[size][index];
    // A queued gesture must not restore a superseded market or interval.
    if(!expected||!current||current.market!==expected.market||current.interval!==expected.interval)return previous;
    return {...previous,layouts:{...previous.layouts,[size]:previous.layouts[size].map((item,i)=>i===index?next:item)}};
  });
  const commonInterval=WORKSPACE_INTERVALS.find(tf=>tf===interval);
  const nearestRange=WORKSPACE_PANE_RANGES.reduce((best,n)=>Math.abs(n-primaryBars)<Math.abs(best-primaryBars)?n:best);
  const historical=endTime!==null||panes.some(p=>p.end!==undefined);
  const alignmentControls=<div className="vc-chart-workspace-options vc-comparison-align" data-comparison-align>
      {!reviewLayout&&<div className="vc-comparison-layout-switch" role="group" aria-label={ru?"Количество графиков":"Chart count"}>
        {([2,4] as const).map(n=><button key={n} type="button" aria-pressed={size===n} data-comparison-layout={n} onClick={()=>onChange(previous=>({...previous,size:n}))}>{n} {ru?"графика":"charts"}</button>)}
      </div>}
      <button type="button" data-comparison-align-interval disabled={!commonInterval||panes.every(p=>p.interval===commonInterval)}
        onClick={()=>commonInterval&&onChange(previous=>alignWorkspaceComparison(previous,{kind:"INTERVAL",interval:commonInterval}))}>
        {ru?"Таймфрейм основного":"Match primary interval"} · {interval.toUpperCase()}
      </button>
      <button type="button" data-comparison-align-range disabled={panes.some(p=>p.interval!==interval)||panes.every(p=>(p.viewCount??p.bars??42)===nearestRange)}
        onClick={()=>onChange(previous=>alignWorkspaceComparison(previous,{kind:"RANGE",bars:nearestRange}))}>
        {ru?"Ближайший масштаб":"Nearest primary zoom"} · {nearestRange}
      </button>
      <button type="button" data-comparison-align-latest disabled={!historical}
        onClick={()=>{onChange(previous=>alignWorkspaceComparison(previous,{kind:"LATEST"}));onLatest();}}>
        {ru?"Все к последним свечам":"All to latest"}
      </button>
      <label><input type="checkbox" checked={workspace.linked} onChange={event=>onChange(previous=>({...previous,linked:event.target.checked}))}/>
        {ru?"Связать время и курсор":"Link time and cursor"}</label>
    </div>;
  return <section className="vc-chart-comparison-grid" hidden={hidden} data-chart-workspace-size={size}
    aria-label={ru ? "Сравнение графиков" : "Chart comparison"}>
    <header className="vc-chart-comparison-head">
      <div className={reviewLayout?"vcd-comparison-title":undefined}>
        <strong>{reviewLayout?(ru?"Графики":"Charts"):(ru?"Сравнение графиков":"Chart comparison")}</strong>
        <small>{reviewLayout?(ru?"Только анализ":"Analysis only"):(ru?"Дополнительные закрытые свечи · только анализ":"Additional closed candles · analysis only")}{reviewLayout?"":" · "+size+" "+(ru?"графика":"charts")}</small>
      </div>
      {reviewLayout&&<nav className="vcd-workspace-tabs" role="group" aria-label={ru?"Активный график":"Active chart"}>{Array.from({length:size},(_,i)=><button type="button" key={i} aria-pressed={activePane===i} aria-label={(ru?"График ":"Chart ")+(i+1)+" · "+(i===0?primary?.base??"—":sources[i-1]?.market?.base??"—")} onClick={()=>{if(expandedPane!==null&&expandedPane!==i)onExpand?.(i);else onActivate?.(i);}}>{i+1} · {i===0?primary?.base??"—":sources[i-1]?.market?.base??"—"}</button>)}</nav>}
      <button type="button" data-close-comparison aria-label={ru ? "Закрыть дополнительные графики" : "Close comparison charts"}
        onClick={() => onChange(previous => ({ ...previous, size: 1 }))}>
        {ru ? "Закрыть" : "Close"} <span aria-hidden="true">×</span>
      </button>
    </header>
    {reviewLayout&&activeSecondary&&<div className="vcd-active-pane-settings" data-vcd-active-pane-settings={activePane}>
      <strong>{ru?"Инструменты графика":"Chart controls"} {activePane+1}</strong>
      <ComparisonPaneControls shared pane={activeSecondary} markets={markets} onChange={next=>updatePane(activeSecondaryIndex,next)} ru={ru}/>
    </div>}
    {reviewLayout?<details className="vcd-workspace-sync" data-vcd-workspace-sync>
      <summary><span>{ru?"Синхронизация":"Synchronization"}</span><small>{workspace.linked?(ru?"Связано":"Linked"):(ru?"Независимо":"Independent")}{historical?" · "+(ru?"История":"History"):""}</small><ChevronDown size={14}/></summary>
      {alignmentControls}
    </details>:alignmentControls}
    {panes.map((pane, index) => {
      const source=sources[index];
      if(!source)return null;
      const market=source.market;
      const sharesPrimary=source.kind==="PRIMARY";
      const snapshot:CandleSnapshot=sharesPrimary?{rows,fetchedAt:primaryFetchedAt,status:ready?"current":rows.length?"stale":"loading"}:
        source.leader!==null?snapshots[source.leader]??loading:{rows:[],status:"unavailable"};
      const paneId=size + ":" + index + ":" + market?.coin + ":" + pane.interval + ":" + (sharesPrimary?"shared":"independent") + ":" + (workspaceMarketVenue(market)??"unverified");
      return <ComparisonPane key={paneId} paneId={paneId} linked={workspace.linked}
        {...(reviewLayout?{reviewLayout:true,paneIndex:index+1,activePane,expandedPane,theme,quad:size===4,showPriceGrid,showTimeGrid,inspectionBlocked:inspectionBlocked||hidden,...(onActivate?{onActivate}:{}),...(onExpand?{onExpand}:{})}:{})}
        pane={pane} market={market} markets={markets} drawingAccess={drawingAccess}
        reference={reference}
        snapshot={snapshot} sourceKind={source.kind}
        ru={ru} endTime={workspace.linked ? endTime : null} sharedCursor={workspace.linked ? cursor : null} cursorOwner={cursorOwner??null}
        onCursor={onCursor}
        onJump={workspace.linked ? onJump : () => {}}
        onLinkedLatest={onLatest}
        onChange={next=>updatePane(index,next)}
      />;
    })}
  </section>;
}
