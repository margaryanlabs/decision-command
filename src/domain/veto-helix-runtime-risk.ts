/**
 * HELIX / Trusted server-side parser for the immutable QA Paper risk snapshot.
 * Never accepts a browser draft, localStorage or user-provided JSON as an
 * executable mandate. The worker loads this from service-role protected DB.
 */
import {HELIX_RISK_PRESETS,type HelixRiskMode} from "./veto-helix-risk-mandate.ts";
import type {HelixPaperRun,HelixPaperRiskBounds} from "./veto-helix-paper-simulator.ts";

export type HelixBoundRisk=HelixPaperRiskBounds&{
  runId:string;
  ownerId:string;
  mode:HelixRiskMode;
  maxTradesPerDay:number;
  paperOnly:true;
  leverage:1;
};
const number=(x:unknown):number|null=>{
  if(typeof x!=="number"&&typeof x!=="string")return null;
  if(typeof x==="string"&&!/^\d+(?:\.\d+)?$/.test(x))return null;
  const n=Number(x);return Number.isFinite(n)?n:null;
};
const safePct=(value:number|null,max:number):value is number=>
  value!==null&&value>0&&value<=max;
export function parseHelixBoundRisk(
  value:unknown,run:HelixPaperRun,
):HelixBoundRisk|null{
  if(!value||typeof value!=="object"||Array.isArray(value)||
    !run||typeof run.runId!=="string"||typeof run.ownerId!=="string")
    return null;
  const x=value as Record<string,unknown>;
  if(x["run_id"]!==run.runId||x["owner_user_id"]!==run.ownerId||
     !["CAPITAL_GUARD","BALANCED","DYNAMIC"].includes(String(x["mode"]))||
     x["paper_only"]!==true||x["leverage"]!==1||
     x["protocol_version"]!==1||!Array.isArray(x["symbols"])||
     x["symbols"].length<1||x["symbols"].length>3||
     new Set(x["symbols"]).size!==x["symbols"].length||
     x["symbols"].some((s:unknown)=>!["BTC","ETH","SOL"].includes(String(s)))||
     !x["symbols"].includes(run.symbol)||
     !["BOTH","LONG_ONLY","SHORT_ONLY"].includes(String(x["direction"])))
    return null;
  const mode=x["mode"] as HelixRiskMode,preset=HELIX_RISK_PRESETS[mode];
  const risk=number(x["risk_per_trade_pct"]),
    daily=number(x["daily_stop_pct"]),
    exposure=number(x["gross_exposure_pct"]),
    peak=number(x["peak_drawdown_pct"]),
    hold=number(x["maximum_holding_hours"]),
    spread=number(x["maximum_spread_bps"]),
    depth=number(x["minimum_book_depth_usd"]),
    trades=number(x["max_trades_per_day"]);
  if(!preset||!safePct(risk,preset.maxRiskPerTradePct)||
     !safePct(daily,preset.maxDailyStopPct)||
     !safePct(exposure,preset.maxGrossExposurePct)||
     peak!==preset.maxPeakDrawdownPct||
     hold!==preset.maxHoldingHours||trades!==preset.maxTradesPerDay||
     spread!==preset.maxSpreadBps||depth!==preset.minBookDepthUsd)
    return null;
  return {runId:run.runId,ownerId:run.ownerId,mode,
    riskPerTradePct:risk,dailyStopPct:daily,peakDrawdownPct:peak,
    grossExposurePct:exposure,maximumHoldingHours:hold,
    maxSpreadBps:spread,minimumBookDepthUsd:depth,
    maxTradesPerDay:trades,direction:x["direction"] as HelixBoundRisk["direction"],
    paperOnly:true,leverage:1};
}
