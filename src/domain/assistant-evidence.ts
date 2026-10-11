/**
 * Read-only, fail-closed VETO evidence review for the in-app deterministic
 * assistant. Does not call a model API or authorize trade execution.
 */
export type PublicDecisionReview = {
  symbol:string;
  state:string;
  isLive:boolean;
  updatedAt:number;
  price:number|null;
  priceUpdatedAt?:number|null;
  confidence:number|null;
  evidenceCoverage:number|null;
  safetyScore:number|null;
  nextTrigger:string|null;
  reasonCodes?:string[];
  consensusFresh?:boolean;
  consensusState?:string|null;
  disagreementScore?:number|null;
};
export type SystemObservation = {
  readTransport:string;
  effectiveLive:number|null;
  totalRows:number|null;
  degradedDatasets:string[];
  lastProjectionAt:number|null;
  runtimeStatus:string;
  runtimeReason:string;
};
const safeNumber=(v:number|null|undefined,min=0,max=100)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max?v:null;
const LABELS:Record<string,[string,string]>={
  VETO:["Отклонено системой VETO","VETO blocked"],
  WAIT:["Ожидание дополнительных подтверждений","Awaiting more evidence"],
  ENTER_LONG:["Система рассчитала допуск LONG","Engine projected LONG admission"],
  ENTER_SHORT:["Система рассчитала допуск SHORT","Engine projected SHORT admission"],
  OBSERVE:["Наблюдение, без направления","Observation, no direction"],
};
export function reviewPublicVetoDecision(decision:PublicDecisionReview,locale:string,now=Date.now()){
 const ru=locale==="ru";
 const t=decision.updatedAt, isCurrent=decision.isLive&&Number.isFinite(t)&&t>0
  &&t<=now+1000&&now-t<=45_000;
 if(!isCurrent)return{
  answer:ru?`${decision.symbol}: текущая оценка VETO недоступна или устарела. Не используй ранее показанную цену, уверенность или направление для сделки. Проверь состояние источников, обновление Market Safety и время публикации перед повторным анализом.`
   :`${decision.symbol}: VETO assessment is unavailable or stale. Previously shown price, confidence or direction must not be used to trade. Check source health, Market Safety and publication time before reviewing again.`,
  sources:["VETO Decision Radar — unverified"],confidence:"LIMITED" as const,
 };
 const status=LABELS[decision.state]??LABELS["OBSERVE"]!;
 const confidence=safeNumber(decision.confidence);
 const coverage=safeNumber(decision.evidenceCoverage);
 const safety=safeNumber(decision.safetyScore);
 const priceIsCurrent=decision.priceUpdatedAt!==undefined&&decision.priceUpdatedAt!==null&&Number.isFinite(decision.priceUpdatedAt)
   &&decision.priceUpdatedAt<=now+1000&&now-decision.priceUpdatedAt<=15000;
 const price=priceIsCurrent&&safeNumber(decision.price,0.00000001,1e12)!==null
  ? new Intl.NumberFormat("en-US",{maximumFractionDigits:6}).format(decision.price!) : null;
 const uncertainty=decision.consensusFresh&&decision.consensusState==="READY"
  ? (safeNumber(decision.disagreementScore)===null?"NOT_MEASURED":decision.disagreementScore!>=50?"HIGH":decision.disagreementScore!>=25?"MODERATE":"LOW"):"UNKNOWN";
 const observed=new Date(t).toISOString();
 const causes=(decision.reasonCodes??[]).filter(x=>/^[A-Z0-9_\-]{2,70}$/.test(x)).slice(0,3).join(", ");
 const trigger=decision.nextTrigger?.trim().slice(0,180);
 const scenarios=decision.state==="WAIT"||decision.state==="VETO"
  ? (ru?"Сценарий: сохранять режим наблюдения до нового подтверждённого состояния; повторная оценка возможна только после смены ограничений и свежих данных.":"Scenario: remain in observation until independently fresh evidence changes the gate; reassess constraints first.")
  : decision.state==="ENTER_LONG"||decision.state==="ENTER_SHORT"
    ? (ru?"Сценарий: это расчёт допуска, а не команда на сделку. Для реального решения нужны отдельные проверки исполнения, экспозиции, лимитов и ликвидности.":"Scenario: model admission is not an order. Execution, exposure, risk limits and liquidity require separate checks.")
    : (ru?"Сценарий: данных для направленного торгового действия нет. Дождаться новых подтверждённых наблюдений.":"Scenario: no supported directional trade follows from these facts. Await fresh corroboration.");
 const answer=ru
  ? `${decision.symbol} · VETO / ПРОВЕРЯЕМЫЙ ОБЗОР\nСостояние: ${status[0]}.\nДата оценки: ${observed} UTC.\nЦена: ${price??"нет независимо свежей цены"}${price?" (публичная проекция VETO, не аттестованная биржевая котировка)":""}.\nОценка модели: ${confidence===null?"неизвестно":confidence+"%"} (НЕ вероятность прибыли). Покрытие: ${coverage===null?"—":coverage+"%"}. Safety: ${safety===null?"—":safety+"/100"}. Разногласие моделей: ${uncertainty}.\nПричины: ${causes||"не опубликованы"}.\n${scenarios}\nЧто опровергнет текущий вывод: ${trigger||"новый свежий рыночный режим или изменение риска/источников"}.\nОграничение: это описание VETO, не персональный сигнал BUY/SELL и не доказанная доходность.`
  : `${decision.symbol} · VETO / EVIDENCE REVIEW\nStatus: ${status[1]}.\nEvaluation timestamp: ${observed} UTC.\nPrice: ${price??"no independently fresh price"}${price?" (VETO app projection, not independently attested exchange quote)":""}.\nModel confidence: ${confidence===null?"unknown":confidence+"%"} (NOT profit probability). Coverage: ${coverage===null?"—":coverage+"%"}. Safety: ${safety===null?"—":safety+"/100"}. Model disagreement: ${uncertainty}.\nReasons: ${causes||"not published"}.\n${scenarios}\nReassessment condition: ${trigger||"new fresh market regime or changes in source/risk"}.\nLimitation: descriptive VETO data only, not personalized BUY/SELL or proof of returns.`;
 return{answer,sources:["VETO Decision Radar","Market Safety","Trade Admission"],confidence:"MEDIUM" as const};
}
export function reviewVetoDataHealth(health:SystemObservation|undefined,locale:string,now=Date.now()){
 const ru=locale==="ru";
 if(!health||health.readTransport!=="LIVE")
   return{answer:ru?"Диагностика: публичная модель состояния источников VETO недоступна. Это не доказывает, что биржевой сбор остановлен. Нет подтверждённого набора свежих метрик; проверь PostgREST, рабочий процесс и повтори запрос.":"Diagnostics: VETO public data-health model is unreachable. This does not prove the exchange collector stopped. Fresh aggregate metrics are not verified; inspect PostgREST, worker heartbeat and retry.",sources:["VETO Data Health — unreachable"],confidence:"LIMITED" as const};
 const aged=health.lastProjectionAt===null||!Number.isFinite(health.lastProjectionAt)
  ||health.lastProjectionAt>now+1000||now-health.lastProjectionAt>15_000;
 const failures=health.degradedDatasets.slice(0,8);
 const worker=health.runtimeStatus==="LIVE"?"LIVE":health.runtimeStatus==="OFFLINE"?"OFFLINE":"UNVERIFIED";
 const updated=health.lastProjectionAt===null?"—":new Date(health.lastProjectionAt).toISOString();
 return{
  answer:ru
   ? `VETO / ДИАГНОСТИКА ИСТОЧНИКОВ\nСтатус публикации: ${aged?"УСТАРЕЛА":"свежая"}, обновление: ${updated} UTC.\nИсточники LIVE: ${aged?"не подтверждено":health.effectiveLive??"—"} / ${health.totalRows??"—"}.\nНаборы с ограничениями: ${failures.length?failures.join(", "):"не зафиксированы в доступном срезе"}.\nФоновый процесс: ${worker} (${health.runtimeReason}).\n${aged?"Любые ранее сохранённые метки LIVE устарели и не подтверждают текущую работу.": "Даже свежая публикация не доказывает независимую актуальность каждого биржевого тика."}\nПервое действие: проверка времени исходного события, worker heartbeat и REST 500/57014. Это диагностика, не торговый сигнал.`
   : `VETO / SOURCE DIAGNOSTICS\nProjection: ${aged?"STALE":"fresh"}; published: ${updated} UTC.\nLIVE source rows: ${aged?"unverified":health.effectiveLive??"—"} / ${health.totalRows??"—"}.\nDegraded datasets: ${failures.length?failures.join(", "):"none in available snapshot"}.\nWorker heartbeat: ${worker} (${health.runtimeReason}).\n${aged?"Recorded LIVE labels are historical, not proof of current streaming.":"A fresh projection still does not independently verify each upstream exchange tick."}\nNext: inspect source event times, heartbeat and REST 500/57014. Diagnostics, not a trading signal.`,
  sources:["VETO Data Health","VETO Worker Heartbeat"],confidence:aged?"LIMITED" as const:"MEDIUM" as const,
 };
}
