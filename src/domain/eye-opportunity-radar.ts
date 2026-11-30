import type {EyeImpactGraph} from "./eye-impact-graph.ts";
import {buildEyeRiskTransmission,type EyeRiskTransmission} from "./eye-risk-transmission.ts";

export type EyeOpportunityCandidate={
  publicationId:string;eventId:string;symbol:string;sourceUrl:string;sourceAt:number;reviewUntil:number;
  channel:EyeRiskTransmission["channel"];
  reason:"SOURCE_MENTION_AND_OBSERVED_RETURN"|"SOURCE_MENTION"|"OBSERVED_RETURN";
  observedReturns:EyeRiskTransmission["observedReturns"];
  requiredEvidence:EyeRiskTransmission["requiredEvidence"];
  status:"RESEARCH_CANDIDATE";decision:"WAIT";expectedReturn:null;probability:null;authorizesTrade:false;
};
export type EyeOpportunityRadar={asOf:number;symbol:string;state:"NO_CURRENT_SOURCES"|"NO_ELIGIBLE_CANDIDATE"|"RESEARCH_CANDIDATES";
  eligibleCount:number;candidates:EyeOpportunityCandidate[];predictiveEvidence:false};
/** Only existing evidence graph paths. An interesting research question is
 * not an anomaly, edge, expected return, or opportunity to execute. */
export function buildEyeOpportunityRadar(graph:EyeImpactGraph,now:number,limit=5):EyeOpportunityRadar|null{
  if(!Number.isSafeInteger(now)||now<=0||!Number.isSafeInteger(limit)||limit<1||limit>10||graph.paths.length>10)return null;
  const report:EyeOpportunityRadar={asOf:now,symbol:graph.selectedSymbol,state:"NO_CURRENT_SOURCES",eligibleCount:0,candidates:[],predictiveEvidence:false};
  if(graph.state!=="SOURCE_BACKED"||graph.newsAsOf===null||!Number.isSafeInteger(graph.newsAsOf)||graph.newsAsOf<=0||graph.newsAsOf>now||now-graph.newsAsOf>=15*60000)return report;
  report.state="NO_ELIGIBLE_CANDIDATE";
  const duplicates=new Set<string>(),seen=new Set<string>();
  for(const p of graph.paths){if(seen.has(p.eventNodeId))duplicates.add(p.eventNodeId);seen.add(p.eventNodeId);}
  for(const p of graph.paths){
    if(duplicates.has(p.eventNodeId)||p.sourceAt>now)continue;
    const risk=buildEyeRiskTransmission(graph,p,now);
    if(!risk||risk.state!=="RESEARCH_REQUIRED")continue;
    const node=graph.nodes.find(n=>n.id===p.eventNodeId);
    if(!node?.sourceUrl||node.ingestedAt===undefined||!Number.isSafeInteger(node.ingestedAt)||node.ingestedAt<p.sourceAt||node.ingestedAt>graph.newsAsOf||!node.sourceAdapterId)continue;
    const mentions=graph.edges.filter(e=>e.from===p.eventNodeId&&e.to===p.selectedAssetId&&e.kind==="LITERAL_SOURCE_MENTION");
    const direct=mentions.length===1&&mentions[0]!.status==="SOURCE_TEXT"&&mentions[0]!.evidenceId===p.eventId&&mentions[0]!.sourceUrl===node.sourceUrl&&p.explicitSelectedMention;
    const measured=risk.observedReturns.length>0;
    if(!direct&&!measured)continue;
    report.candidates.push({publicationId:p.eventNodeId,eventId:p.eventId,symbol:graph.selectedSymbol,sourceUrl:node.sourceUrl,sourceAt:p.sourceAt,reviewUntil:risk.reviewUntil,
      channel:risk.channel,reason:direct&&measured?"SOURCE_MENTION_AND_OBSERVED_RETURN":direct?"SOURCE_MENTION":"OBSERVED_RETURN",
      observedReturns:risk.observedReturns,requiredEvidence:risk.requiredEvidence,status:"RESEARCH_CANDIDATE",decision:"WAIT",expectedReturn:null,probability:null,authorizesTrade:false});
  }
  // Recency only; no ranking by profitability, risk, or size of past returns.
  report.candidates.sort((a,b)=>b.sourceAt-a.sourceAt||a.publicationId.localeCompare(b.publicationId));
  report.eligibleCount=report.candidates.length;
  report.candidates=report.candidates.slice(0,limit);
  if(report.eligibleCount)report.state="RESEARCH_CANDIDATES";
  return report;
}
