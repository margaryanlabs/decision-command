import { NATIVE_FIXED_CHART_INTERVALS, type NativeChartInterval, type ChartCandleVenue } from "./chart-native-intervals.ts";
import type { Candle } from "../data/market/market-intelligence";
import { isChartMarketCoin, type VetoMarket } from "./veto-market-catalog.ts";
import { buildNativeChartEvidence } from "./chart-renderer-evidence.ts";
import { isChartCloseCurrent,isChartSourceFetchRecent } from "./chart-source-receipt.ts";
import type {ChartViewport} from "./chart-viewport.ts";

// Shared read-only fixed intervals supported by all three connected candle providers.
export const WORKSPACE_INTERVALS = ["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d"] as const satisfies readonly NativeChartInterval[];
export type WorkspaceInterval=(typeof WORKSPACE_INTERVALS)[number];
export type WorkspaceSize = 1 | 2 | 4;
export const WORKSPACE_PANE_RANGES = [18, 30, 42, 60, 90] as const;
export const WORKSPACE_PANE_STUDIES = ["ema20", "sma50"] as const;
export type WorkspacePane = {
  market: string | null;
  interval: WorkspaceInterval;
  bars?: (typeof WORKSPACE_PANE_RANGES)[number];
  study?: (typeof WORKSPACE_PANE_STUDIES)[number] | undefined;
  end?: number | undefined;
  /** Exact SVG viewport preferences, independent of the legacy comparison preset. */
  viewCount?:number|undefined;
  futureBars?:number|undefined;
};
export type ChartWorkspace = {
  size: WorkspaceSize;
  stacked?: boolean;
  linked: boolean;
  layouts: { 2: WorkspacePane[]; 4: WorkspacePane[] };
};
export const CHART_WORKSPACE_KEY = "veto-charts-comparison-workspace-v1";
const defaults: ChartWorkspace = {
  size: 1, linked: true,
  layouts: {
    2: [{ market: null, interval: "1h" }],
    4: [{ market: null, interval: "15m" }, { market: null, interval: "1h" }, { market: null, interval: "1d" }],
  },
};

function readPane(value: unknown, fallback: WorkspacePane): WorkspacePane {
  if (!value || typeof value !== "object") return fallback;
  const pane = value as Partial<WorkspacePane>;
  const interval = WORKSPACE_INTERVALS.find(value => value === pane.interval) ?? fallback.interval;
  const bars = WORKSPACE_PANE_RANGES.find(value => value === pane.bars);
  const study = WORKSPACE_PANE_STUDIES.find(value => value === pane.study);
  const end = pane.end;
  return {
    market: isChartMarketCoin(pane.market) ? pane.market : null,
    interval,
    ...(bars ? { bars } : {}),
    ...(study ? { study } : {}),
    ...(typeof pane.viewCount==="number"&&Number.isInteger(pane.viewCount)&&pane.viewCount>=20&&pane.viewCount<=10000?{viewCount:pane.viewCount}:{}),
    ...(typeof pane.futureBars==="number"&&Number.isInteger(pane.futureBars)&&pane.futureBars>=0&&pane.futureBars<=48?{futureBars:pane.futureBars}:{}),
    ...(typeof end === "number" && Number.isSafeInteger(end) && end >= 0 && end < 253402300799999 &&
       (end + 1) % NATIVE_FIXED_CHART_INTERVALS[interval] === 0 ? { end } : {}),
  };
}

export function readChartWorkspace(value: unknown): ChartWorkspace {
  const state = value && typeof value === "object" ? value as Partial<ChartWorkspace> : {};
  const two = Array.isArray(state.layouts?.[2]) ? state.layouts[2] : [];
  const four = Array.isArray(state.layouts?.[4]) ? state.layouts[4] : [];
  return {
    ...(state.stacked === true ? { stacked: true } : {}),
    size: state.size === 2 || state.size === 4 ? state.size : 1,
    linked: state.linked !== false,
    layouts: {
      2: defaults.layouts[2].map((pane, index) => readPane(two[index], pane)),
      4: defaults.layouts[4].map((pane, index) => readPane(four[index], pane)),
    },
  };
}

/** Reuse an admitted immutable candle slice only on exact equality.
 * Never discard provider corrections just because the last close time matches.
 * Scope includes the instrument, interval and requested history limit. */
export function reuseWorkspaceCandles(previous: Candle[], incoming: Candle[], sameScope:boolean): Candle[]{
 if(!sameScope||previous.length!==incoming.length)return incoming;
 for(let i=0;i<incoming.length;i++){
  const a=previous[i]!,b=incoming[i]!;
  if(a.openTime!==b.openTime||a.closeTime!==b.closeTime||a.open!==b.open||a.high!==b.high||a.low!==b.low||a.close!==b.close||a.volume!==b.volume||a.trades!==b.trades)return incoming;
 }
 return previous;
}

/** Only link to a bar that contains the source time. Missing or future bars stay unselected. */
export function workspaceBarAt(rows: readonly Candle[], observedAt: number | null): number {
  if (observedAt === null || !Number.isSafeInteger(observedAt)) return -1;
  return rows.findIndex(bar => bar.openTime <= observedAt && observedAt <= bar.closeTime);
}

/** Prepare a view-local lookup for an immutable closed-candle array.
 * Verify chronological, disjoint intervals once. Preserve the original
 * first-match semantics for malformed or overlapping arrays; never snap gaps.
 * No global cache, and no new provider request. */
export function prepareWorkspaceBarLookup(rows:readonly Candle[]):(observedAt:number|null)=>number{
 let previousClose=-Infinity;
 for(const row of rows){
  if(!Number.isSafeInteger(row.openTime)||!Number.isSafeInteger(row.closeTime)||
    row.openTime>row.closeTime||row.openTime<=previousClose)
   return observedAt=>workspaceBarAt(rows,observedAt);
  previousClose=row.closeTime;
 }
 return observedAt=>{
  if(observedAt===null||!Number.isSafeInteger(observedAt))return -1;
  let lo=0,hi=rows.length-1;
  while(lo<=hi){
   const mid=lo+Math.floor((hi-lo)/2),row=rows[mid]!;
   if(observedAt<row.openTime)hi=mid-1;
   else if(observedAt>row.closeTime)lo=mid+1;
   else return mid;
  }
  return -1;
 };
}

/** A slower pane can only display its completed history as of a linked viewport. */
export function workspaceWindow(rows: readonly Candle[], endTime: number | null, limit: number): readonly Candle[] {
  let end = rows.length;
  if (endTime !== null) {
    while (end > 0 && rows[end - 1]!.closeTime > endTime) end--;
  }
  return rows.slice(Math.max(0, end - limit), end);
}

export function canReadWorkspaceCandle(bar: Candle, interval: WorkspaceInterval, requestedAt: number): boolean {
  const span=NATIVE_FIXED_CHART_INTERVALS[interval];
  return Number.isSafeInteger(requestedAt)&&Number.isSafeInteger(bar.openTime)&&
    Number.isSafeInteger(bar.closeTime)&&bar.openTime>=0&&bar.openTime%span===0&&
    bar.closeTime===bar.openTime+span-1&&bar.closeTime<requestedAt&&
    [bar.open,bar.high,bar.low,bar.close].every(p=>Number.isFinite(p)&&p>0)&&
    bar.high>=Math.max(bar.open,bar.close,bar.low)&&bar.low<=Math.min(bar.open,bar.close)&&
    Number.isFinite(bar.volume)&&bar.volume>=0&&Number.isSafeInteger(bar.trades)&&bar.trades>=0;
}


/** An independent pane can inspect older bars without breaching the shared cut. */
export function workspacePaneWindow(rows: readonly Candle[], pane: WorkspacePane, sharedEnd: number | null) {
  const end = Math.min(pane.end ?? Infinity, sharedEnd ?? Infinity);
  const history = workspaceWindow(rows, Number.isFinite(end) ? end : null, rows.length);
  const count = pane.viewCount ?? pane.bars ?? 42;
  const start = Math.max(0, history.length - count);
  return { history, visible: history.slice(start), start, count };
}

/** The shared cutoff is a hard upper bound, including on a slower interval.
 * Never infer future OHLCV from an incomplete containing candle. */
export function workspacePaneViewport(pane:WorkspacePane,sharedEnd:number|null):ChartViewport{
 const count=pane.viewCount??pane.bars??42;
 const end=Math.min(pane.end??Infinity,sharedEnd??Infinity);
 const endTime=Number.isFinite(end)?end:null;
 return {count,endTime,futureBars:endTime===null?Math.min(pane.futureBars??0,48,Math.round(count*.6)):0};
}
export function updateWorkspacePaneViewport(pane:WorkspacePane,next:ChartViewport,sharedEnd:number|null=null,intent?:"latest"):WorkspacePane{
 // The last loaded candle in a linked prefix is not the live market edge.
 // Ordinary gestures preserve hidden independent preferences; an explicit
 // return-to-latest action retains the existing reset behavior.
 if(sharedEnd!==null&&next.endTime===null&&intent!=="latest"){
  const count=Number.isFinite(next.count)?Math.max(20,Math.min(10000,Math.round(next.count))):pane.viewCount??42;
  return {...pane,viewCount:count,end:pane.end!==undefined&&pane.end<sharedEnd?undefined:pane.end};
 }
 // A zoom-only change on a linked historical cut must not persist that
 // inherited timestamp as the pane's independent historical preference.
 const inherited=sharedEnd!==null&&next.endTime===workspacePaneViewport(pane,sharedEnd).endTime;
 if(inherited){
  const count=Number.isFinite(next.count)?Math.max(20,Math.min(10000,Math.round(next.count))):pane.viewCount??42;
  return {...pane,viewCount:count};
 }
 const span=NATIVE_FIXED_CHART_INTERVALS[pane.interval];
 const end=next.endTime;
 const validEnd=end!==null&&Number.isSafeInteger(end)&&end>=0&&end<253402300799999&&(end+1)%span===0;
 return {...pane,viewCount:Number.isFinite(next.count)?Math.max(20,Math.min(10000,Math.round(next.count))):pane.viewCount??42,
  futureBars:validEnd?0:Number.isFinite(next.futureBars)?Math.max(0,Math.min(48,Math.round(next.futureBars!))):0,
  end:validEnd?end:undefined};
}
/** Resolve the actual comparison plot, not its price-axis gutter or padding. */
export function workspacePlotBarAt(rows:readonly Candle[],x:number,y:number):Candle|null{
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<6||x>=272||y<8||y>111||!rows.length)return null;
  return rows[Math.floor((x-6)/266*rows.length)]??null;
}

/** Canonical read-only source admission shared by comparison and research.
 * A display ticker or mismatched spot/perpetual record is not a feed identity. */
export function workspaceMarketVenue(market:VetoMarket|null):ChartCandleVenue|null{
  if(!market||!isChartMarketCoin(market.coin))return null;
  if(market.venue==="Hyperliquid")return !market.coin.startsWith("BINANCE:")&&
    (market.kind==="spot"||market.kind==="perp")?"hyperliquid":null;
  if(market.venue!=="Binance"||!market.binanceSymbol||!/^[A-Z0-9]{3,32}$/.test(market.binanceSymbol))return null;
  if(market.binanceMarket==="spot"&&market.kind==="spot"&&market.coin===`BINANCE:SPOT:${market.binanceSymbol}`)return "binance-spot";
  if(market.binanceMarket==="usdm"&&market.kind==="perp"&&market.coin===`BINANCE:USDM:${market.binanceSymbol}`)return "binance-usdm";
  return null;
}

/** Read-only evidence for the actual closed prefix of a comparison pane.
 * Historical metrics are explicitly reconstructed, never presented as current
 * or as a decision made in the past. No additional provider request. */
export function workspaceTechnicalSummary(history:readonly Candle[],market:VetoMarket|null,interval:WorkspaceInterval,
  sourceStatus:"loading"|"current"|"unavailable"|"stale",historical:boolean,observedAt:number,fetchedAt:number=observedAt){
  const last=history.at(-1);
  if(!market||sourceStatus!=="current"||!last||!Number.isSafeInteger(observedAt)||
    last.closeTime>=observedAt||!isChartSourceFetchRecent(fetchedAt,observedAt)||last.closeTime>=fetchedAt||(!historical&&!isChartCloseCurrent(last.closeTime,interval,observedAt)))return null;
  const venue=workspaceMarketVenue(market);
  if(!venue)return null;
  const evidence=buildNativeChartEvidence(history,market.coin,venue,interval,historical?last.closeTime+1:observedAt);
  if(!evidence||evidence.result.lastCloseTime!==last.closeTime)return null;
  const {result}=evidence;
  return {result,direction:result.direction,rsi:result.rsi14,atr:result.atr14,support:result.supports[0]?.price??null,
    resistance:result.resistances[0]?.price??null,bars:result.rows.length,asOf:last.closeTime,historical,objects:evidence.objects, layers:evidence.projection.layers};
}

export type WorkspaceCursorOwner="svg"|"native"| `comparison:${string}`;
export type WorkspaceCursorState={owner:WorkspaceCursorOwner;time:number}|null;
/** Only the current publisher may clear the shared cursor; late cleanup
 * from a replaced pane must not clear another pane's new observation. */
export function publishChartWorkspaceCursor(previous:WorkspaceCursorState,owner:WorkspaceCursorOwner,time:number|null):WorkspaceCursorState{
  if(time===null)return previous?.owner===owner?null:previous;
  if(!Number.isSafeInteger(time)||time<0)return previous;
  return previous?.owner===owner&&previous.time===time?previous:{owner,time};
}


/** A linked historical jump can only use a primary candle already closed at
 * the selected secondary close. Hover may locate a containing candle; a
 * historical cut must not reveal that candle's later OHLCV. */
export function workspaceClosedAtOrBefore(rows:readonly Candle[],time:number):number{
  if(!Number.isSafeInteger(time)||time<0||!rows.length||time>rows.at(-1)!.closeTime)return -1;
  for(let i=rows.length-1;i>=0;i--){
    const row=rows[i]!;
    if(row.closeTime<=time)return i;
  }
  return -1;
}


/** Explicit one-shot alignment. Independent market identities, studies and
 * inactive layout are preserved. Historical cuts are not silently carried
 * across a changed interval or across an explicit return to latest. */
export function alignWorkspaceComparison(workspace:ChartWorkspace,action:
 {kind:"INTERVAL";interval:WorkspaceInterval}|{kind:"RANGE";bars:WorkspacePane["bars"]}|{kind:"LATEST"}):ChartWorkspace{
 if(workspace.size===1)return workspace;
 if(action.kind==="INTERVAL"&&!WORKSPACE_INTERVALS.includes(action.interval))return workspace;
 if(action.kind==="RANGE"&&!WORKSPACE_PANE_RANGES.some(n=>n===action.bars))return workspace;
 const size=workspace.size;
 return {...workspace,layouts:{...workspace.layouts,[size]:workspace.layouts[size].map(pane=>{
   if(action.kind==="INTERVAL")return pane.interval===action.interval?pane:{...pane,interval:action.interval,end:undefined};
   if(action.kind==="RANGE")return {...pane,bars:action.bars,viewCount:undefined,futureBars:undefined};
   return {...pane,end:undefined};
 })}};
}


export type WorkspaceComparisonSource={
 market:VetoMarket|null;interval:WorkspaceInterval;
 kind:"PRIMARY"|"FETCH"|"SHARED"|"UNAVAILABLE";leader:number|null;
};
/** One fetch owner per exact verified market and interval in the active layout.
 * A secondary may reuse the primary's receipt, never a similar ticker. */
export function planWorkspaceComparisonSources(workspace:ChartWorkspace,primary:VetoMarket|null,
 primaryInterval:string,markets:readonly VetoMarket[]):WorkspaceComparisonSource[]{
 if(workspace.size===1)return [];
 const leaders=new Map<string,number>();
 return workspace.layouts[workspace.size].map((pane,index)=>{
   const market=pane.market?markets.find(m=>m.coin===pane.market)??null:primary;
   const venue=workspaceMarketVenue(market);
   const common={market,interval:pane.interval};
   if(!market||!venue)return {...common,kind:"UNAVAILABLE",leader:null};
   if(primary&&workspaceMarketVenue(primary)===venue&&market.coin===primary.coin&&pane.interval===primaryInterval)
     return {...common,kind:"PRIMARY",leader:null};
   const key=JSON.stringify([venue,market.coin,pane.interval]);
   const leader=leaders.get(key);
   if(leader!==undefined)return {...common,kind:"SHARED",leader};
   leaders.set(key,index);
   return {...common,kind:"FETCH",leader:index};
 });
}

/** Bounded rolling lookback. Expand only as needed for the requested closed
 * cutoff and viewport, retain at least 60 earlier bars for analysis warmup.
 * Binance's existing adapter is limited to 500; Hyperliquid research to 3000.
 * This is not arbitrary historical paging or a guarantee of provider coverage. */
export function workspaceHistoryLimit(pane:WorkspacePane,sharedEnd:number|null,now:number,venue:ChartCandleVenue|null):number{
 const span=NATIVE_FIXED_CHART_INTERVALS[pane.interval];
 const count=Math.max(20,Math.min(10000,pane.viewCount??pane.bars??42));
 const end=Math.min(pane.end??Infinity,sharedEnd??Infinity);
 const offset=Number.isFinite(end)&&Number.isSafeInteger(now)?Math.max(0,Math.ceil((now-end)/span)):0;
 const needed=count+60+offset;
 const limits=venue==="hyperliquid"?[120,240,500,1000,3000]:[120,240,500];
 return limits.find(limit=>limit>=needed)??limits.at(-1)!;
}

/** Merge history demand for consumers that share the exact same fetch owner. */
export function workspaceHistoryLimits(workspace:ChartWorkspace,sources:readonly WorkspaceComparisonSource[],sharedEnd:number|null,now:number):number[]{
 if(workspace.size===1)return [];
 const limits=sources.map(()=>120);
 workspace.layouts[workspace.size].forEach((pane,index)=>{
   const source=sources[index];
   if(!source||source.leader===null||(source.kind!=="FETCH"&&source.kind!=="SHARED"))return;
   const requested=workspaceHistoryLimit(pane,workspace.linked?sharedEnd:null,now,workspaceMarketVenue(source.market));
   limits[source.leader]=Math.max(limits[source.leader]??120,requested);
 });
 return limits;
}
