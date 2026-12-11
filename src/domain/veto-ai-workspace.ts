export const AI_SECTIONS=["ask","market","sentinel","research","observatory"] as const;
export type AiSection=typeof AI_SECTIONS[number];
export type PilotSymbol="BTCUSDT"|"ETHUSDT"|"SOLUSDT";
export type PilotHandoff="BTC"|"ETH"|"SOL"|"unsupported"|undefined;
/** Explicitly distinguish a missing symbol (default workspace) from an
 * unsupported chart handoff. Never echo unknown input into a URL or query. */
export function pilotHandoff(value:unknown):PilotHandoff{
  if(value===undefined)return undefined;
  if(value==="BTC"||value==="BTCUSDT")return "BTC";
  if(value==="ETH"||value==="ETHUSDT")return "ETH";
  if(value==="SOL"||value==="SOLUSDT")return "SOL";
  return "unsupported";
}

export function pilotSymbol(value:unknown):PilotSymbol{
  return value==="SOL"||value==="SOLUSDT"?"SOLUSDT":value==="ETH"||value==="ETHUSDT"?"ETHUSDT":"BTCUSDT";
}
export function aiSection(value:unknown):AiSection{
  return AI_SECTIONS.find(x=>x===value)??"ask";
}
export const AI_SECTION_LABELS:Record<AiSection,{en:string;ru:string;descriptionEn:string;descriptionRu:string}>={
 ask:{en:"Ask VETO",ru:"Спросить VETO",descriptionEn:"Questions grounded in verified financial evidence.",descriptionRu:"Ответы на основе проверенных финансовых данных."},
 market:{en:"Market Intelligence",ru:"Анализ рынка",descriptionEn:"Closed-candle analysis, hypotheses and global context.",descriptionRu:"Анализ закрытых свечей, гипотезы и глобальный контекст."},
 sentinel:{en:"Sentinel",ru:"Sentinel",descriptionEn:"Monitor explicit conditions without placing orders.",descriptionRu:"Наблюдение заданных условий без торговых операций."},
 research:{en:"Research",ru:"Исследования",descriptionEn:"Archived datasets, research jobs and model review.",descriptionRu:"Архивные данные, исследовательские задачи и проверка моделей."},
 observatory:{en:"Observatory",ru:"Обсерватория",descriptionEn:"Measured service and observation telemetry.",descriptionRu:"Измеряемая телеметрия сервиса и наблюдений."}
};
