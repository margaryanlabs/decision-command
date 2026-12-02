import type {EyeImpactGraph,EyeImpactPath,EyeImpactEdge} from "./eye-impact-graph.ts";
import {buildEyeScenarioResearch} from "./eye-scenario-intelligence.ts";

const MINUTE=60000;
const requirements={
  "channel:MONETARY_CONDITIONS":{topic:"MACRO",en:"Primary policy release, pre-release expectations, synchronized rate and FX observations",ru:"Первичный релиз, ожидания до релиза, синхронные наблюдения ставок и валют"},
  "channel:ENERGY_COSTS":{topic:"ENERGY",en:"Physical supply evidence, energy benchmark prices, asset cost exposure",ru:"Данные физических поставок, цены энергетических бенчмарков, экспозиция актива к затратам"},
  "channel:SUPPLY_TRADE":{topic:"GEOPOLITICS",en:"Verified policy or disruption record, trade and supply-chain exposure, unaffected comparison",ru:"Подтверждённый документ или сбой, торговая и логистическая экспозиция, контрольное сравнение"},
  "channel:CRYPTO_LIQUIDITY":{topic:"CRYPTO",en:"Venue-specific liquidity, funding, positioning and timestamp-aligned market data",ru:"Ликвидность конкретной площадки, фандинг, позиции и синхронизированные рыночные данные"},
  "channel:RISK_APPETITE":{topic:"EQUITIES",en:"Equity benchmarks, matched return series, factor exposure and common-driver controls",ru:"Фондовые бенчмарки, сопоставимые доходности, факторная экспозиция и контроль общих факторов"}
} as const;
type Channel=keyof typeof requirements;
export type EyeRiskTransmission={publicationId:string;symbol:string;channel:Channel;reviewUntil:number;
  state:"RESEARCH_REQUIRED"|"EXPIRED";requiredEvidence:{en:string;ru:string};
  observedReturns:{minutes:15|60;returnPct:number;observedAt:number}[];
  transmissionVerified:false;countryExposureVerified:false;sectorExposureVerified:false;decision:"WAIT";authorizesTrade:false};
function only(edges:readonly EyeImpactEdge[],from:string,to:string,kind:EyeImpactEdge["kind"]):EyeImpactEdge|null{
  const rows=edges.filter(e=>e.from===from&&e.to===to&&e.kind===kind);
  return rows.length===1?rows[0]!:null;
}
/** Research projection of the existing graph/scenario. No second impact
 * engine, no risk score, contagion estimate, or causal direction. */
export function buildEyeRiskTransmission(graph:EyeImpactGraph,path:EyeImpactPath,now:number):EyeRiskTransmission|null{
  const scenario=buildEyeScenarioResearch(graph,path,now);
  if(!scenario||!path.channelId||!Object.hasOwn(requirements,path.channelId)||!path.topicId)return null;
  const channel=path.channelId as Channel,required=requirements[channel];
  if(required.topic!==path.topic||path.topicId!=="topic:"+path.topic)return null;
  for(const [id,kind] of [[path.eventNodeId,"EVENT"],[path.topicId,"TOPIC"],[channel,"CHANNEL"],[path.selectedAssetId,"ASSET"]] as const){
    const matches=graph.nodes.filter(n=>n.id===id);
    if(matches.length!==1||matches[0]!.kind!==kind)return null;
  }
  const classification=only(graph.edges,path.eventNodeId,path.topicId,"HEURISTIC_CLASSIFICATION");
  const mechanism=only(graph.edges,path.topicId,channel,"POTENTIAL_TRANSMISSION");
  const exposure=only(graph.edges,channel,path.selectedAssetId,"HYPOTHETICAL_EXPOSURE");
  if(classification?.status!=="CLASSIFICATION"||classification.evidenceId!==path.eventId||classification.sourceUrl!==scenario.sourceUrl||
     mechanism?.status!=="HYPOTHESIS"||exposure?.status!=="HYPOTHESIS")return null;
  const observedReturns:EyeRiskTransmission["observedReturns"]=[];
  // Existing study anchors are the last fully closed minute before source time.
  const anchor=Math.floor(path.sourceAt/MINUTE)*MINUTE-1;
  for(const minutes of [15,60] as const){
    const value=minutes===15?scenario.observations.window15mPct:scenario.observations.window60mPct;
    if(value===null)continue;
    const edge=graph.edges.find(e=>e.from===path.eventNodeId&&e.to===path.selectedAssetId&&e.kind==="EVENT_WINDOW_OBSERVATION"&&e.windowMinutes===minutes);
    if(!edge||typeof edge.observedAt!=="number"||edge.observedAt<anchor+minutes*MINUTE||edge.observedAt>now)return null;
    observedReturns.push({minutes,returnPct:value,observedAt:edge.observedAt});
  }
  return {publicationId:scenario.publicationId,symbol:scenario.symbol,channel,reviewUntil:scenario.reviewUntil,
    state:scenario.state==="EXPIRED"?"EXPIRED":"RESEARCH_REQUIRED",requiredEvidence:{en:required.en,ru:required.ru},observedReturns,
    transmissionVerified:false,countryExposureVerified:false,sectorExposureVerified:false,decision:"WAIT",authorizesTrade:false};
}
