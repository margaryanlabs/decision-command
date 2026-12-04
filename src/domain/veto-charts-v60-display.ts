/**
 * VETO Charts V60: ergonomic display presets only.
 * Reuse the existing presentation modes/layers, never change OHLCV,
 * scenario admission, saved drawings or market identity.
 */
import type { ChartLayer, ChartMode } from "./chart-intelligence.ts";

export type V60VisualMode = "clean" | "smart" | "pro";
export const V60_SMART_LAYERS: readonly ChartLayer[] =
  ["levels","structure"];
export const V60_PRO_LAYERS: readonly ChartLayer[] =
  ["levels","structure","trendlines","pivots","fibonacci","ema"];

export function v60VisualMode(mode: ChartMode): V60VisualMode {
  return mode === "clean" ? "clean" : mode === "forensic" ? "pro" : "smart";
}

export function v60VisualPreset(mode: V60VisualMode): {
  mode: ChartMode; layers?: ChartLayer[]; selectedId: null;
} {
  if (mode === "clean") return {mode:"clean",selectedId:null};
  if (mode === "smart")
    return {mode:"intelligence",layers:[...V60_SMART_LAYERS],selectedId:null};
  return {mode:"forensic",layers:[...V60_PRO_LAYERS],selectedId:null};
}

/** Stable public explanation, not a confidence or signal quality ranking. */
export const V60_VISUAL_DESCRIPTIONS = {
  clean: {
    ru:"Свечи, объёмы и ваши рисунки. Аналитические слои скрыты.",
    en:"Candles, volume and your own drawings. Analysis overlays are hidden.",
  },
  smart: {
    ru:"Главные S/R и структура. Объяснения открываются по нажатию.",
    en:"Key S/R and structure. Evidence opens on demand.",
  },
  pro: {
    ru:"Все доступные проверенные слои: EMA, Fibonacci, pivots, трендовые и структура.",
    en:"All available verified layers: EMA, Fibonacci, pivots, trendlines and structure.",
  },
} as const;


/** Presentation may cross timeframe boundaries. Evidence selection, cursor,
 * drawing identity and trading state may not. Explicit destination settings
 * take precedence over defaults inherited on the first visit. */
export function inheritedChartPresentation(source:{
  mode:ChartMode;layers:readonly ChartLayer[];
  studies:readonly import("./chart-studies.ts").ChartStudy[];
}){
  return {mode:source.mode==="scenarios"?"intelligence" as const:source.mode,
    layers:[...source.layers],studies:source.studies.map(study=>({...study})),selectedId:null};
}


/** Common layer vocabulary and selection policy. A disabled layer cannot
 * retain a selected object; enabling a layer is presentation, not analysis. */
export const V60_LAYER_OPTIONS: readonly {id:ChartLayer;ru:string;en:string}[]=[
  {id:"levels",ru:"Зоны S/R",en:"S/R zones"},
  {id:"trendlines",ru:"Трендовые",en:"Trendlines"},
  {id:"structure",ru:"BOS / Shift?",en:"BOS / Shift?"},
  {id:"fibonacci",ru:"Fibonacci",en:"Fibonacci"},
  {id:"ema",ru:"EMA 20 / 50",en:"EMA 20 / 50"},
  {id:"pivots",ru:"HH/HL/LH/LL",en:"HH/HL/LH/LL"},
];
export function toggleV60Layer(source:{mode:ChartMode;layers:readonly ChartLayer[];selectedId:string|null},layer:ChartLayer,
  selectedLayer:ChartLayer|null,fibonacciId:string|null){
  const enabled=source.layers.includes(layer);
  return {
    mode:source.mode==="clean"?"intelligence" as const:source.mode,
    selectedId:!enabled&&layer==="fibonacci"&&fibonacciId?fibonacciId:enabled&&selectedLayer===layer?null:source.selectedId,
    layers:enabled?source.layers.filter(item=>item!==layer):[...source.layers,layer],
  };
}

/** Resolve inspector selection only against a unique, currently enabled
 * registry object. Persisted IDs are preferences, not evidence receipts. */
export function resolveV60Selection<T extends {id:string}>(objects:readonly T[],
 source:{mode:ChartMode;layers:readonly ChartLayer[];selectedId:string|null},layerOf:(object:T)=>ChartLayer):T|null{
 if(source.mode==="clean"||!source.selectedId)return null;
 const matching=objects.filter(object=>object.id===source.selectedId);
 if(matching.length!==1)return null;
 const object=matching[0]!;
 return source.layers.includes(layerOf(object))?object:null;
}
