import type {EyeHeadline,EyeTopic} from "./eye-lite-context.ts";

export type EyePriority="FOCUS"|"WATCH"|"CONTEXT";
export type EyePriorityTag="CENTRAL_BANK"|"MACRO_RELEASE"|"GEOPOLITICS"|"CRYPTO"|"ENERGY"|"EQUITIES"|"SECURITY"|"GENERAL";
export type EyePriorityItem={article:EyeHeadline;level:EyePriority;tag:EyePriorityTag;relevance:number;official:boolean;reasons:string[]};

/** Deterministic editorial relevance, not an AI confidence score, price impact or trading advice. */
export function classifyEyePriority(item:EyeHeadline,now:number):EyePriorityItem{
  const t=item.title.toLowerCase(),src=item.source.toLowerCase();
  const official=/(federalreserve\.gov|federal reserve|банк россии|cbr\.ru|europa\.eu|european commission)/i.test(src);
  const monetary=/\b(fomc|cpi|inflation|central bank|interest rate|rate decision|ecb|federal reserve|nonfarm|payroll|gdp)\b|инфляц|фрс|центробанк|ставк|ввп|решени.{0,15}цб/i.test(t);
  const geopolitics=/\b(sanctions?|tariffs?|war|conflict|export ban|ceasefire)\b|санкци|геополитик|пошлин/i.test(t);
  const security=/\b(hack(?:er|ers|ed|ing)?|exploit|stolen|ransomware|phishing|breach)\b|хакер|взлом|похит|утечк/i.test(t);
  const fresh=Number.isFinite(item.publishedAt)&&item.publishedAt<=now+300_000&&now-item.publishedAt<=24*3600_000;
  const topicWeights:Record<EyeTopic,number>={MACRO:5,ENERGY:3,GEOPOLITICS:4,EQUITIES:3,CRYPTO:3,GENERAL:1};
  let relevance=topicWeights[item.topic]+(official?3:0)+(monetary?2:0)+(geopolitics?1:0)+(fresh?1:0)-(security?3:0);
  relevance=Math.max(0,Math.min(12,relevance));
  const level:EyePriority=(!security&&relevance>=8)?"FOCUS":relevance>=4?"WATCH":"CONTEXT";
  const tag:EyePriorityTag=security?"SECURITY":official&&monetary?"CENTRAL_BANK":monetary?"MACRO_RELEASE":
    geopolitics?"GEOPOLITICS":item.topic==="CRYPTO"?"CRYPTO":item.topic==="ENERGY"?"ENERGY":
    item.topic==="EQUITIES"?"EQUITIES":"GENERAL";
  const reasons=[official?"OFFICIAL_SOURCE":"PUBLISHER_HEADLINE",fresh?"LAST_24H":"OLDER_PUBLICATION",
    monetary?"MACRO_KEYWORDS":geopolitics?"GEO_KEYWORDS":security?"SECURITY_KEYWORDS":"TOPIC_MATCH"];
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
