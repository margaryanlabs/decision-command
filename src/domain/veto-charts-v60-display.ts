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
