/**
 * Public, fail-closed per-asset pipeline evidence for HTTP + MCP.
 * Only public projection timestamps/statuses; never exchange quotes, keys,
 * account information, execution authority, or private incident metadata.
 */
import { PRODUCTION_DECISION_SYMBOLS } from "./instrument-identity.ts";
import { assessVetoPipeline, VETO_PIPELINE_STAGES } from "./veto-pipeline-reliability.ts";
import type { EyeMarketReport } from "./eye-lite-market.ts";

const STATUS = new Set(["LIVE","PENDING","DEGRADED","UNAVAILABLE"]);
const STAGES:ReadonlySet<string> = new Set(VETO_PIPELINE_STAGES);
const SYMBOLS:ReadonlySet<string> = new Set(PRODUCTION_DECISION_SYMBOLS);
const PROJECTION_MAX_AGE_MS = 15_000;
const MAX_ROWS = 40;
type Raw = Record<string,unknown>;

function object(value:unknown):value is Raw {
  return typeof value==="object" && value!==null && !Array.isArray(value);
}

/** A current exchange observation can restore the market stage only. */
export function buildVetoMarketFallbackReadout(
  report: EyeMarketReport, reason: string, nowMs: number, symbol?: string,
) {
  if (report.upstreamStatus !== "CURRENT" || report.status === "UNAVAILABLE") return null;
  const rows = report.markets.flatMap(market => {
    const age = nowMs - market.priceObservedAt;
    if (!SYMBOLS.has(market.symbol) || (symbol && market.symbol !== symbol) ||
        !Number.isFinite(age) || age < -1000 || age > 90_000 ||
        !Number.isFinite(market.markPx) || market.markPx <= 0) return [];
    return [{
      dataset: "market", instrument_id: market.symbol, status: "LIVE",
      observed_at: new Date(market.priceObservedAt).toISOString(),
      updated_at: new Date(nowMs).toISOString(), stale_after_seconds: 90,
    }];
  });
  const readout = rows.length ? buildVetoPublicPipelineReadout(rows, nowMs, symbol) : null;
  return readout ? {
    ...readout, status: "PARTIAL" as const, source: "HYPERLIQUID_MARKET_FALLBACK",
    reason, liveExchangeQuoteVerified: false,
    disclaimer: "Exchange market observations only. VETO processing stages and execution remain unverified.",
  } : null;
}
function clock(value:unknown):number|null{
  if(typeof value!=="string"||value.length>80)return null;
  const ms=Date.parse(value);
  return Number.isFinite(ms)?ms:null;
}
export function buildVetoPublicPipelineReadout(
  input:unknown, nowMs:number=Date.now(), requestedSymbol?:string,
) {
  if(!Array.isArray(input)||input.length>MAX_ROWS||!Number.isFinite(nowMs)||
      (requestedSymbol!==undefined&&!SYMBOLS.has(requestedSymbol)))return null;
  const seen=new Set<string>();
  const rows:{
    dataset:string;instrument_id:string;effectiveStatus:"LIVE"|"PENDING"|"DEGRADED"|"UNAVAILABLE";
    evidenceAgeMs:number|null;projectionAgeMs:number|null;observed_at:string|null
  }[]=[];
  let rejectedRows=0;
  for(const raw of input){
    if(!object(raw)||typeof raw["dataset"]!=="string"||typeof raw["instrument_id"]!=="string"||
        !STAGES.has(raw["dataset"])||!SYMBOLS.has(raw["instrument_id"]))return null;
    const key=raw["instrument_id"]+":"+raw["dataset"];
    if(seen.has(key))return null;
    seen.add(key);
    const projected=clock(raw["updated_at"]);
    const observed=clock(raw["observed_at"]);
    const threshold=raw["stale_after_seconds"];
    const status=raw["status"];
    if(!STATUS.has(status as string) ||
       typeof threshold!=="number"||!Number.isInteger(threshold)||threshold<1||threshold>3600)
      return null;
    const projectionAge=projected===null?null:nowMs-projected;
    const evidenceAge=observed===null?null:nowMs-observed;
    const freshProjection=projectionAge!==null&&projectionAge>=-1000&&projectionAge<=PROJECTION_MAX_AGE_MS;
    const freshEvidence=evidenceAge!==null&&evidenceAge>=-1000&&evidenceAge<=threshold*1000;
    const effectiveStatus=freshProjection&&freshEvidence?(status as "LIVE"|"PENDING"|"DEGRADED"|"UNAVAILABLE"):
      observed===null&&freshProjection?(status==="UNAVAILABLE"?"UNAVAILABLE":"PENDING"):"DEGRADED";
    if(effectiveStatus!=="LIVE")rejectedRows++;
    rows.push({
      dataset:raw["dataset"],instrument_id:raw["instrument_id"],
      effectiveStatus,
      evidenceAgeMs:evidenceAge===null?null:Math.max(0,evidenceAge),
      projectionAgeMs:projectionAge===null?null:Math.max(0,projectionAge),
      observed_at:observed===null?null:new Date(observed).toISOString(),
    });
  }
  // A successful but incomplete public response is PARTIAL, never a healthy 10/10.
  const assessed=assessVetoPipeline(rows,"LIVE");
  const assets=requestedSymbol?assessed.assets.filter(a=>a.symbol===requestedSymbol):assessed.assets;
  const complete=assets.filter(a=>a.diagnosis==="CURRENT").length;
  return {
    kind:"VETO_PUBLIC_PIPELINE_HEALTH_V1",
    checkedAt:new Date(nowMs).toISOString(),
    status:complete===assets.length?"CURRENT":"PARTIAL",
    source:"PUBLIC_VETO_DATA_HEALTH_LATEST",
    inspectedAssets:assets.length,
    currentAssets:complete,
    observedRows:rows.length,
    degradedOrUnverifiedRows:rejectedRows,
    stages:[...VETO_PIPELINE_STAGES],
    assets,
    authorizesTrade:false,
    liveExchangeQuoteVerified:false,
    isFutureUptimeGuarantee:false,
    disclaimer:"Dated public source/scoring/state/model evidence. Pipeline health does not verify trade actions, future uptime, exchange quotes or orders.",
  };
}
