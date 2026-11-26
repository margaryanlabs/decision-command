import {projectRendererEvidence,projectRendererLayers,type RendererEvidenceContext} from "./chart-renderer-evidence.ts";
import type {AutoChartResult} from "./auto-chart-analysis.ts";
import type {ChartIntelligenceObject} from "./chart-intelligence.ts";

/** Native terminal comparison consumes the current canonical closed slice.
 * No BTC defaults, extra requests, reanalysis, or comparison-only object cap. */
export function buildTerminalNativeModel(result:AutoChartResult,objects:readonly ChartIntelligenceObject[],context:RendererEvidenceContext){
  const ready=result.status==="READY"&&result.lastCloseTime!=null&&
    result.rows.at(-1)?.closeTime===result.lastCloseTime&&result.lastCloseTime<context.asOf;
  const eligible=ready?objects:[];
  const base=projectRendererEvidence(result.rows,eligible,context);
  const extended=projectRendererLayers(result,eligible.filter(o=>o.kind==="swing"||o.kind==="structure_event"||o.kind==="fibonacci"),context,result.lastCloseTime);
  return {result,plot:result,objects:base.projected,extendedLayers:extended.layers,
    withheldIds:ready?[...new Set([...base.withheldIds,...extended.withheldIds])]:objects.map(o=>o.id)};
}
