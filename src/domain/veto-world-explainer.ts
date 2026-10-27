/**
 * Public world-event question router for VETO Telegram.
 * No language model, private core, account state, market forecast or inferred
 * relationship between events and cryptocurrency prices.
 */
import { eventMarketResearchLens, type WorldEvent, type WorldFeedStatus } from "./world-event-sources.ts";
export type WorldSourceAnswer={
  answer:string;
  evidence:WorldEvent[];
  confidence:"SOURCE_BOUND"|"LIMITED";
};
const speak=(ru:boolean,r:string,e:string)=>ru?r:e;
const timestamp=(at:number,ru:boolean)=>new Date(at).toLocaleString(ru?"ru-RU":"en-GB",{timeZone:"UTC",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit"})+" UTC";
const categories=[
  {match:/землетр|earthquake|seismic|usgs/i,category:"earthquake"},
  {match:/пожар|wildfire|fire/i,category:"wildfire"},
  {match:/шторм|ураган|storm|hurricane/i,category:"storm"},
  {match:/вулкан|volcan|eruption/i,category:"volcano"},
  {match:/наводнен|flood/i,category:"flood"},
] as const;
const engineQuestion=/(decision\s*engine|veto\s*(?:core|engine)|движок|мультимодел|regime|admission|нейросет|модель)/i;
const tradeQuestion=/(\b(?:btc|eth|sol|bitcoin|ethereum|long|short|buy|sell|trade|entry|signal)\b|биткоин|эфир|лонг|шорт|купить|продать|точк.*вход|сигнал.*рын|тейк|стоп)/i;
const sourceQuestion=/(источ|source|довер|verify|проверк)/i;
const whyQuestion=/(риск|почему|влиян|значени|impact|effect|why|risk|важн)/i;
const latestQuestion=/(событ|что\s+(?:происход|сейчас)|latest|recent|today|new|world|новост|мир)/i;
function valid(event:WorldEvent,now:number):boolean {
  return Number.isFinite(event.observedAt)&&event.observedAt<=now+600_000&&event.observedAt>=now-7*86_400_000 &&
    typeof event.title==="string"&&event.title.length>0 &&
    (event.source==="USGS"||event.source==="NASA EONET");
}
function summary(event:WorldEvent,ru:boolean):string {
  return event.title+(event.magnitude===null?"":" (M"+event.magnitude.toFixed(1)+")")+
    " — "+event.source+", "+timestamp(event.observedAt,ru);
}
/**
 * Provide an exact bounded evidence list per answer; never append a random
 * last-event link to a refused or unsupported question.
 */
export function answerWorldQuestion(
 question:string,events:readonly WorldEvent[],feeds:readonly WorldFeedStatus[],
 ru:boolean,now:number,
):WorldSourceAnswer {
  const q=question.trim().slice(0,300);
  const base=[...events].filter(e=>valid(e,now)).sort((a,b)=>b.observedAt-a.observedAt);
  const limited=(answer:string):WorldSourceAnswer=>({answer,evidence:[],confidence:"LIMITED"});
  const grounded=(prefix:string,selected:WorldEvent[]):WorldSourceAnswer=>({
    answer:prefix+selected.map(e=>summary(e,ru)).join("\n"),
    evidence:selected,confidence:selected.length?"SOURCE_BOUND":"LIMITED",
  });
  if(!q)return limited(speak(ru,"Спроси об официальных наблюдениях NASA или USGS.","Ask about NASA or USGS observations."));
  if(engineQuestion.test(q))return limited(speak(ru,
    "Telegram VETO AI работает в режиме публичных источников. Original Decision Engine, Regime, Multimodel и Trade Admission к этому чату не подключены. Я не могу подтвердить их текущий серверный статус.",
    "Telegram VETO AI uses public source mode. Original Decision Engine, Regime, Multimodel and Trade Admission are not connected to this chat. I cannot verify their runtime status."));
  if(tradeQuestion.test(q))return limited(speak(ru,
    "Торговые решения и цены криптовалют недоступны в этом режиме VETO AI. Я не буду приписывать рынку выводы из землетрясений и стихийных событий.",
    "Trading decisions and cryptocurrency prices are unavailable in this VETO AI mode. I will not infer crypto price moves from natural events."));
  if(sourceQuestion.test(q)){
    const statuses=feeds.map(f=>f.source+": "+(f.state==="ready"?
      speak(ru,"загружен","loaded"):f.state==="loading"?speak(ru,"обновляется","refreshing"):speak(ru,"ошибка получения","fetch error"))).join("; ");
    return limited(speak(ru,
      "Используются только публичные NASA EONET (природные события) и USGS (землетрясения). Состояние загрузки: ",
      "Only public NASA EONET (natural events) and USGS (earthquakes) are used. Feed status: ")+
      (statuses||speak(ru,"неизвестно","unknown"))+".");
  }
  const ready=feeds.some(f=>f.state==="ready");
  if(!ready)return limited(speak(ru,
    "Официальные источники сейчас не подтвердили загрузку. Достоверных событий для ответа нет.",
    "No official source has confirmed loading. There are no verifiable events for an answer."));
  const category=categories.find(c=>c.match.test(q))?.category;
  const selected=category?base.filter(e=>e.category===category):base;
  if(!selected.length)return limited(speak(ru,
    category?"В доступном окне нет подтверждённых событий этой категории.":"В доступном окне нет подтверждённых событий.",
    category?"No verified events in this category for the available window.":"No verified events in the available window."));
  if(whyQuestion.test(q)){
    const first=selected[0]!;
    return grounded(speak(ru,"Гипотеза для проверки, не причинно-следственная связь с рынком: ",
      "Research hypothesis, not proven market causality: ")+eventMarketResearchLens(first.category,ru)+
      ". "+speak(ru,"Наблюдение: ","Observation: "),[first]);
  }
  if(category||latestQuestion.test(q)){
    return grounded(speak(ru,"Подтверждённые наблюдения (не рыночный прогноз):\n",
      "Verified observations (not a market forecast):\n"),selected.slice(0,3));
  }
  // A bare geographic/company question must not be answered with unrelated last event.
  const meaningful=q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(x=>x.length>=4);
  const matched=meaningful.length?base.filter(e=>meaningful.some(x=>e.title.toLowerCase().includes(x))):[];
  if(matched.length)return grounded(speak(ru,"Найдено в официальных наблюдениях:\n",
    "Found in official observations:\n"),matched.slice(0,3));
  return limited(speak(ru,
    "В NASA/USGS нет наблюдения, подтверждающего этот конкретный вопрос. Могу показать последние события, землетрясения, штормы, пожары или источники. Придумывать ответ не буду.",
    "No NASA/USGS observation supports that specific question. Ask for latest events, earthquakes, storms, wildfires or sources. I won't fabricate an answer."));
}
