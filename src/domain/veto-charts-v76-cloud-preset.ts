/**
 * VETO Charts V76 — explicit, opt-in cloud chart preference sync.
 * Never sync manual drawing history, replay, executions, viewports or secrets.
 * Existing on-device workspaces are preserved unless the user actively restores.
 */
import {isChartMarketCoin} from "./veto-market-catalog.ts";
import type {ChartLayer,ChartMode} from "./chart-intelligence.ts";
import type {AutoChartInterval} from "./auto-chart-analysis.ts";

export const VETO_CLOUD_WORKSPACE_KEY="veto-charts-workspace-v10";
export const VETO_CLOUD_THEME_KEY="veto-terminal-v19-theme";
export const VETO_CLOUD_DRAWINGS_KEY="veto-charts-user-drawings-v10";

const INTERVALS=["5m","15m","1h","4h","1d"] as const;
const MODES=["clean","intelligence","scenarios","forensic"] as const;
const LAYERS=["levels","ema","fibonacci","pivots","trendlines","structure"] as const;
const MAX_WORKSPACE_BYTES=250_000;

export type VetoCloudChartPreset={
  symbol:string;
  interval:AutoChartInterval;
  theme:"light"|"dark";
  mode:ChartMode;
  layers:ChartLayer[];
};

const obj=(value:unknown):value is Record<string,unknown>=>
  value!==null&&typeof value==="object"&&!Array.isArray(value);
const isInterval=(v:unknown):v is AutoChartInterval=>
  typeof v==="string"&&(INTERVALS as readonly string[]).includes(v);
const isMode=(v:unknown):v is ChartMode=>
  typeof v==="string"&&(MODES as readonly string[]).includes(v);
const isLayer=(v:unknown):v is ChartLayer=>
  typeof v==="string"&&(LAYERS as readonly string[]).includes(v);

export function validateCloudChartPreset(value:unknown):VetoCloudChartPreset|null{
  if(!obj(value)||!isChartMarketCoin(value["symbol"])||
     !isInterval(value["interval"])||!isMode(value["mode"])||
     (value["theme"]!=="light"&&value["theme"]!=="dark")||
     !Array.isArray(value["layers"])||value["layers"].length>6||
     !value["layers"].every(isLayer))return null;
  return {
    symbol:value["symbol"],interval:value["interval"],theme:value["theme"],mode:value["mode"],
    layers:[...new Set(value["layers"] as ChartLayer[])],
  };
}

/** Capture only the active chart's preferences. Preserve all other local data. */
export function captureLocalChartPreset(
  workspaceRaw:string|null,themeRaw:string|null,
):VetoCloudChartPreset|null{
  if(!workspaceRaw||workspaceRaw.length>MAX_WORKSPACE_BYTES)return null;
  try{
    const saved=JSON.parse(workspaceRaw) as unknown;
    if(!obj(saved)||!isChartMarketCoin(saved["symbol"])||!isInterval(saved["interval"]))
      return null;
    const key=saved["symbol"]+":"+saved["interval"];
    const view=obj(saved["views"])?saved["views"][key]:null;
    const mode=obj(view)&&isMode(view["mode"])?view["mode"]:"intelligence";
    const layers=obj(view)&&Array.isArray(view["layers"])
      ? [...new Set(view["layers"].filter(isLayer))].slice(0,6)
      : ["levels","structure"] as ChartLayer[];
    return validateCloudChartPreset({
      symbol:saved["symbol"],interval:saved["interval"],
      theme:themeRaw==="light"?"light":"dark",mode,layers,
    });
  }catch{return null;}
}

/**
 * Merge a cloud preference into the existing local workspace. This updates
 * only one chart's visual mode/layers and selected market/timeframe; drawing
 * storage and other instrument views are never read or written.
 * Invalid existing local JSON must never be overwritten.
 */
export function mergeCloudChartPreset(
  workspaceRaw:string|null,presetRaw:unknown,viewportCount=84,
):string|null{
  const preset=validateCloudChartPreset(presetRaw);
  if(!preset)return null;
  if(workspaceRaw&&workspaceRaw.length>MAX_WORKSPACE_BYTES)return null;
  let workspace:Record<string,unknown>={};
  try{
    if(workspaceRaw){
      const parsed=JSON.parse(workspaceRaw) as unknown;
      if(!obj(parsed)||!obj(parsed["views"])&&parsed["views"]!==undefined)return null;
      workspace=parsed;
    }
  }catch{return null;}
  const key=preset["symbol"]+":"+preset["interval"];
  const views=obj(workspace["views"])?workspace["views"]:{};
  const prior=obj(views[key])?views[key]:{};
  const count=Math.max(20,Math.min(240,Math.round(
    Number.isFinite(viewportCount)?viewportCount:84)));
  const viewport=obj(prior["viewport"])&&
    typeof prior["viewport"]["count"]==="number"&&
    Number.isFinite(prior["viewport"]["count"])&&
    typeof prior["viewport"]["futureBars"]==="number"&&
    Number.isFinite(prior["viewport"]["futureBars"])
      ? prior["viewport"]
      : {count,endTime:null,futureBars:Math.round(count*.22)};
  return JSON.stringify({
    ...workspace,
    symbol:preset["symbol"],
    interval:preset["interval"],
    views:{..["views"],[key]:{
      ...prior,mode:preset["mode"],layers:preset["layers"],
      selectedId:null,viewport,
    }},
  });
}
