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
type ResearchTarget={id:string;en:string;ru:string};
const countries:readonly (ResearchTarget & {pattern:RegExp})[]=[
 {id:"US",en:"United States",ru:"США",pattern:/\bUnited States\b|(?<![\p{L}\p{N}])США(?![\p{L}\p{N}])/iu},
 {id:"CN",en:"China",ru:"Китай",pattern:/\bChina\b|(?<![\p{L}])Кита(?:й|я|ю|ем|е)(?![\p{L}])/iu},
 {id:"JP",en:"Japan",ru:"Япония",pattern:/\bJapan\b|(?<![\p{L}])Япони(?:я|и|ю|ей)(?![\p{L}])/iu},
 {id:"GB",en:"United Kingdom",ru:"Великобритания",pattern:/\bUnited Kingdom\b|(?<![\p{L}])Великобритани(?:я|и|ю|ей)(?![\p{L}])/iu},
 {id:"DE",en:"Germany",ru:"Германия",pattern:/\bGermany\b|(?<![\p{L}])Германи(?:я|и|ю|ей)(?![\p{L}])/iu},
 {id:"FR",en:"France",ru:"Франция",pattern:/\bFrance\b|(?<![\p{L}])Франци(?:я|и|ю|ей)(?![\p{L}])/iu},
 {id:"IN",en:"India",ru:"Индия",pattern:/\bIndia\b|(?<![\p{L}])Инди(?:я|и|ю|ей)(?![\p{L}])/iu},
 {id:"RU",en:"Russia",ru:"Россия",pattern:/\bRussia\b|(?<![\p{L}])Росси(?:я|и|ю|ей)(?![\p{L}])/iu}
];
const researchTargets:Record<Channel,readonly ResearchTarget[]>={
 "channel:MONETARY_CONDITIONS":[{id:"RATES",en:"Policy rates and sovereign yields",ru:"Ключевые ставки и доходности гособлигаций"},{id:"FX",en:"Currency benchmarks",ru:"Валютные бенчмарки"},{id:"BANKS",en:"Banking sector rate exposure",ru:"Процентная экспозиция банков"}],
 "channel:ENERGY_COSTS":[{id:"COMMODITIES",en:"Oil and gas benchmarks",ru:"Нефть и газ"},{id:"TRANSPORT",en:"Transport fuel costs",ru:"Топливные затраты транспорта"},{id:"INFLATION",en:"Energy price pass-through",ru:"Передача цен на энергию в инфляцию"}],
 "channel:SUPPLY_TRADE":[{id:"TRADE",en:"Bilateral trade and supply chains",ru:"Двусторонняя торговля и цепочки поставок"},{id:"COMMODITIES",en:"Commodity supply benchmarks",ru:"Сырьевые поставки и бенчмарки"},{id:"FX",en:"Currency benchmarks",ru:"Валютные бенчмарки"}],
 "channel:CRYPTO_LIQUIDITY":[{id:"SPOT",en:"Spot liquidity",ru:"Спотовая ликвидность"},{id:"DERIVATIVES",en:"Funding and open interest",ru:"Фандинг и открытый интерес"},{id:"VENUE",en:"Venue-specific depth",ru:"Глубина рынка конкретной площадки"}],
 "channel:RISK_APPETITE":[{id:"EQUITIES",en:"Broad equity benchmarks",ru:"Широкие фондовые индексы"},{id:"SECTORS",en:"Sector-relative returns",ru:"Относительные доходности секторов"},{id:"FACTORS",en:"Common risk factors",ru:"Общие факторы риска"}]
};
export type EyeRiskTransmission={publicationId:string;symbol:string;channel:Channel;reviewUntil:number;
  state:"RESEARCH_REQUIRED"|"EXPIRED";requiredEvidence:{en:string;ru:string};
  observedReturns:{minutes:15|60;returnPct:number;observedAt:number}[];
  countryMentions:ResearchTarget[];
  researchTargets:ResearchTarget[];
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
  const label=graph.nodes.find(n=>n.id===path.eventNodeId)?.label;
  // Graph labels are bounded headline excerpts, not geolocation or exposure.
  // Suppress results on expired snapshots and never infer country from publisher.
  const countryMentions=scenario.state==="EXPIRED"||typeof label!=="string"?[]:
    countries.filter(c=>c.pattern.test(label)).map(({id,en,ru})=>({id,en,ru}));
  return {publicationId:scenario.publicationId,symbol:scenario.symbol,channel,reviewUntil:scenario.reviewUntil,
    state:scenario.state==="EXPIRED"?"EXPIRED":"RESEARCH_REQUIRED",requiredEvidence:{en:required.en,ru:required.ru},observedReturns,
    countryMentions,researchTargets:scenario.state==="EXPIRED"?[]:researchTargets[channel].map(x=>({...x})),
    transmissionVerified:false,countryExposureVerified:false,sectorExposureVerified:false,decision:"WAIT",authorizesTrade:false};
}
