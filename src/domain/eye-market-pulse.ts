import type {EyeHeadline,EyeHeadlineTimeBasis,EyeLiveContext,EyeTopic,EyeSourceId,EyeSourceReceipt} from "./eye-lite-context.ts";
import type {EyeMarketLoadState,EyeMarketReport,EyeMarketSnapshot} from "./eye-lite-market.ts";

/**
 * EYE Market Pulse: read-only synthesis of observed market snapshots and
 * publisher headlines. No LLM, trade signals, synthetic prices, or inferred
 * causality. All explanatory paths below are explicitly research hypotheses.
 */
export type EyePulseEvidence = {
  id:string;title:string;url:string;source:string;publishedAt:number;
  topic:EyeTopic;timestampBasis:EyeHeadlineTimeBasis;
  ingestedAt?:number;sourceAdapterId?:EyeSourceId;
  relation:"EXPLICIT_ASSET_MENTION"|"BROAD_MARKET_CONTEXT";
};
export type EyePulsePeer = {symbol:string;change24hPct:number;priceObservedAt:number};
export type EyePulsePath = {
  topic:Exclude<EyeTopic,"GENERAL">;
  sourceIds:string[];
  stepsEn:readonly string[];
  stepsRu:readonly string[];
};
export type EyePulseStatus = "OBSERVED"|"PARTIAL"|"CACHED"|"STALE"|"UNAVAILABLE";
export type EyePulse = {
  symbol:string;
  status:EyePulseStatus;
  snapshot:EyeMarketSnapshot|null;
  asOf:number|null;
  newsAsOf:number|null;
  evidence:EyePulseEvidence[];
  sourceReceipts?:EyeSourceReceipt[];
  directCount:number;
  contextualCount:number;
  peers:EyePulsePeer[];
  paths:EyePulsePath[];
  /** A directional disagreement in same-venue 24h observations, not correlation. */
  divergentPeers:string[];
};
const MINUTE=60_000;
const DAY=86_400_000;
const pathways:Record<Exclude<EyeTopic,"GENERAL">,{en:readonly string[];ru:readonly string[]}>={
  MACRO:{
    en:["Macro release","Rates / USD expectations","Risk-asset repricing?"],
    ru:["Макропубликация","Ожидания ставок / USD","Переоценка рисковых активов?"]
  },
  ENERGY:{
    en:["Energy development","Inflation / costs?","Cross-asset response?"],
    ru:["Событие в энергетике","Инфляция / издержки?","Реакция других рынков?"]
  },
  GEOPOLITICS:{
    en:["Geopolitical development","Trade / supply conditions?","Market exposures?"],
    ru:["Геополитическое событие","Торговля / поставки?","Рыночные риски?"]
  },
  CRYPTO:{
    en:["Crypto-specific event","Positioning / liquidity?","Observed price response?"],
    ru:["Событие в крипторынке","Позиции / ликвидность?","Реакция цены?"]
  },
  EQUITIES:{
    en:["Equity-market development","Risk appetite?","Cross-market repricing?"],
    ru:["Событие фондового рынка","Аппетит к риску?","Переоценка других рынков?"]
  }
};
const explicitMentions:Record<string,RegExp>={
  BTC:/(?:\bbitcoin\b|\bbtc\b|биткоин|биткойн)/i,
  ETH:/(?:\bethereum\b|\beth\b|эфириум)/i,
  SOL:/(?:\bsolana\b|\bsol\b|солан)/i,
  XRP:/(?:\bripple\b|\bxrp\b)/i,
  DOGE:/(?:\bdogecoin\b|\bdoge\b)/i,
  HYPE:/(?:\bhyperliquid\b|\bhype\b)/i,
  BNB:/(?:\bbnb\b|\bbinance coin\b)/i,
  SUI:/(?:\bsui\b|\bsui network\b)/i
};
export function eyeHeadlineMentionsAsset(title:string,symbol:string):boolean {
  const mapped=explicitMentions[symbol];
  if(mapped)return mapped.test(title);
  // Avoid accidental common-word matches for the long-tail universe.
  return symbol.length>=3 && /^[A-Z0-9]{3,14}$/.test(symbol) &&
    new RegExp("(^|[^A-Z0-9])"+symbol+"([^A-Z0-9]|$)").test(title);
}
function safeSource(url:string):boolean {
  try {const u=new URL(url);return u.protocol==="https:"&&!u.username&&!u.password;}
  catch{return false;}
}
function recentTime(t:number,now:number,limit:number):boolean {
  return Number.isSafeInteger(t)&&t>0&&now-t>=-MINUTE&&now-t<=limit;
}
function validMarket(report:EyeMarketReport,state:EyeMarketLoadState,now:number):EyePulseStatus {
  if(state!=="ready"||!report.markets.length)return "UNAVAILABLE";
  if(report.upstreamStatus==="LAST_GOOD_UPSTREAM_UNAVAILABLE")return "CACHED";
  if(!recentTime(report.observedAt,now,3*MINUTE))return "STALE";
  return report.status==="READY"?"OBSERVED":"PARTIAL";
}
export function buildEyeMarketPulse(
  report:EyeMarketReport,
  marketState:EyeMarketLoadState,
  context:EyeLiveContext,
  contextState:"loading"|"ready"|"stale"|"error",
  symbol:string,
  now:number,
):EyePulse {
  const status=report.markets.some(item=>item.symbol===symbol)
    ?validMarket(report,marketState,now):"UNAVAILABLE";
  const snapshot=status==="OBSERVED"||status==="PARTIAL"
    ? report.markets.find(item=>item.symbol===symbol)??null : null;
  const newsAvailable=contextState==="ready" &&
    context.sources.news==="READY" &&
    recentTime(context.asOf,now,15*MINUTE);
  const eligible:EyeHeadline[]=newsAvailable?context.news.filter(item=>
    recentTime(item.publishedAt,now,2*DAY) && safeSource(item.url) &&
    typeof item.title==="string"&&item.title.trim().length>0):[];
  const seen=new Set<string>();
  const events:EyePulseEvidence[]=eligible.filter(item=>{
    if(seen.has(item.url))return false;
    seen.add(item.url);
    return true;
  }).map(item=>({...item,timestampBasis:item.timestampBasis??"UNSPECIFIED",
    relation:eyeHeadlineMentionsAsset(item.title,symbol)
    ?"EXPLICIT_ASSET_MENTION" as const:"BROAD_MARKET_CONTEXT" as const}))
    // Broad market headlines are a research lens, not evidence of asset impact.
    .filter(item=>item.relation==="EXPLICIT_ASSET_MENTION" ||
      item.topic==="MACRO"||item.topic==="ENERGY"||
      item.topic==="GEOPOLITICS"||item.topic==="EQUITIES")
    .sort((a,b)=>
      (a.relation===b.relation?0:a.relation==="EXPLICIT_ASSET_MENTION"?-1:1) ||
      b.publishedAt-a.publishedAt);
  const evidence=events.slice(0,6);
  const group=new Map<Exclude<EyeTopic,"GENERAL">,string[]>();
  for(const item of evidence){
    if(item.topic==="GENERAL")continue;
    const ids=group.get(item.topic)??[];
    ids.push(item.id);
    group.set(item.topic,ids);
  }
  const paths=[...group].slice(0,3).map(([topic,sourceIds])=>({
    topic,sourceIds,stepsEn:pathways[topic].en,stepsRu:pathways[topic].ru
  }));
  const peers=snapshot?report.markets.filter(item=>item.symbol!==symbol &&
    Number.isFinite(item.change24hPct) &&
    recentTime(item.priceObservedAt,now,3*MINUTE))
    .sort((a,b)=>b.volume24hUsd-a.volume24hUsd).slice(0,5)
    .map(item=>({symbol:item.symbol,change24hPct:item.change24hPct,
      priceObservedAt:item.priceObservedAt})):[];
  const divergentPeers=snapshot && Math.abs(snapshot.change24hPct)>=0.25
    ?peers.filter(item=>Math.abs(item.change24hPct)>=0.25 &&
       Math.sign(item.change24hPct)!==Math.sign(snapshot.change24hPct))
       .map(item=>item.symbol):[];
  return {
    symbol,status,snapshot,asOf:snapshot?report.observedAt:null,
    newsAsOf:newsAvailable?context.asOf:null,evidence,
    ...(context.sourceReceipts!==undefined?{sourceReceipts:context.sourceReceipts}:{}),
    directCount:evidence.filter(item=>item.relation==="EXPLICIT_ASSET_MENTION").length,
    contextualCount:evidence.filter(item=>item.relation==="BROAD_MARKET_CONTEXT").length,
    peers,paths,divergentPeers
  };
}
