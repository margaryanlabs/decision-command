import {matchesAtlasConnection,type AtlasConnectionFocus} from "./veto-atlas-connection-focus.ts";
import {readEyeSourceReceipts,EYE_SOURCE_REGISTRY,type EyeTopic,type EyeHeadlineTimeBasis,type EyeHeadline,type EyeSourceId} from "./eye-lite-context.ts";
import type {EyePulse,EyePulseEvidence} from "./eye-market-pulse.ts";
import {eyeHeadlineMentionsAsset} from "./eye-market-pulse.ts";
import {verifyEyeEventStudy,type EyeEventStudy} from "./eye-event-reaction.ts";
import {verifyEyeCrossMarketRelationship,type EyeCrossMarketRelationship} from "./eye-cross-market-relationship.ts";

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
  sourceAdapterId?:EyeSourceId;ingestedAt?:number;
};
export type EyeImpactEdge={
  id:string;from:string;to:string;kind:EyeImpactEdgeKind;
  status:"SOURCE_TEXT"|"CLASSIFICATION"|"HYPOTHESIS"|"MEASUREMENT";
  evidenceId?:string;sourceUrl?:string;observedAt?:number;
  measure?:number;
  windowMinutes?:15|60;
  noteEn:string;noteRu:string;
};
export type EyeImpactPath={
  eventId:string;eventNodeId:string;topicId:string|null;channelId:string|null;
  selectedAssetId:string;
  topic:EyeTopic;sourceAt:number;sourceTimeBasis:EyeHeadlineTimeBasis;
  explicitSelectedMention:boolean;mentionedAssets:string[];
  window15mPct:number|null;window60mPct:number|null;
};
export type EyeCoverageCandidate={
  id:string;title:string;topic:EyeTopic;
  firstPublishedAt:number;lastPublishedAt:number;
  publications:{id:string;url:string;source:string;publishedAt:number;adapterId:EyeSourceId}[];
  status:"HEADLINE_MATCH_ONLY";
};
export type EyeImpactGraph={
  selectedSymbol:string;newsAsOf:number|null;marketAsOf:number|null;
  state:"NO_SOURCES"|"SOURCE_BACKED";
  nodes:EyeImpactNode[];edges:EyeImpactEdge[];paths:EyeImpactPath[];
  directMentions:number;hypotheticalPaths:number;measuredEventWindows:number;
  measuredPeerLinks:number;
  coverageCandidates?:EyeCoverageCandidate[];
};
const CH:Partial<Record<EyeTopic,{key:string;en:string;ru:string}>>={
  MACRO:{key:"MONETARY_CONDITIONS",en:"Rate / currency expectations?",ru:"Ожидания ставок / валют?"},
  ENERGY:{key:"ENERGY_COSTS",en:"Energy costs / inflation?",ru:"Энергозатраты / инфляция?"},
  GEOPOLITICS:{key:"SUPPLY_TRADE",en:"Trade and supply disruption?",ru:"Торговля и поставки?"},
  CRYPTO:{key:"CRYPTO_LIQUIDITY",en:"Crypto positioning / liquidity?",ru:"Позиции / ликвидность крипторынка?"},
  EQUITIES:{key:"RISK_APPETITE",en:"Equity risk appetite?",ru:"Спрос на риск на фондовом рынке?"}
};
const uniqueSorted=(items:string[])=>[...new Set(items)].sort();
function sourceUrlIsSafe(raw:string):boolean{
  try{
    const url=new URL(raw);
    return url.protocol==="https:"&&!url.username&&!url.password;
  }catch{return false;}
}
function canonicalSourceUrl(raw:string):string{
  const url=new URL(raw);url.hash="";return url.href;
}
function stableEventId(event:EyePulseEvidence):string{
  // Stable identity of a source publication, not an identity of the world event.
  return "event:"+canonicalSourceUrl(event.url);
}
/**
 * Conservative discovery of similar coverage, not a world-event identity model.
 * Only receipt-admitted publisher clocks; exact full normalized titles preserve
 * numbers and qualifiers. Separate URLs, adapter IDs and hostnames are required.
 * Different hosts may syndicate the same report: independence is NOT inferred.
 */
function coverageCandidates(pool:readonly EyePulseEvidence[]):EyeCoverageCandidate[]{
  const groups=new Map<string,EyePulseEvidence[]>();
  for(const p of pool){
    if(p.timestampBasis!=="PUBLISHER_PUBLISHED"||!p.sourceAdapterId||p.ingestedAt===undefined)continue;
    const kind=EYE_SOURCE_REGISTRY[p.sourceAdapterId]?.kind;
    if(kind!=="PUBLISHER"&&kind!=="OFFICIAL_PUBLICATION")continue;
    const title=p.title.normalize("NFC").trim().replace(/\s+/gu," ").toLowerCase();
    if(title.length<36||title.split(" ").length<6)continue;
    const key=p.topic+"::"+title;
    const list=groups.get(key)??[];list.push(p);groups.set(key,list);
  }
  const out:EyeCoverageCandidate[]=[];
  for(const list of groups.values()){
    const sorted=[...list].sort((a,b)=>a.publishedAt-b.publishedAt||canonicalSourceUrl(a.url).localeCompare(canonicalSourceUrl(b.url)));
    while(sorted.length){
      const first=sorted.shift()!,window=[first];
      while(sorted[0]&&sorted[0].publishedAt-first.publishedAt<=12*3600000)window.push(sorted.shift()!);
      const hosts=new Set<string>(),adapters=new Set<EyeSourceId>();
      const chosen=window.filter(p=>{
        const host=new URL(p.url).hostname.toLowerCase().replace(/^www\./,""),adapter=p.sourceAdapterId!;
        if(hosts.has(host)||adapters.has(adapter))return false;
        hosts.add(host);adapters.add(adapter);return true;
      });
      const earliest=chosen[0],latest=chosen.at(-1);
      if(chosen.length<2||!earliest||!latest)continue;
      out.push({id:"coverage:"+canonicalSourceUrl(earliest.url),title:earliest.title,topic:earliest.topic,
        firstPublishedAt:earliest.publishedAt,lastPublishedAt:latest.publishedAt,
        publications:chosen.map(p=>({id:p.id,url:p.url,source:p.source,publishedAt:p.publishedAt,adapterId:p.sourceAdapterId!})),
        status:"HEADLINE_MATCH_ONLY"});
    }
  }
  return out.sort((a,b)=>b.lastPublishedAt-a.lastPublishedAt||a.id.localeCompare(b.id)).slice(0,10);
}
export function buildEyeImpactGraph(
  pulse:EyePulse,
  marketSymbols:readonly string[],
  studies:readonly EyeEventStudy[]=[],
  relationships:readonly EyeCrossMarketRelationship[]=[],
  now:number=Date.now(),
  globalHeadlines:readonly EyeHeadline[]=[],
  focus:AtlasConnectionFocus|null=null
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
  // Unlike a selected-asset brief, the world graph can include other assets
  // and market categories. Only fresh source records from the already verified
  // context feed are admitted, and every link keeps its original provenance.
  const sourcePool=new Map<string,EyePulseEvidence>();
  const records:EyePulseEvidence[]=[];
  const snapshot=pulse.newsAsOf;
  const receipts=readEyeSourceReceipts(pulse.sourceReceipts,snapshot??0);
  const eligible=(event:EyePulseEvidence):boolean=>{
    if(!event||typeof event.id!=="string"||!event.id||typeof event.title!=="string"||!event.title.trim()||
      typeof event.source!=="string"||!event.source.trim()||typeof event.url!=="string"||!sourceUrlIsSafe(event.url)||
      !Number.isSafeInteger(event.publishedAt)||event.publishedAt<=0||
      event.publishedAt>Math.min(now,snapshot??0)+60000||now-event.publishedAt>48*3600000||
      (event.timestampBasis!=="PUBLISHER_PUBLISHED"&&event.timestampBasis!=="INDEX_FIRST_SEEN"))return false;
    // New context snapshots must carry a matching, successful collection receipt.
    // Legacy fixtures/clients without a ledger retain only source-time evidence.
    if(pulse.sourceReceipts!==undefined){
      const receipt=receipts.find(x=>x.id===event.sourceAdapterId&&x.status==="READY"&&x.checkedAt===event.ingestedAt);
      if(!receipt||EYE_SOURCE_REGISTRY[receipt.id].kind==="SOCIAL"||EYE_SOURCE_REGISTRY[receipt.id].kind==="CRYPTO_INDEX"||
        typeof event.ingestedAt!=="number"||event.publishedAt>event.ingestedAt+60000)return false;
    }
    return true;
  };
  if(snapshot!==null&&Number.isSafeInteger(snapshot)&&snapshot>0&&now-snapshot>=-60000&&now-snapshot<=15*60000){
    records.push(...pulse.evidence.filter(eligible));
    for(const news of globalHeadlines){
      if(!news||typeof news.title!=="string")continue;
      const event:EyePulseEvidence={...news,timestampBasis:news.timestampBasis??"UNSPECIFIED",
        relation:eyeHeadlineMentionsAsset(news.title,pulse.symbol)?"EXPLICIT_ASSET_MENTION":"BROAD_MARKET_CONTEXT"};
      if(eligible(event))records.push(event);
    }
  }
  const urlsById=new Map<string,Set<string>>();
  for(const event of records){
    const urls=urlsById.get(event.id)??new Set<string>();
    urls.add(canonicalSourceUrl(event.url));urlsById.set(event.id,urls);
  }
  for(const event of records){
    if(urlsById.get(event.id)?.size!==1)continue;
    const key=canonicalSourceUrl(event.url),prior=sourcePool.get(key);
    if(!prior||prior.timestampBasis!=="PUBLISHER_PUBLISHED"&&event.timestampBasis==="PUBLISHER_PUBLISHED")sourcePool.set(key,event);
  }
  const pool=[...sourcePool.values()].filter(event=>event.topic!=="GENERAL");
  const byTime=(a:EyePulseEvidence,b:EyePulseEvidence)=>b.publishedAt-a.publishedAt;
  const selectedDirect=pool.filter(event=>eyeHeadlineMentionsAsset(event.title,pulse.symbol))
    .sort(byTime).slice(0,3);
  const used=new Set(selectedDirect.map(event=>event.url));
  const diverse:EyePulseEvidence[]=[];
  const topics:EyeTopic[]=["MACRO","ENERGY","GEOPOLITICS","EQUITIES","CRYPTO"];
  for(const topic of topics){
    const candidate=pool.filter(event=>event.topic===topic&&!used.has(event.url))
      .sort(byTime)[0];
    if(candidate){diverse.push(candidate);used.add(candidate.url);}
  }
  const rest=pool.filter(event=>!used.has(event.url)).sort(byTime);
  // Explicit focus can enter the bounded graph only AFTER the same admission and dedup gates.
  const focused=focus?pool.find(event=>matchesAtlasConnection(focus,{id:event.id,url:event.url,observedAt:event.publishedAt,clock:event.timestampBasis})):undefined;
  const ranked=[...selectedDirect,...diverse,...rest];
  const chosen=(focused?[focused,...ranked.filter(event=>event!==focused)]:ranked).slice(0,10);
  let observedEvents=0;
  for(const event of chosen){
    if(!Number.isSafeInteger(event.publishedAt)||event.publishedAt<=0||
      !sourceUrlIsSafe(event.url))continue;
    const nodeId=stableEventId(event);
    addNode({id:nodeId,kind:"EVENT",label:event.title.slice(0,190),
      sourceId:event.id,sourceUrl:event.url,sourceAt:event.publishedAt,
      sourceTimeBasis:event.timestampBasis,
      ...(pulse.sourceReceipts!==undefined&&event.sourceAdapterId!==undefined?{sourceAdapterId:event.sourceAdapterId}:{}),
      ...(pulse.sourceReceipts!==undefined&&event.ingestedAt!==undefined?{ingestedAt:event.ingestedAt}:{})});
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
    const matchedStudy=studies.map(study=>verifyEyeEventStudy(study,pulse.symbol,event.id,now,event.publishedAt,event.timestampBasis))
      .find(study=>study!==null&&study.status!=="NOT_MEASURED");
    const measured=matchedStudy?.windows.find(w=>w.minutes===15);
    const oneHour=matchedStudy?.windows.find(w=>w.minutes===60);
    const return15=measured?.afterPct!=null&&Number.isFinite(measured.afterPct)
      ?measured.afterPct:null;
    const return60=oneHour?.afterPct!=null&&Number.isFinite(oneHour.afterPct)
      ?oneHour.afterPct:null;
    if(matchedStudy&&(return15!==null||return60!==null)){
      observedEvents++;
      const windows:ReadonlyArray<readonly [15|60,number|null]>=[[15,return15],[60,return60]];
      for(const [minutes,value] of windows){
        if(value===null)continue;
        addEdge({id:nodeId+"::observed-window::"+pulse.symbol+"::"+minutes,
          from:nodeId,to:selectedId,kind:"EVENT_WINDOW_OBSERVATION",
          status:"MEASUREMENT",evidenceId:event.id,sourceUrl:event.url,
          observedAt:matchedStudy.observedAt,
          measure:value,windowMinutes:minutes,
          noteEn:`Closed-candle ${minutes}m return around source timestamp; NOT causal impact.`,
          noteRu:`Доходность закрытых свечей за ${minutes} мин вокруг времени источника; НЕ причинное влияние.`});
      }
    }
    paths.push({eventId:event.id,eventNodeId:nodeId,topicId,channelId,
      selectedAssetId:selectedId,topic:event.topic,sourceAt:event.publishedAt,
      sourceTimeBasis:event.timestampBasis,
      explicitSelectedMention:mentioned.includes(pulse.symbol),
      mentionedAssets:mentioned,window15mPct:return15,window60mPct:return60});
  }
  let measuredPeers=0;
  const seenPeers=new Set<string>();
  for(const candidate of relationships.slice(0,8)){
    const relation=verifyEyeCrossMarketRelationship(candidate,pulse.symbol,candidate.peer,now);
    if(!relation||seenPeers.has(relation.peer)||relation.base!==pulse.symbol||relation.status==="UNAVAILABLE"||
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
    seenPeers.add(relation.peer);measuredPeers++;
  }
  return {selectedSymbol:pulse.symbol,newsAsOf:pulse.newsAsOf,
    marketAsOf:pulse.asOf,state:paths.length>0?"SOURCE_BACKED":"NO_SOURCES",
    nodes:[...allNodes.values()],edges,paths,
    directMentions:paths.filter(path=>path.explicitSelectedMention).length,
    hypotheticalPaths:paths.filter(path=>path.channelId!==null).length,
    measuredEventWindows:observedEvents,measuredPeerLinks:measuredPeers,
    coverageCandidates:pulse.sourceReceipts!==undefined?coverageCandidates(pool):[]};
}
