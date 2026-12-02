import {readEyeSourceReceipts,EYE_SOURCE_REGISTRY,type EyeHeadline,type EyeLiveContext,type EyeTopic,type EyeSourceId} from "./eye-lite-context.ts";
import type {EyeMarketLoadState,EyeMarketReport} from "./eye-lite-market";

/**
 * VETO EYE global research router.
 * Deterministic evidence triage, NOT an LLM call, an autonomous agent run,
 * a trading strategy, a causal forecast, or an institutional market-data feed.
 */
export type EyeGlobalLensId=
  "MACRO"|"EQUITIES"|"RATES"|"FX"|"COMMODITIES"|"GEOPOLITICS"|"DIGITAL_ASSETS";
export type EyeEvidenceState="CURRENT"|"STALE"|"NO_VERIFIED_SOURCE";
export type EyeQuoteState="OBSERVED_PERPETUALS"|"NOT_CONNECTED";
export type EyeResearchStepId="SOURCE"|"MACRO"|"MARKET"|"CHALLENGE"|"DECISION";
export type EyeResearchStepState="SOURCE_OBSERVED"|"OPEN_RESEARCH"|"NOT_MEASURED"|"WAIT";
export type EyeResearchEvidence={
  id:string;title:string;source:string;url:string;observedAt:number;
  clock:"PUBLISHER_PUBLISHED"|"INDEX_FIRST_SEEN"|"UNSPECIFIED";
  topic:EyeTopic;
  sourceAdapterId?:EyeSourceId;ingestedAt?:number;
  /** Heuristic association for the research lens; never independent fact-checking. */
  matchBasis:"TOPIC_CLASSIFICATION"|"HEADLINE_KEYWORD";
};
export type EyeResearchStep={
  id:EyeResearchStepId;state:EyeResearchStepState;
  labelEn:string;labelRu:string;detailEn:string;detailRu:string;
};
export type EyeGlobalLens={
  id:EyeGlobalLensId;
  titleEn:string;titleRu:string;descriptionEn:string;descriptionRu:string;
  questionsEn:string[];questionsRu:string[];
  evidenceState:EyeEvidenceState;quoteState:EyeQuoteState;
  evidenceCount:number;publishedEvidence:EyeResearchEvidence[];
  quoteSymbol:string|null;observedQuoteAt:number|null;
  researchRoute:"/markets"|"/veto-charts"|"#eye-global"|"#eye-official-macro";
  steps:EyeResearchStep[];
};
export type EyeGlobalDesk={
  asOf:number;sourceObservedAt:number|null;
  marketObservedAt:number|null;lanes:EyeGlobalLens[];
  sourceIsFresh:boolean;marketIsFresh:boolean;
  policy:"HEADLINES_NOT_QUOTES_OR_CAUSAL_EFFECTS";
};
const NEWS_AGE=15*60_000,MAX_SOURCE_AGE=7*86400000,MARKET_AGE=180_000;
const categories={
  MACRO:{
    en:"Economy & policy",ru:"Экономика и политика",
    descriptionEn:"Official releases, inflation, growth and central-bank decisions",
    descriptionRu:"Официальные релизы, инфляция, рост и решения центробанков",
    questionsEn:["What was officially released?","Which expectations were known before publication?"],
    questionsRu:["Что официально опубликовано?","Какие ожидания были известны до релиза?"],
    route:"#eye-official-macro",topics:["MACRO"],
    keyword:/inflation|central bank|fomc|monetary|interest rate|cpi|ppi|gdp|employment|payroll|fed|ecb|инфляц|ставк|банк|экономик|ввп|занятост/i
  },
  EQUITIES:{
    en:"Stocks & indices",ru:"Акции и индексы",
    descriptionEn:"Companies, earnings, equity indexes and sector narratives",
    descriptionRu:"Компании, отчётность, фондовые индексы и отраслевые события",
    questionsEn:["Is a company or index explicitly mentioned?","Is there an independently sourced price or filing?"],
    questionsRu:["Компания или индекс указаны прямо?","Есть ли независимый источник цены или отчётности?"],
    route:"/markets",topics:["EQUITIES"],
    keyword:/stocks?|equities|earnings|nasdaq|s&p|shares|dividends?|nvidia|apple|microsoft|акци|индекс|компани|отчётност|прибыл/i
  },
  RATES:{
    en:"Rates & bonds",ru:"Ставки и облигации",
    descriptionEn:"Yield curves, inflation expectations and sovereign-debt research",
    descriptionRu:"Кривые доходности, инфляционные ожидания и госдолг",
    questionsEn:["Is there a primary rate or bond source?","Has a yield response actually been measured?"],
    questionsRu:["Есть ли первоисточник по ставкам или облигациям?","Реакция доходности действительно измерена?"],
    route:"#eye-official-macro",topics:["MACRO"],
    keyword:/\b(?:treasury|bonds?|yields?|interest rates?|rate cuts?|fomc|fed|ecb|inflation|cpi)\b|доходност|облигац|ставк|инфляц|фрс/i
  },
  FX:{
    en:"Currencies & FX",ru:"Валюты и FX",
    descriptionEn:"Central-bank divergence, currency moves and official FX reference rates",
    descriptionRu:"Расхождение политики ЦБ, валютные движения и официальные справочные курсы",
    questionsEn:["Is a currency pair and price source verified?","Is the news merely macro context?"],
    questionsRu:["Подтверждена ли валютная пара и источник цены?","Новость — только макроконтекст?"],
    route:"/markets",topics:["MACRO"],
    keyword:/\b(?:forex|currency|currencies|dollar|euro|yen|pound|ecb|fed|interest rates?|fx|usd|eur|jpy)\b|рубл|валют|доллар|евро|иен|ставк/i
  },
  COMMODITIES:{
    en:"Energy & commodities",ru:"Энергия и сырьё",
    descriptionEn:"Oil, gas, metals, supply shocks and physical-market evidence",
    descriptionRu:"Нефть, газ, металлы, шоки предложения и данные физических рынков",
    questionsEn:["Is the quoted market or contract identified?","Is the claim about supply measurable?"],
    questionsRu:["Определён ли конкретный рынок или контракт?","Можно ли измерить изменение предложения?"],
    route:"/markets",topics:["ENERGY","GEOPOLITICS","GENERAL"],
    keyword:/\b(?:energy|crude|oil|brent|opec|natural gas|gas prices?|gold|silver|copper|metals?|commodit(?:y|ies))\b|нефт|природн.{0,7}газ|золот|серебр|металл|сырь/i
  },
  GEOPOLITICS:{
    en:"World events & risk",ru:"Мировые события и риски",
    descriptionEn:"Sanctions, trade policy, conflict and verified geographic events",
    descriptionRu:"Санкции, торговая политика, конфликты и проверенные мировые события",
    questionsEn:["What happened, where and according to which source?","Which transmission channels are hypothetical?"],
    questionsRu:["Что, где произошло и кто это подтвердил?","Какие каналы влияния пока гипотезы?"],
    route:"#eye-global",topics:["GEOPOLITICS"],
    keyword:/\b(?:sanctions?|tariffs?|trade war|conflict|geopolitic(?:s|al)?|ceasefire|export ban)\b|санкци|пошлин|конфликт|геополитик|войн/i
  },
  DIGITAL_ASSETS:{
    en:"Digital assets",ru:"Цифровые активы",
    descriptionEn:"Crypto headlines and observed Hyperliquid perpetuals — a distinct venue",
    descriptionRu:"Криптоновости и наблюдаемые перпетуалы Hyperliquid — отдельная площадка",
    questionsEn:["Does the headline explicitly mention this asset?","Does the observed venue and instrument match?"],
    questionsRu:["Новость прямо упоминает актив?","Совпадают ли площадка и инструмент наблюдения?"],
    route:"/veto-charts",topics:["CRYPTO"],
    keyword:/bitcoin|ethereum|crypto|blockchain|token|solana|stablecoin|btc|eth\b|биткоин|криптовалют|блокчейн|токен|эфириум/i
  }
} as const;
export const EYE_GLOBAL_LENS_ORDER:readonly EyeGlobalLensId[]=[
  "MACRO","EQUITIES","RATES","FX","COMMODITIES","GEOPOLITICS","DIGITAL_ASSETS"
];
function verifiedLink(raw:string):boolean{
  try{
    const uri=new URL(raw);
    return uri.protocol==="https:"&&!uri.username&&!uri.password&&
      !["localhost","127.0.0.1"].includes(uri.hostname);
  }catch{return false;}
}
function eligibleArticle(item:EyeHeadline,now:number,snapshotAt:number):boolean{
  // A source timestamp is evidence only when its meaning is known and it
  // could have been observed when the snapshot was assembled.
  return !!item&&typeof item==="object"&&
    (item.timestampBasis==="PUBLISHER_PUBLISHED"||item.timestampBasis==="INDEX_FIRST_SEEN")&&
    Number.isSafeInteger(snapshotAt)&&snapshotAt>0&&snapshotAt<=now+60000&&
    typeof item.id==="string"&&item.id.length>0&&
    typeof item.title==="string"&&item.title.trim().length>5&&
    typeof item.source==="string"&&item.source.trim().length>0&&
    typeof item.url==="string"&&verifiedLink(item.url)&&
    Number.isSafeInteger(item.publishedAt)&&item.publishedAt>0&&
    item.publishedAt<=Math.min(now,snapshotAt)+60000&&now-item.publishedAt<=MAX_SOURCE_AGE;
}
function storyMatchBasis(
  item:EyeHeadline,id:EyeGlobalLensId
):EyeResearchEvidence["matchBasis"]|null{
  const category=categories[id];
  if(id==="MACRO"||id==="EQUITIES"||id==="GEOPOLITICS"||id==="DIGITAL_ASSETS")
    return (category.topics as readonly string[]).includes(item.topic)
      ?"TOPIC_CLASSIFICATION":null;
  // Rates, FX and commodities: explicit bounded headline keywords, never
  // hypothetical article.assets[] tags or arbitrary substring matches.
  return category.keyword.test(item.title)&&
    (category.topics as readonly string[]).includes(item.topic)
      ?"HEADLINE_KEYWORD":null;
}
function sourceClock(item:EyeHeadline):EyeResearchEvidence["clock"]{
  return item.timestampBasis==="PUBLISHER_PUBLISHED"?"PUBLISHER_PUBLISHED":
    item.timestampBasis==="INDEX_FIRST_SEEN"?"INDEX_FIRST_SEEN":"UNSPECIFIED";
}
function stepsFor(hasSource:boolean,hasTape:boolean,id:EyeGlobalLensId):EyeResearchStep[]{
  const macro=id==="MACRO"||id==="RATES"||id==="FX";
  return [
    {id:"SOURCE",state:hasSource?"SOURCE_OBSERVED":"NOT_MEASURED",
      labelEn:"Source verification",labelRu:"Проверка источника",
      detailEn:hasSource?"Source-linked headlines with publisher/index timestamps; no independent fact verification":"No fresh, source-linked headline in this lens",
      detailRu:hasSource?"Ссылки и время издателя/индексации сохранены; факты отдельно не проверены":"Нет свежего заголовка с источником"},
    {id:"MACRO",state:macro?"OPEN_RESEARCH":"NOT_MEASURED",
      labelEn:"Economic context",labelRu:"Экономический контекст",
      detailEn:macro?"Official BLS release desk can be inspected separately":"No official macro-release assertion for this lens",
      detailRu:macro?"Можно отдельно проверить официальный релиз BLS":"Официальный макрорелиз для этого направления не заявлен"},
    {id:"MARKET",state:hasTape?"SOURCE_OBSERVED":"NOT_MEASURED",
      labelEn:"Market measurement",labelRu:"Рыночное измерение",
      detailEn:hasTape?"Verified Hyperliquid perpetual snapshot, not spot":"No verified quote for this market class in EYE",
      detailRu:hasTape?"Проверенный снимок перпетуалов Hyperliquid, не спот":"Нет подтверждённой котировки этого класса в EYE"},
    {id:"CHALLENGE",state:hasSource?"OPEN_RESEARCH":"NOT_MEASURED",
      labelEn:"Challenge the hypothesis",labelRu:"Оспорить гипотезу",
      detailEn:"Headline association does not prove price impact or causality",
      detailRu:"Совпадение с новостью не доказывает влияние на цену или причинность"},
    {id:"DECISION",state:"WAIT",
      labelEn:"Decision gate",labelRu:"Фильтр решения",
      detailEn:"Research only; no autonomous agents, orders or trade permissions",
      detailRu:"Только исследование; без автономных агентов, ордеров и торговых разрешений"}
  ];
}
export function buildEyeGlobalDesk(
  context:EyeLiveContext,contextState:"loading"|"ready"|"stale"|"error",
  market:EyeMarketReport,marketState:EyeMarketLoadState,now:number,
  selectedSymbol:string=""
):EyeGlobalDesk{
  const contextAge=now-context.asOf;
  const sourceIsFresh=contextState==="ready"&&context.sources.news==="READY"&&
    Number.isSafeInteger(context.asOf)&&context.asOf>0&&contextAge>=-60000&&contextAge<=NEWS_AGE;
  const marketAge=now-market.observedAt;
  const marketIsFresh=marketState==="ready"&&market.source==="Hyperliquid"&&
    (market.status==="READY"||market.status==="PARTIAL")&&
    market.upstreamStatus!=="LAST_GOOD_UPSTREAM_UNAVAILABLE"&&
    Number.isSafeInteger(market.observedAt)&&market.observedAt>0&&marketAge>=-60000&&marketAge<=MARKET_AGE;
  const receipts=readEyeSourceReceipts(context.sourceReceipts,context.asOf);
  const all=context.news.filter(article=>{
    if(!eligibleArticle(article,now,context.asOf))return false;
    if(context.sourceReceipts===undefined)return true; // legacy source-time-only evidence
    const receipt=receipts.find(r=>r.id===article.sourceAdapterId&&r.status==="READY"&&r.checkedAt===article.ingestedAt);
    return !!receipt&&EYE_SOURCE_REGISTRY[receipt.id].kind!=="SOCIAL"&&EYE_SOURCE_REGISTRY[receipt.id].kind!=="CRYPTO_INDEX"&&
      typeof article.ingestedAt==="number"&&article.publishedAt<=article.ingestedAt+60000;
  });
  const canonical=(url:string)=>{const u=new URL(url);u.hash="";return u.href;};
  const urlsById=new Map<string,Set<string>>();
  for(const item of all){
    const urls=urlsById.get(item.id)??new Set<string>();
    urls.add(canonical(item.url));urlsById.set(item.id,urls);
  }
  const unique=new Map<string,EyeHeadline>();
  for(const item of all){
    // Ambiguous IDs cannot safely open the matching Evidence Inspector.
    if(urlsById.get(item.id)?.size!==1)continue;
    const key=canonical(item.url);
    if(!unique.has(key))unique.set(key,item);
  }
  const deduplicated=[...unique.values()];
  const selectedTape=marketIsFresh
    ?market.markets.find(item=>item.symbol===selectedSymbol&&Number.isFinite(item.markPx)&&
      item.markPx>0&&item.priceObservedAt===market.observedAt)??null
    :null;
  const lanes=EYE_GLOBAL_LENS_ORDER.map(id=>{
    const category=categories[id];
    const stories=deduplicated
      .map(article=>({article,basis:storyMatchBasis(article,id)}))
      .filter((record):record is {article:EyeHeadline;basis:EyeResearchEvidence["matchBasis"]}=>
        record.basis!==null)
      .sort((a,b)=>b.article.publishedAt-a.article.publishedAt||
        a.article.id.localeCompare(b.article.id));
    const articles=stories.slice(0,4).map(({article,basis})=>({
      id:article.id,title:article.title,source:article.source,url:article.url,
      observedAt:article.publishedAt,clock:sourceClock(article),
      topic:article.topic,matchBasis:basis,
      ...(context.sourceReceipts!==undefined&&article.sourceAdapterId!==undefined?{sourceAdapterId:article.sourceAdapterId}:{}),
      ...(context.sourceReceipts!==undefined&&article.ingestedAt!==undefined?{ingestedAt:article.ingestedAt}:{})
    }));
    const tape=id==="DIGITAL_ASSETS"?selectedTape:null;
    const evidenceState:EyeEvidenceState=!stories.length?"NO_VERIFIED_SOURCE":
      sourceIsFresh?"CURRENT":"STALE";
    return {
      id,titleEn:category.en,titleRu:category.ru,
      descriptionEn:category.descriptionEn,descriptionRu:category.descriptionRu,
      questionsEn:[...category.questionsEn],questionsRu:[...category.questionsRu],
      evidenceState,quoteState:tape?"OBSERVED_PERPETUALS" as const:"NOT_CONNECTED" as const,
      evidenceCount:stories.length,publishedEvidence:articles,
      quoteSymbol:tape?.symbol??null,
      observedQuoteAt:tape?.priceObservedAt??null,
      researchRoute:category.route,
      steps:stepsFor(articles.length>0&&sourceIsFresh,tape!==null,id)
    };
  });
  return {asOf:now,sourceObservedAt:context.asOf||null,
    marketObservedAt:market.observedAt||null,lanes,sourceIsFresh,marketIsFresh,
    policy:"HEADLINES_NOT_QUOTES_OR_CAUSAL_EFFECTS"};
}

/** Briefing projection of the existing evidence desk, not a new event or risk engine.
 * Counts refer only to displayed research samples; publication is not independent fact verification.
 */
export function buildEyeObservatoryBrief(desk:EyeGlobalDesk){
  const unique=new Map<string,EyeResearchEvidence>();
  if(desk.sourceIsFresh){
    for(const lane of desk.lanes)for(const item of lane.publishedEvidence){
      if(item.clock==="UNSPECIFIED")continue;
      try{
        const u=new URL(item.url);u.hash="";
        if(!unique.has(u.href))unique.set(u.href,item);
      }catch{continue;}
    }
  }
  const records=[...unique.values()].sort((a,b)=>b.observedAt-a.observedAt||a.id.localeCompare(b.id));
  return {
    records:records.slice(0,5),
    sampleCount:records.length,
    publisherCount:records.filter(x=>x.clock==="PUBLISHER_PUBLISHED").length,
    indexedCount:records.filter(x=>x.clock==="INDEX_FIRST_SEEN").length,
    coveredLenses:desk.sourceIsFresh?desk.lanes.filter(x=>x.evidenceState==="CURRENT").length:0,
    totalLenses:desk.lanes.length,
    researchGaps:desk.lanes.filter(x=>!desk.sourceIsFresh||x.evidenceState!=="CURRENT").map(x=>({id:x.id,titleRu:x.titleRu,titleEn:x.titleEn})),
    sourceStatus:desk.sourceIsFresh?"CURRENT":desk.sourceObservedAt?"STALE_OR_UNAVAILABLE":"UNAVAILABLE",
    marketStatus:desk.marketIsFresh?"CURRENT":"UNAVAILABLE",
    riskStatus:"NOT_ASSESSED",
    causalStatus:"NOT_ESTABLISHED"
  } as const;
}
