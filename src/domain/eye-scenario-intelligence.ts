import type {EyeImpactGraph,EyeImpactPath} from "./eye-impact-graph.ts";
import {reviewEyeCausalIdentification} from "./eye-causal-evidence-gate.ts";

export type EyeScenarioCheck={id:string;en:string;ru:string};
export type EyeScenarioResearch={
  schema:"veto-eye/scenario-research/v1";publicationId:string;symbol:string;
  sourceUrl:string;sourceAt:number;sourceTimeBasis:"PUBLISHER_PUBLISHED"|"INDEX_FIRST_SEEN";
  snapshotAt:number;reviewUntil:number;state:"OPEN_RESEARCH"|"EXPIRED";
  mechanism:string;alternatives:EyeScenarioCheck[];confirmation:EyeScenarioCheck[];
  invalidation:EyeScenarioCheck[];missingEvidence:string[];
  observations:{window15mPct:number|null;window60mPct:number|null};
  probability:null;decision:"WAIT";authorizesTrade:false;
};
const MINUTE=60000,HOUR=60*MINUTE;
const alternatives:EyeScenarioCheck[]=[
  {id:"SHARED_DRIVER",en:"A common external driver may explain the observed movement.",ru:"Движение может объясняться общим внешним фактором."},
  {id:"ALREADY_PRICED",en:"The information may have been anticipated before the source timestamp.",ru:"Информация могла быть учтена рынком до отметки источника."},
  {id:"NO_IDENTIFIED_EFFECT",en:"The publication may have no identifiable incremental price effect.",ru:"Публикация может не иметь выявляемого дополнительного влияния на цену."}
];
const confirmation:EyeScenarioCheck[]=[
  {id:"PRIMARY_RELEASE",en:"Verify the primary record, occurrence time and prior expectations.",ru:"Проверить первичный документ, время события и предшествующие ожидания."},
  {id:"BASELINE",en:"Compare closed returns with a defensible baseline and placebo windows.",ru:"Сопоставить закрытые доходности с обоснованной контрольной выборкой и плацебо-окнами."},
  {id:"MECHANISM",en:"Seek independent evidence for the proposed economic channel.",ru:"Найти независимые доказательства предложенного экономического механизма."}
];
const invalidation:EyeScenarioCheck[]=[
  {id:"SOURCE_CORRECTION",en:"Withdraw this hypothesis if its source claim is corrected or disproved.",ru:"Отозвать гипотезу, если сообщение источника исправлено или опровергнуто."},
  {id:"TIMING_CONFLICT",en:"Reject the proposed timing if the relevant price movement predates the verified information release.",ru:"Отклонить предполагаемую последовательность, если движение предшествовало подтверждённому выходу информации."},
  {id:"FAILED_BASELINE",en:"Do not retain an impact claim if a valid comparison fails to identify an incremental effect.",ru:"Не сохранять утверждение о влиянии, если корректное сравнение не выявляет дополнительного эффекта."}
];

/** Deterministic research projection of an admitted graph path. No forecasts. */
export function buildEyeScenarioResearch(graph:EyeImpactGraph,path:EyeImpactPath,now:number):EyeScenarioResearch|null{
  const snapshot=graph.newsAsOf;
  if(!Number.isSafeInteger(now)||now<=0||graph.state!=="SOURCE_BACKED"||typeof snapshot!=="number"||!Number.isSafeInteger(snapshot)||snapshot<=0||snapshot>now+MINUTE||
     !graph.paths.includes(path)||!path.channelId||!path.topicId||path.selectedAssetId!=="asset:"+graph.selectedSymbol||
     !Number.isSafeInteger(path.sourceAt)||path.sourceAt<=0||path.sourceAt>Math.min(snapshot,now)+MINUTE||
     (path.sourceTimeBasis!=="PUBLISHER_PUBLISHED"&&path.sourceTimeBasis!=="INDEX_FIRST_SEEN"))return null;
  const node=graph.nodes.find(n=>n.id===path.eventNodeId&&n.kind==="EVENT"&&n.sourceId===path.eventId);
  const channel=graph.nodes.find(n=>n.id===path.channelId&&n.kind==="CHANNEL");
  if(!node?.sourceUrl||!channel||node.sourceAt!==path.sourceAt||node.sourceTimeBasis!==path.sourceTimeBasis)return null;
  try{const url=new URL(node.sourceUrl);if(url.protocol!=="https:"||url.username||url.password)return null;}catch{return null;}
  if(!graph.edges.some(e=>e.from===path.topicId&&e.to===path.channelId&&e.kind==="POTENTIAL_TRANSMISSION"&&e.status==="HYPOTHESIS")||
     !graph.edges.some(e=>e.from===path.channelId&&e.to===path.selectedAssetId&&e.kind==="HYPOTHETICAL_EXPOSURE"&&e.status==="HYPOTHESIS"))return null;
  if([path.window15mPct,path.window60mPct].some(v=>v!==null&&!Number.isFinite(v)))return null;
  // Each horizon needs its own unambiguous, source-bound measurement.
  const windows:ReadonlyArray<readonly [15|60,number|null]>=[[15,path.window15mPct],[60,path.window60mPct]];
  const measuredEdges=graph.edges.filter(e=>e.from===path.eventNodeId&&e.to===path.selectedAssetId&&e.kind==="EVENT_WINDOW_OBSERVATION");
  if(measuredEdges.some(e=>e.windowMinutes!==15&&e.windowMinutes!==60))return null;
  for(const [minutes,value] of windows){
    const matches=measuredEdges.filter(e=>e.windowMinutes===minutes);
    if(value===null){if(matches.length!==0)return null;continue;}
    if(matches.length!==1)return null;
    const edge=matches[0];
    if(!edge||edge.status!=="MEASUREMENT"||edge.evidenceId!==path.eventId||edge.sourceUrl!==node.sourceUrl||
       edge.measure!==value||typeof edge.observedAt!=="number"||!Number.isSafeInteger(edge.observedAt)||
       edge.observedAt<Math.floor(path.sourceAt/MINUTE)*MINUTE-1+minutes*MINUTE||edge.observedAt>now)return null;
  }
  const review=reviewEyeCausalIdentification(graph,path);
  const reviewUntil=Math.min(snapshot+15*MINUTE,path.sourceAt+48*HOUR);
  return {schema:"veto-eye/scenario-research/v1",publicationId:path.eventNodeId,symbol:graph.selectedSymbol,
    sourceUrl:node.sourceUrl,sourceAt:path.sourceAt,sourceTimeBasis:path.sourceTimeBasis,snapshotAt:snapshot,reviewUntil,
    state:now>=reviewUntil?"EXPIRED":"OPEN_RESEARCH",mechanism:channel.label,
    alternatives:alternatives.map(x=>({...x})),confirmation:confirmation.map(x=>({...x})),invalidation:invalidation.map(x=>({...x})),
    missingEvidence:review.criteria.filter(x=>x.state!=="RECORDED").map(x=>x.id),
    observations:{window15mPct:path.window15mPct,window60mPct:path.window60mPct},
    probability:null,decision:"WAIT",authorizesTrade:false};
}
