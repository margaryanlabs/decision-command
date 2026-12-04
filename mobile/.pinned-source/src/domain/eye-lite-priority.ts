import type {EyeHeadline,EyeTopic} from "./eye-lite-context.ts";

export type EyePriority="FOCUS"|"WATCH"|"CONTEXT";
export type EyePriorityTag="CENTRAL_BANK"|"MACRO_RELEASE"|"GEOPOLITICS"|"CRYPTO"|"ENERGY"|"EQUITIES"|"SECURITY"|"GENERAL";
export type EyePriorityItem={article:EyeHeadline;level:EyePriority;tag:EyePriorityTag;relevance:number;official:boolean;reasons:string[]};

/** Public-origin verification only: never infer an official source from a headline or publisher label. */
const OFFICIAL_HOSTS=["federalreserve.gov","ecb.europa.eu","ec.europa.eu","cbr.ru","bankofengland.co.uk","bis.org","sec.gov"];
export function isOfficialEyeUrl(raw:string):boolean{
  try{
    const url=new URL(raw);
    if(url.protocol!=="https:")return false;
    const host=url.hostname.toLowerCase().replace(/\.$/,"");
    return OFFICIAL_HOSTS.some(domain=>host===domain||host.endsWith("."+domain));
  }catch{return false;}
}

/** Deterministic editorial relevance, not an AI confidence score, price impact or trading advice. */
export function classifyEyePriority(item:EyeHeadline,now:number):EyePriorityItem{
  const t=item.title.toLowerCase();
  const official=isOfficialEyeUrl(item.url);
  const monetary=/\b(fomc|cpi|inflation|central bank|interest rate|rate decision|ecb|federal reserve|nonfarm|payroll|gdp)\b|инфляц|фрс|центробанк|ставк|ввп|решени.{0,15}цб/i.test(t);
  const geopolitics=/\b(sanctions?|tariffs?|war|conflict|export ban|ceasefire)\b|санкци|геополитик|пошлин/i.test(t);
  const security=/\b(hack(?:er|ers|ed|ing)?|exploit|stolen|ransomware|phishing|breach|drain(?:ed|ing)?)\b|хакер|взлом|похит|утечк|эксплойт/i.test(t);
  const cryptoContext=item.topic==="CRYPTO"||/\b(exchange|custody|custodian|stablecoin|bridge|protocol|wallet|defi|bitcoin|ethereum|crypto|usdt|usdc|binance|coinbase|bybit)\b|крипто|бирж|стейблкоин|кошел/i.test(t);
  const marketSecurity=security&&cryptoContext;
  const regulation=/\b(sec|etf|regulation|regulator|enforcement|lawsuit|approval|licen[cs]e)\b|регулятор|законопроект|одобрен|лицензи/i.test(t);
  const age=now-item.publishedAt;
  const timeValid=Number.isFinite(item.publishedAt)&&Number.isFinite(now)&&age>=-300_000;
  const fresh=timeValid&&age<=24*3600_000;
  const recent=timeValid&&age<=72*3600_000;
  const topicWeights:Record<EyeTopic,number>={MACRO:4,ENERGY:2,GEOPOLITICS:3,EQUITIES:2,CRYPTO:4,GENERAL:1};
  let relevance=topicWeights[item.topic]+(official?3:0)+(monetary?2:0)+(geopolitics?2:0)
    +(marketSecurity?3:0)+(regulation?2:0)+(fresh?1:0);
  relevance=Math.max(0,Math.min(12,relevance));
  // Old or future-dated content must never be presented as a fresh priority alert.
  const level:EyePriority=!recent?"CONTEXT":fresh&&relevance>=8?"FOCUS":relevance>=4?"WATCH":"CONTEXT";
  const tag:EyePriorityTag=security?"SECURITY":official&&monetary?"CENTRAL_BANK":monetary?"MACRO_RELEASE":
    geopolitics?"GEOPOLITICS":item.topic==="CRYPTO"?"CRYPTO":item.topic==="ENERGY"?"ENERGY":
    item.topic==="EQUITIES"?"EQUITIES":"GENERAL";
  const reasons=[official?"OFFICIAL_SOURCE":"PUBLISHER_HEADLINE",
    fresh?"LAST_24H":recent?"LAST_72H":"OLDER_PUBLICATION",
    ...(monetary?["MACRO_KEYWORDS"]:[]),
    ...(geopolitics?["GEO_KEYWORDS"]:[]),
    ...(marketSecurity?["CRYPTO_SECURITY"]:security?["SECURITY_KEYWORDS"]:[]),
    ...(regulation?["REGULATION_KEYWORDS"]:[]),
    ...(!monetary&&!geopolitics&&!security&&!regulation?["TOPIC_MATCH"]:[])];
  return {article:item,level,tag,relevance,official,reasons};
}
export const priorityName=(value:EyePriority,ru:boolean)=>({
 FOCUS:ru?"Важное":"Priority",WATCH:ru?"Наблюдать":"Watch",CONTEXT:ru?"Контекст":"Context"
})[value];
export const priorityTagName=(value:EyePriorityTag,ru:boolean)=>({
 CENTRAL_BANK:ru?"Центробанк":"Central bank",
 MACRO_RELEASE:ru?"Макро":"Macro",GEOPOLITICS:ru?"Геополитика":"Geopolitics",
 CRYPTO:ru?"Крипто":"Crypto",ENERGY:ru?"Энергетика":"Energy",
 EQUITIES:ru?"Акции":"Equities",SECURITY:ru?"Киберриск":"Cyber risk",
 GENERAL:ru?"Новости":"News"
})[value];

/** Display only observed editorial reasons; these are not probability or market-impact measures. */
export function eyePriorityReason(reason:string,ru:boolean):string{
  const labels:Record<string,[string,string]>={
    OFFICIAL_SOURCE:["Официальный домен","Official domain"],
    PUBLISHER_HEADLINE:["Заголовок СМИ","Publisher headline"],
    LAST_24H:["За 24 ч","Last 24h"],
    LAST_72H:["За 72 ч","Last 72h"],
    OLDER_PUBLICATION:["Не свежая","Not recent"],
    MACRO_KEYWORDS:["Макротема","Macro topic"],
    GEO_KEYWORDS:["Геополитика","Geopolitics"],
    CRYPTO_SECURITY:["Криптобезопасность","Crypto security"],
    SECURITY_KEYWORDS:["Киберсобытие","Security topic"],
    REGULATION_KEYWORDS:["Регулирование","Regulation"],
    TOPIC_MATCH:["Тематическая связь","Topic match"],
  };
  return labels[reason]?.[ru?0:1]??(ru?"Тема":"Topic");
}
