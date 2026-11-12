/** Public VETO Eye Lite context. No proprietary scores, fabricated headlines or personal data. */
export type EyeTopic="MACRO"|"CRYPTO"|"ENERGY"|"GEOPOLITICS"|"EQUITIES"|"GENERAL";
export type EyeSourceState="READY"|"EMPTY"|"UNAVAILABLE";
export type EyeHeadline={id:string;title:string;url:string;source:string;publishedAt:number;topic:EyeTopic;assets:string[];language:string};
export type EyePost={id:string;text:string;url:string;author:string;publishedAt:number;likes:number};
export type EyeSentiment={value:number;label:string;publishedAt:number;sourceUrl:string}|null;
export type EyeLiveContext={
  asOf:number;
  news:EyeHeadline[];
  social:EyePost[];
  sentiment:EyeSentiment;
  sources:{news:EyeSourceState;social:EyeSourceState;sentiment:EyeSourceState;x:"NOT_CONNECTED"};
};
const topicMatchers:[EyeTopic,RegExp,string[]][]=[
  ["MACRO",/\b(fed|fomc|ecb|central bank|u\.?s\.? treasury|treasury yields?|government bonds?|inflation|cpi|ppi|rate cuts?|interest rates?|payroll|employment|yield|dollar|economy|economic growth|gdp|recession|инфляц|ключевая ставка|ставк[аиуе]|фрс|центробанк|центральн.{0,6}банк|минфин|экономик|ввп)\b/i,["USD","UST","XAU","BTC"]],
  ["CRYPTO",/\b(bitcoin|btc|ethereum|eth|stablecoin|crypto|blockchain|etf|token|zcash|zec|ripple|xrp|solana|defi|tokeniz(?:ed|ation)|digital assets?|биткоин|биткойн|эфириум|криптовалют|крипторын|стейблкоин|токен|бирж[аи]|блокчейн|майнер|майнинг|халвинг)\b/i,["BTC","ETH"]],
  ["ENERGY",/\b(oil|crude|opec|gas prices?|energy|brent)\b/i,["OIL","USD"]],
  ["GEOPOLITICS",/\b(sanction|tariff|trade war|conflict|war|geopolitic|ceasefire|export ban|санкци|геополитик|конфликт|пошлин|войн)\b/i,["OIL","XAU","USD"]],
  ["EQUITIES",/\b(stock|equities|s&p|nasdaq|earnings|wall street|nvidia|акци[ий]|фондов.{0,6}рын|насдак|индекс|прибыл|отч[её]тность)\b/i,["SPX","NDX"]],
];
// JavaScript \b is ASCII-oriented: Russian titles require native Cyrillic patterns.
const russianTopicMatchers:[EyeTopic,RegExp,string[]][]=[
  ["MACRO",/инфляц|ключев.{0,10}ставк|фрс|центробанк|центральн.{0,10}банк|минфин|экономик|ввп|рецесси|денежн.{0,10}политик/i,["USD","UST","XAU"]],
  ["GEOPOLITICS",/санкци|геополитик|конфликт|пошлин|военн|запрет.{0,15}экспорт/i,["OIL","XAU"]],
  ["ENERGY",/нефт|газов.{0,8}рынок|энергоресурс|опек|баррел/i,["OIL"]],
  ["CRYPTO",/биткоин|биткойн|эфириум|криптовалют|крипторын|стейблкоин|токен|блокчейн|майнер|майнинг|халвинг|солан|криптобирж/i,[]],
  ["EQUITIES",/акци[ий]|фондов.{0,9}рын|биржев.{0,8}индекс|насдак|прибыл.{0,12}компан|отч[её]тность/i,["SPX","NDX"]],
];
const allTopicMatchers=[...topicMatchers,...russianTopicMatchers] as const;
export function eyeTopic(title:string):{topic:EyeTopic;assets:string[]}{
  for(const [topic,rx,assets] of allTopicMatchers){
    if(!rx.test(title))continue;
    if(topic!=="CRYPTO")return {topic,assets};
    const matched:string[]=[];
    for(const [ticker,pattern] of [
      ["BTC",/(?:\b(?:bitcoin|btc)\b|биткоин|биткойн)/i],["ETH",/(?:\b(?:ethereum|eth)\b|эфириум)/i],
      ["ZEC",/\b(zcash|zec)\b/i],["XRP",/\b(ripple|xrp)\b/i],
      ["SOL",/(?:\b(?:solana|sol)\b|солан)/i]
    ] as const)if(pattern.test(title))matched.push(ticker);
    return {topic,assets:matched};
  }
  return {topic:"GENERAL",assets:[]};
}
export function eyeTopicLabel(topic:EyeTopic,ru:boolean){
  const labels:{[K in EyeTopic]:[string,string]}={
    MACRO:["Макроэкономика","Macroeconomics"],CRYPTO:["Крипторынок","Crypto"],
    ENERGY:["Энергетика","Energy"],GEOPOLITICS:["Геополитика","Geopolitics"],
    EQUITIES:["Фондовый рынок","Equities"],GENERAL:["Другие новости","Other news"]
  };
  return labels[topic][ru?0:1];
}
export function eyeSentimentLabel(value:number,ru:boolean){
  if(!Number.isFinite(value)||value<0||value>100)return ru?"Недоступно":"Unavailable";
  const key=value<25?0:value<45?1:value<=55?2:value<=75?3:4;
  return (ru?["Экстремальный страх","Страх","Нейтрально","Жадность","Экстремальная жадность"]:
    ["Extreme fear","Fear","Neutral","Greed","Extreme greed"])[key];
}
