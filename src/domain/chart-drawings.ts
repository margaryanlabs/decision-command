import { isChartMarketCoin } from "./veto-market-catalog.ts";

export const DRAWING_TOOLS = {
  horizontal: { en: "Level", ru: "Уровень", anchors: 1 },
  trendline: { en: "Trendline", ru: "Трендовая", anchors: 2 },
  vertical: { en: "Vertical line", ru: "Вертикальная линия", anchors: 1 },
  "horizontal-ray": { en: "Horizontal ray", ru: "Горизонтальный луч", anchors: 1 },
  ray: { en: "Ray", ru: "Луч", anchors: 2 },
  extended: { en: "Extended line", ru: "Продлённая линия", anchors: 2 },
  rectangle: { en: "Rectangle", ru: "Прямоугольник", anchors: 2 },
  "price-range": { en: "Price and time range", ru: "Диапазон цены и времени", anchors: 2 },
  fibonacci: { en: "Fibonacci retracement", ru: "Коррекция Фибоначчи", anchors: 2 },
} as const;

export type DrawingKind = keyof typeof DRAWING_TOOLS;
export type DrawingTool = "cursor" | DrawingKind;

export function isDrawingKind(value: unknown): value is DrawingKind {
  return typeof value === "string" && Object.hasOwn(DRAWING_TOOLS, value);
}

export type DrawingPoint = { time: number; price: number };
/** An unfinished two-anchor drawing is scoped to the active tool and observed data.
 * Losing permission or changing tools retires only the draft, never saved history. */
export function currentDrawingDraft(draft:{tool:DrawingTool;point:DrawingPoint}|null,tool:DrawingTool,editable:boolean,canAdd:boolean,replaying:boolean,observed:ReadonlySet<number>):DrawingPoint|null{
 if(!draft||tool==="cursor"||draft.tool!==tool||DRAWING_TOOLS[tool].anchors!==2||!editable||!canAdd||replaying)return null;
 const point=draft.point;
 return Number.isSafeInteger(point.time)&&observed.has(point.time)&&Number.isFinite(point.price)&&point.price>0?point:null;
}

export type ManualChartDrawing = {
  id: string;
  origin: "USER";
  symbol: string;
  interval: string;
  kind: DrawingKind;
  locked?: boolean;
  hidden?: boolean;
  points: DrawingPoint[];
};
/** A manual anchor's timestamp is NOT evidence that the drawing existed then. 
 * Until creation time is captured and verifiable, do not project user sketches into Replay. */
export function drawingsForChartSlice(
  drawings: readonly ManualChartDrawing[],
  replaying: boolean,
): ManualChartDrawing[] {
  return replaying ? [] : [...drawings];
}

/** A horizontal price annotation remains meaningful after its original
 * candle ages out of the bounded feed. Trendlines need both real time anchors
 * in the loaded market slice; never fabricate coordinates for missing bars. */
export function renderableManualDrawings(
  drawings: readonly ManualChartDrawing[],
  replaying: boolean,
  loadedCloseTimes: ReadonlySet<number>,
): ManualChartDrawing[] {
  if (replaying) return [];
  return drawings.filter((drawing) => !drawing.hidden && (
    drawing.kind === "horizontal" ||
    drawing.points.every((point) => loadedCloseTimes.has(point.time))
  ));
}

/**
 * One manual anchor edit, validated against the already-observed candle series.
 * Never invent a timestamp between candles, merge the two trendline anchors,
 * or silently clamp an invalid price. Returning null means no change is valid.
 * The caller commits the result once on release for a single Undo step.
 */
export function moveManualDrawingAnchor(
  drawing: ManualChartDrawing,
  anchorIndex: number,
  next: DrawingPoint,
  loadedCloseTimes: ReadonlySet<number>,
): ManualChartDrawing | null {
  if (
    drawing.locked || drawing.hidden ||
    !Number.isInteger(anchorIndex) ||
    anchorIndex < 0 ||
    anchorIndex >= drawing.points.length ||
    !Number.isSafeInteger(next.time) ||
    !loadedCloseTimes.has(next.time) ||
    !Number.isFinite(next.price) ||
    next.price <= 0
  ) return null;
  const points = drawing.points.map((point, index) =>
    index === anchorIndex ? { time: next.time, price: next.price } : point,
  );
  if (points.length === 2 && points[0]!.time === points[1]!.time) return null;
  return { ...drawing, points };
}

/** Atomic translation of an annotation; every destination must be observed. */
export function translateManualDrawing(drawing:ManualChartDrawing,timeDelta:number,priceDelta:number,loadedCloseTimes:ReadonlySet<number>):ManualChartDrawing|null{
 if(drawing.locked||drawing.hidden||!Number.isSafeInteger(timeDelta)||!Number.isFinite(priceDelta)||drawing.points.length!==DRAWING_TOOLS[drawing.kind].anchors)return null;
 const dt=drawing.kind==="horizontal"?0:timeDelta;
 const dp=drawing.kind==="vertical"?0:priceDelta;
 const points=drawing.points.map(point=>({time:point.time+dt,price:point.price+dp}));
 // A horizontal level is a price-only annotation. Its original observed
 // timestamp is preserved even after the rolling history has retired it.
 // Every other tool still requires both source and destination candles.
 if(points.some((point,index)=>!Number.isSafeInteger(point.time)||point.time<=0||!Number.isFinite(point.price)||point.price<=0||
   (drawing.kind!=="horizontal"&&(!loadedCloseTimes.has(drawing.points[index]!.time)||!loadedCloseTimes.has(point.time)))))return null;
 if(new Set(points.map(point=>point.time)).size!==points.length)return null;
 return {...drawing,points};
}

export type DrawingHistory = {
  past: ManualChartDrawing[][];
  present: ManualChartDrawing[];
  future: ManualChartDrawing[][];
};
export const emptyDrawingHistory = (): DrawingHistory => ({ past: [], present: [], future: [] });
export function commitDrawingHistory(
  history: DrawingHistory,
  next: ManualChartDrawing[],
): DrawingHistory {
  if (JSON.stringify(next) === JSON.stringify(history.present)) return history;
  return { past: [...history.past.slice(-39), history.present], present: next, future: [] };
}
/** Manager actions share a single undoable transaction per object. */
export function changeDrawingFlag(history:DrawingHistory,id:string,flag:"locked"|"hidden"):DrawingHistory{
 if(!history.present.some(item=>item.id===id))return history;
 return commitDrawingHistory(history,history.present.map(item=>item.id===id?{...item,[flag]:!item[flag]}:item));
}

export function undoDrawingHistory(history: DrawingHistory): DrawingHistory {
  const previous = history.past.at(-1);
  return previous
    ? {
        past: history.past.slice(0, -1),
        present: previous,
        future: [history.present, ...history.future],
      }
    : history;
}
export function redoDrawingHistory(history: DrawingHistory): DrawingHistory {
  const next = history.future[0];
  return next
    ? { past: [...history.past, history.present], present: next, future: history.future.slice(1) }
    : history;
}

/** Separate undo/redo timelines for each symbol + timeframe, with one legacy
 * browser-storage format containing all saved drawing objects. */
export type DrawingHistories = Record<string, DrawingHistory>;
export const MAX_DRAWINGS_PER_MARKET = 100;
export const MAX_DRAWINGS_TOTAL = 15 * MAX_DRAWINGS_PER_MARKET;
export const drawingHistoryKey = (symbol: string, interval: string) => symbol + ":" + interval;

/** Fail closed on invalid schema, duplicate IDs or per-market overflows.
 * A failed hydration must not auto-save a truncated replacement store. */
export function isSupportedManualDrawingStore(input: unknown): input is ManualChartDrawing[] {
  if (!Array.isArray(input) || input.length > MAX_DRAWINGS_TOTAL) return false;
  const ids = new Set<string>();
  const counts = new Map<string, number>();
  for (const candidate of input) {
    if (!isManualChartDrawing(candidate)) return false;
    const key = drawingHistoryKey(candidate.symbol, candidate.interval);
    const recordId = key + ":" + candidate.id;
    if (ids.has(recordId)) return false;
    ids.add(recordId);
    const count = (counts.get(key) ?? 0) + 1;
    if (count > MAX_DRAWINGS_PER_MARKET) return false;
    counts.set(key, count);
  }
  return true;
}

export function restoreDrawingHistories(input: unknown): DrawingHistories {
  const histories: DrawingHistories = {};
  if (!Array.isArray(input)) return histories;
  // Only validated shapes from the existing local-storage format are accepted.
  for (const drawing of input.filter(isManualChartDrawing).slice(-MAX_DRAWINGS_TOTAL)) {
    const key = drawingHistoryKey(drawing.symbol, drawing.interval);
    if (!histories[key]) histories[key] = emptyDrawingHistory();
    const drawings = histories[key]!.present;
    drawings.push(drawing);
    if (drawings.length > MAX_DRAWINGS_PER_MARKET) drawings.shift();
  }
  return histories;
}

export function flattenDrawingHistories(histories: DrawingHistories): ManualChartDrawing[] {
  // Persist the previous array format for existing installations and rollbacks.
  // New additions are capped independently of venue or timeframe.
  // Never drop drawings from another market merely because a different market
  // was edited later or happened to be last in Object.values() order.
  return Object.values(histories)
    .flatMap((history) => history.present);
}

export function updateMarketDrawingHistory(
  histories: DrawingHistories,
  key: string,
  update: (current: DrawingHistory) => DrawingHistory,
): DrawingHistories {
  const current = histories[key] ?? emptyDrawingHistory();
  const next = update(current);
  return next === current ? histories : { ...histories, [key]: next };
}

function validDrawingShape(value:unknown,intervals:readonly string[]):value is ManualChartDrawing {
  if (!value || typeof value !== "object") return false;
  const d = value as Partial<ManualChartDrawing>;
  return (
    d.origin === "USER" &&
    typeof d.id === "string" &&
    d.id.length > 0 && d.id.length < 150 &&
    isChartMarketCoin(d.symbol) &&
    intervals.includes(d.interval ?? "") &&
    isDrawingKind(d.kind) &&
    (d.locked === undefined || typeof d.locked === "boolean") &&
    (d.hidden === undefined || typeof d.hidden === "boolean") &&
    Array.isArray(d.points) &&
    d.points.length === DRAWING_TOOLS[d.kind].anchors &&
    d.points.every(
      (p) => p && Number.isSafeInteger(p.time) && p.time > 0 && Number.isFinite(p.price) && p.price > 0,
    ) &&
    (d.points.length === 1 || d.points[0]!.time !== d.points[1]!.time)
  );
}

export function isManualChartDrawing(value:unknown):value is ManualChartDrawing {
  return validDrawingShape(value,["5m","15m","1h","4h","1d"]);
}

/** Separate preview-only storage contract: legacy/cloud drawing ledgers
 * retain their existing five-interval admission and rollback compatibility. */
export function isResearchManualChartDrawing(value:unknown):value is ManualChartDrawing{
  return validDrawingShape(value,["1m","3m","30m","2h","8h","12h"]);
}
export function researchDrawingStorageKey(symbol:string,interval:string):string{
  return "veto-chart-research-drawings-v1:"+encodeURIComponent(symbol)+":"+interval;
}
export function validResearchDrawingStore(value:unknown,symbol:string,interval:string):value is ManualChartDrawing[]{
  if(!Array.isArray(value)||value.length>MAX_DRAWINGS_PER_MARKET)return false;
  const ids=new Set<string>();
  for(const drawing of value){
    if(!isResearchManualChartDrawing(drawing)||drawing.symbol!==symbol||drawing.interval!==interval||ids.has(drawing.id))return false;
    ids.add(drawing.id);
  }
  return true;
}
export function createResearchDrawing(symbol:string,interval:string,kind:DrawingKind,points:DrawingPoint[],id:string,observed:ReadonlySet<number>):ManualChartDrawing|null{
  const drawing:ManualChartDrawing={id,origin:"USER",symbol,interval,kind,points:points.map(p=>({...p}))};
  return isResearchManualChartDrawing(drawing)&&drawing.points.every(p=>observed.has(p.time))?drawing:null;
}

/** All geometry is derived from persisted price/time anchors and the current plot. */
export function drawingSegments(
  kind: DrawingKind, points: readonly DrawingPoint[],
  plot: { left: number; right: number; top: number; bottom: number;
    x: (time: number) => number; y: (price: number) => number },
): Array<{ x1: number; x2: number; y1: number; y2: number; label?: string }> {
  if(points.length!==DRAWING_TOOLS[kind]?.anchors||
     !points.every(p=>Number.isSafeInteger(p.time)&&p.time>0&&Number.isFinite(p.price)&&p.price>0)||
     ![plot.left,plot.right,plot.top,plot.bottom].every(Number.isFinite)||
     plot.right<=plot.left||plot.bottom<=plot.top)return [];
  const a = points[0]!;
  const x1 = plot.x(a.time);
  const y1 = plot.y(a.price);
  if(!Number.isFinite(y1)||(kind!=="horizontal"&&!Number.isFinite(x1)))return [];
  if (kind === "horizontal") return [{ x1: plot.left, x2: plot.right, y1, y2: y1 }];
  if (kind === "horizontal-ray") return [{ x1, x2: plot.right, y1, y2: y1 }];
  if (kind === "vertical") return [{ x1, x2: x1, y1: plot.top, y2: plot.bottom }];
  const b = points[1]!;
  const x2 = plot.x(b.time);
  const y2 = plot.y(b.price);
  if(![x2,y2].every(Number.isFinite))return [];
  if (kind === "rectangle" || kind === "price-range") return [
    { x1, x2, y1, y2: y1 }, { x1, x2, y1: y2, y2 },
    { x1, x2: x1, y1, y2 }, { x1: x2, x2, y1, y2 },
  ];
  if (kind === "fibonacci") return [0, .236, .382, .5, .618, .786, 1].map(ratio => {
    const y = plot.y(b.price + (a.price - b.price) * ratio);
    return { x1: Math.min(x1, x2), x2: Math.max(x1, x2), y1: y, y2: y, label: ratio * 100 + "%" };
  }).filter(segment=>Number.isFinite(segment.y1));
  const slope = (y2 - y1) / (x2 - x1);
  if (kind === "ray" && Number.isFinite(slope)) {
    const end = x2 >= x1 ? plot.right : plot.left;
    return [{ x1, x2: end, y1, y2: y1 + slope * (end - x1) }];
  }
  if (kind === "extended" && Number.isFinite(slope))
    return [{ x1: plot.left, x2: plot.right,
      y1: y1 + slope * (plot.left - x1), y2: y1 + slope * (plot.right - x1) }];
  return [{ x1, x2, y1, y2 }];
}

export const DEVICE_DRAWING_KEY = "veto-charts-user-drawings-v10";

export function mergeDrawingBackup(local: unknown, remote: unknown): ManualChartDrawing[] | null {
  if (!isSupportedManualDrawingStore(local) || !isSupportedManualDrawingStore(remote)) return null;
  const key = (drawing: ManualChartDrawing) => drawingHistoryKey(drawing.symbol, drawing.interval) + ":" + drawing.id;
  const drawings = new Map(local.map(drawing => [key(drawing), drawing]));
  for (const drawing of remote) {
    const id = key(drawing);
    const existing = drawings.get(id);
    if (!existing) drawings.set(id, drawing);
    else if (existing.kind !== drawing.kind || !!existing.locked !== !!drawing.locked ||
      !!existing.hidden !== !!drawing.hidden || existing.points.some((point, index) => {
        const saved = drawing.points[index];
        return point.time !== saved?.time || point.price !== saved.price;
      })) return null;
  }
  const merged = [...drawings.values()];
  return isSupportedManualDrawingStore(merged) ? merged : null;
}


/** Comparison panes share the existing device ledger, not a second writer.
 * Extended research intervals deliberately retain their separate store. */
export function supportsSharedDrawingHistory(interval:string):boolean{
 return ["5m","15m","1h","4h","1d"].includes(interval);
}
export type SharedDrawingAction=
 | {kind:"create";drawing:ManualChartDrawing}
 | {kind:"anchor";id:string;index:number;point:DrawingPoint}
 | {kind:"translate";original:ManualChartDrawing;timeDelta:number;priceDelta:number}
 | {kind:"coordinates";original:ManualChartDrawing;points:DrawingPoint[]}
 | {kind:"flag";id:string;flag:"locked"|"hidden"}
 | {kind:"delete";id:string}
 | {kind:"undo"|"redo"};
/** Atomic, validated per-market transaction shared by both storage formats. */
export function applyDrawingHistoryAction(current:DrawingHistory,symbol:string,interval:string,observed:ReadonlySet<number>,action:SharedDrawingAction,research=false):DrawingHistory{
 if(!isChartMarketCoin(symbol)||(research?!supportsResearchDrawingHistory(interval):!supportsSharedDrawingHistory(interval)))return current;
 const scoped=(d:ManualChartDrawing)=>d.symbol===symbol&&d.interval===interval;
 if(!current.present.every(scoped)||!(research?validResearchDrawingStore(current.present,symbol,interval):isSupportedManualDrawingStore(current.present)))return current;
 let next=current;
 switch(action.kind){
  case "create":{
   const d=action.drawing;
   if(!(research?isResearchManualChartDrawing(d):isManualChartDrawing(d))||!scoped(d)||d.hidden||d.locked||current.present.some(o=>o.id===d.id)||!d.points.every(p=>observed.has(p.time)))return current;
   // Own the committed anchors; caller-side edits cannot rewrite Undo history.
   next=commitDrawingHistory(current,[...current.present,{...d,points:d.points.map(p=>({...p}))}]);break;
  }
  case "anchor":{
   const old=current.present.find(d=>d.id===action.id);
   const updated=old&&moveManualDrawingAnchor(old,action.index,action.point,observed);
   if(updated)next=commitDrawingHistory(current,current.present.map(d=>d.id===old!.id?updated:d));break;
  }
  case "coordinates":{
   const old=current.present.find(d=>d.id===action.original.id);
   if(!old||old.locked||old.hidden||JSON.stringify(old)!==JSON.stringify(action.original)||action.points.length!==old.points.length)return current;
   const updated={...old,points:action.points.map(p=>({...p}))};
   if(!(research?isResearchManualChartDrawing(updated):isManualChartDrawing(updated))||!updated.points.every(p=>observed.has(p.time)))return current;
   next=commitDrawingHistory(current,current.present.map(d=>d.id===old.id?updated:d));break;
  }
  case "translate":{
   const old=current.present.find(d=>d.id===action.original.id);
   if(!old||JSON.stringify(old)!==JSON.stringify(action.original))return current;
   const updated=translateManualDrawing(old,action.timeDelta,action.priceDelta,observed);
   if(updated)next=commitDrawingHistory(current,current.present.map(d=>d.id===old.id?updated:d));break;
  }
  case "flag":next=changeDrawingFlag(current,action.id,action.flag);break;
  case "delete":next=commitDrawingHistory(current,current.present.filter(d=>d.id!==action.id||d.locked));break;
  case "undo":next=undoDrawingHistory(current);break;
  case "redo":next=redoDrawingHistory(current);break;
 }
 if(next===current||!next.present.every(scoped))return current;
 return (research?validResearchDrawingStore(next.present,symbol,interval):isSupportedManualDrawingStore(next.present))?next:current;
}
export function supportsResearchDrawingHistory(interval:string):boolean{
 return ["1m","3m","30m","2h","8h","12h"].includes(interval);
}
export function applySharedDrawingAction(histories:DrawingHistories,symbol:string,interval:string,observed:ReadonlySet<number>,action:SharedDrawingAction):DrawingHistories{
 if(!isChartMarketCoin(symbol)||!supportsSharedDrawingHistory(interval))return histories;
 const key=drawingHistoryKey(symbol,interval);
 const current=histories[key]??emptyDrawingHistory();
 const next=applyDrawingHistoryAction(current,symbol,interval,observed,action);
 if(next===current)return histories;
 const candidate={...histories,[key]:next};
 return isSupportedManualDrawingStore(flattenDrawingHistories(candidate))?candidate:histories;
}
