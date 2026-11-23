import type {EyeTopic,EyeHeadlineTimeBasis} from "./eye-lite-context.ts";
import type {EyePulse,EyePulseEvidence} from "./eye-market-pulse.ts";
import {eyeHeadlineMentionsAsset} from "./eye-market-pulse.ts";
import type {EyeEventStudy} from "./eye-event-reaction.ts";
import type {EyeCrossMarketRelationship} from "./eye-cross-market-relationship.ts";

/**
 * An inspectable evidence graph, NOT a causal identification model.
 * Only literal headline mentions, algorithmic topic classifications and
 * measured closed-candle associations are observed; transmission channels are
 * deliberately labelled hypothetical and never presented as proven impact.
 */
export type EyeImpactNodeKind="EVENT"|"TOPIC"|"CHANNEL"|"ASSET";
export type EyeImpactEdgeKind=
  "HEURISTIC_CLASSIFICATION"|"LITERAL_SOURCE_MENTION"|
  "POTENTIAL_TRANSMISSION"|"HYPOTHETICAL_EXPOSURE"|
  "EVENT_WINDOW_OBSERVATION"|"MEASURED_RETURN_CORRELATION";
export type EyeImpactNode={
  id:string;kind:EyeImpactNodeKind;label:string;
  sourceId?:string;sourceUrl?:string;sourceAt?:number;
  sourceTimeBasis?:EyeHeadlineTimeBasis;
};
export type EyeImpactEdge={
  id:string;from:string;to:string;kind:EyeImpactEdgeKind;
  status:"SOURCE_TEXT"|"CLASSIFICATION"|"HYPOTHESIS"|"MEASUREMENT";
  evidenceId?:string;sourceUrl?:string;observedAt?:number;
  measure?:number;
  noteEn:string;noteRu:string;
};
export type EyeImpactPath={
  eventId:string;eventNodeId:string;topicId:string|null;channelId:string|null;
  selectedAssetId:string;
  topic:EyeTopic;sourceAt:number;sourceTimeBasis:EyeHeadlineTimeBasis;
  explicitSelectedMention:boolean;mentionedAssets:string[];
  window15mPct:number|null;window60mPct:number|null;
};
export type EyeImpactGraph={
  selectedSymbol:string;newsAsOf:number|null;marketAsOf:number|null;
  state:"NO_SOURCES"|"SOURCE_BACKED";
  nodes:EyeImpactNode[];edges:EyeImpactEdge[];paths:EyeImpactPath[];
  directMentions:number;hypotheticalPaths:number;measuredEventWindows:number;
  measuredPeerLinks:number;
};
const CH:Partial<Record<EyeTopic,{key:string;en:string;ru:string}>>={
  MACRO:{key:"MONETARY_CONDITIONS",en:"Rate / currency expectations?",ru:"Ожидания ставок / валют?"},
  ENERGY:{key:"ENERGY_COSTS",en:"Energy costs / inflation?",ru:"Энергозатраты / инфляция?"},
  GEOPOLITICS:{key:"SUPPLY_TRADE",en:"Trade and supply disruption?",ru:"Торговля и поставки?"},
  CRYPTO:{key:"CRYPTO_LIQUIDITY",en:"Crypto positioning / liquidity?",ru:"Позиции / ликвидность крипторынка?"},
  EQUITIES:{key:"RISK_APPETITE",en:"Equity risk appetite?",ru:"Спрос на риск на фондовом рынке?"}
};
const uniqueSorted=(items:string[])=>[...new Set(items)].sort();
function stableEventId(event:EyePulseEvidence,index:number):string{
  // Local graph IDs never claim to be globally unique event identities.
  return "event:"+index+":"+event.topic;
}
export function buildEyeImpactGraph(
  pulse:EyePulse,
  marketSymbols:readonly string[],
  studies:readonly EyeEventStudy[]=[],
  relationships:readonly EyeCrossMarketRelationship[]=[],
  now:number=Date.now()
):EyeImpactGraph {
  const allNodes=new Map<string,EyeImpactNode>();
  const edges:EyeImpactEdge[]=[];
  const paths:EyeImpactPath[]=[];
  const selectedId="asset:"+pulse.symbol;
  const addNode=(node:EyeImpactNode)=>{if(!allNodes.has(node.id))allNodes.set(node.id,node);};
  const addEdge=(edge:EyeImpactEdge)=>{if(!edges.some(item=>item.id===edge.id))edges.push(edge);};
  addNode({id:selectedId,kind:"ASSET",label:pulse.symbol});
  const instruments=uniqueSorted(marketSymbols.filter(symbol=>
    /^[A-Z0-9_-]{2,22}$/.test(symbol)));
  let observedEvents=0;
  for(const [index,event] of pulse.evidence.slice(0,8).entries()){
    if(!Number.isSafeInteger(event.publishedAt)||event.publishedAt<=0||
      !/^https:\/\/[^\s/@]+/i.test(event.url))continue;
    const nodeId=stableEventId(event,index);
    addNode({id:nodeId,kind:"EVENT",label:event.title.slice(0,190),
      sourceId:event.id,sourceUrl:event.url,sourceAt:event.publishedAt,
      sourceTimeBasis:event.timestampBasis});
    const topicId=event.topic==="GENERAL"?null:"topic:"+event.topic;
    const channel=CH[event.topic];
    const channelId=channel?"channel:"+channel.key:null;
    if(topicId){
      addNode({id:topicId,kind:"TOPIC",label:event.topic});
      addEdge({id:nodeId+"::topic",from:nodeId,to:topicId,
        kind:"HEURISTIC_CLASSIFICATION",status:"CLASSIFICATION",
        evidenceId:event.id,sourceUrl:event.url,
        noteEn:"Keyword-based event category; classification can be wrong.",
        noteRu:"Категория по ключевым словам; возможна ошибка классификации."});
    }
    if(topicId&&channelId&&channel){
      addNode({id:channelId,kind:"CHANNEL",label:channel.en});
      addEdge({id:topicId+"::"+channelId,from:topicId,to:channelId,
        kind:"POTENTIAL_TRANSMISSION",status:"HYPOTHESIS",
        noteEn:"Possible economic mechanism; not established by the headline.",
        noteRu:"Возможный экономический механизм; заголовок его не доказывает."});
      addEdge({id:channelId+"::"+selectedId,from:channelId,to:selectedId,
        kind:"HYPOTHETICAL_EXPOSURE",status:"HYPOTHESIS",
        noteEn:"Research question: does this mechanism influence the selected asset?",
        noteRu:"Вопрос для исследования: влияет ли этот механизм на выбранный актив?"});
    }
    // Never re-purpose article.assets: that field may contain broad, inferred
    // macro context labels, not literally mentioned tradeable instruments.
    const mentioned=instruments.filter(symbol=>eyeHeadlineMentionsAsset(event.title,symbol)).slice(0,6);
    for(const symbol of mentioned){
      const assetId="asset:"+symbol;
      addNode({id:assetId,kind:"ASSET",label:symbol});
      addEdge({id:nodeId+"::mention::"+symbol,from:nodeId,to:assetId,
        kind:"LITERAL_SOURCE_MENTION",status:"SOURCE_TEXT",
        evidenceId:event.id,sourceUrl:event.url,
        noteEn:"The instrument is named in the source headline, not proven to be affected.",
        noteRu:"Актив прямо назван в заголовке; влияние на цену не доказано."});
    }
    const matchedStudy=studies.find(study=>
      study.eventId===event.id&&study.eventAt===event.publishedAt&&
      study.timestampBasis===event.timestampBasis&&
      study.symbol===pulse.symbol&&study.status!=="NOT_MEASURED"&&
      Number.isSafeInteger(study.observedAt)&&now-study.observedAt>=-60000&&
      now-study.observedAt<=180000);
    const measured=matchedStudy?.windows.find(w=>w.minutes===15);
    const oneHour=matchedStudy?.windows.find(w=>w.minutes===60);
    const return15=measured?.afterPct!=null&&Number.isFinite(measured.afterPct)
      ?measured.afterPct:null;
    const return60=oneHour?.afterPct!=null&&Number.isFinite(oneHour.afterPct)
      ?oneHour.afterPct:null;
    if(matchedStudy&&(return15!==null||return60!==null)){
      observedEvents++;
      addEdge({id:nodeId+"::observed-window::"+pulse.symbol,
        from:nodeId,to:selectedId,kind:"EVENT_WINDOW_OBSERVATION",
        status:"MEASUREMENT",evidenceId:event.id,sourceUrl:event.url,
        observedAt:matchedStudy.observedAt,
        measure:return15??return60??undefined,
        noteEn:"Closed-candle return around source timestamp; NOT causal impact.",
        noteRu:"Доходность закрытых свечей вокруг времени источника; НЕ причинное влияние."});
    }
    paths.push({eventId:event.id,eventNodeId:nodeId,topicId,channelId,
      selectedAssetId:selectedId,topic:event.topic,sourceAt:event.publishedAt,
      sourceTimeBasis:event.timestampBasis,
      explicitSelectedMention:mentioned.includes(pulse.symbol),
      mentionedAssets:mentioned,window15mPct:return15,window60mPct:return60});
  }
  let measuredPeers=0;
  for(const relation of relationships.slice(0,8)){
    if(relation.base!==pulse.symbol||relation.status==="UNAVAILABLE"||
      relation.peer===pulse.symbol||!instruments.includes(relation.peer)||
      !Number.isSafeInteger(relation.observedAt)||
      now-relation.observedAt>180000||now-relation.observedAt< -60000)continue;
    const window=relation.windows.recent24h;
    if(window.status!=="MEASURED"||window.correlation===null||
      !Number.isFinite(window.correlation)||Math.abs(window.correlation)>1)continue;
    const otherId="asset:"+relation.peer;
    addNode({id:otherId,kind:"ASSET",label:relation.peer});
    addEdge({id:selectedId+"::corr::"+otherId,from:selectedId,to:otherId,
      kind:"MEASURED_RETURN_CORRELATION",status:"MEASUREMENT",
      observedAt:relation.observedAt,measure:window.correlation,
      noteEn:"Aligned hourly-return Pearson r, not causal or predictive.",
      noteRu:"Pearson r совпадающих часовых доходностей; не причинность и не прогноз."});
    measuredPeers++;
  }
  return {selectedSymbol:pulse.symbol,newsAsOf:pulse.newsAsOf,
    marketAsOf:pulse.asOf,state:paths.length>0?"SOURCE_BACKED":"NO_SOURCES",
    nodes:[...allNodes.values()],edges,paths,
    directMentions:paths.filter(path=>path.explicitSelectedMention).length,
    hypotheticalPaths:paths.filter(path=>path.channelId!==null).length,
    measuredEventWindows:observedEvents,measuredPeerLinks:measuredPeers};
}
