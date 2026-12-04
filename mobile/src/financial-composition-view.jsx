import React from "react";
import {decodeFinancialComposition} from "./financial-composition-readout.mjs";
import {formatFinancialNumber} from "./financial-answer-readout.mjs";
const names={
 COMPANY_FUNDAMENTALS:["Company fundamentals","Финансовая отчётность"],EARNINGS:["Earnings","Квартальные результаты"],COMMODITY_RESEARCH:["Commodities","Сырьевые активы"],FX_RESEARCH:["FX reference","Справочный курс"],TREASURY_CURVE:["Treasury curve","Кривая доходности"],
 REVENUE:["Revenue","Выручка"],NET_INCOME:["Net income","Чистая прибыль"],FREE_CASH_FLOW:["Free cash flow","Свободный денежный поток"],DILUTED_EPS:["Diluted EPS","Разводнённая EPS"],REVENUE_YOY:["Revenue YoY","Выручка г/г"],SPOT:["Reference spot","Справочная спот-цена"],RANGE:["Range","Диапазон"],RATE:["Rate","Курс"],RETURN:["Return","Доходность"],PAR_YIELD:["Par yield","Доходность"],SPREAD_2S10S:["10Y − 2Y","10Л − 2Л"],
 ANNUAL:["Annual","Год"],QUARTER:["Quarter","Квартал"],LATEST:["Latest observation","Последнее наблюдение"],YEAR_OVER_YEAR:["Year over year","Год к году"],"1_OBSERVATION_RETURN":["1 observation","1 наблюдение"],"20_OBSERVATION_RETURN":["20 observations","20 наблюдений"],"21_OBSERVATION_RANGE":["21 observation","21 наблюдение"],
 CONSENSUS:["Consensus","Консенсус"],VALUATION:["Valuation","Оценка"],EXECUTABLE_QUOTE:["Executable quote","Торговая котировка"],FUTURES_CURVE:["Futures curve","Фьючерсная кривая"],INVENTORY:["Inventory","Запасы"],PRODUCTION:["Production","Производство"],CONSUMPTION:["Consumption","Потребление"],BOND_PRICE:["Bond price","Цена облигации"],ZERO_COUPON_CURVE:["Zero-coupon curve","Бескупонная кривая"]
};
// Dormant presentation component: host must supply an authorized server response
// and the original canonical requested scopes; no transport or access grant.
export function FinancialCompositionView({raw,requested,receivedMs,ru}){
 const a=decodeFinancialComposition(raw,requested,receivedMs),t=(en,r)=>ru?r:en,label=k=>names[k]?.[ru?1:0]??k;
 if(!a)return <p role="status">{t("Financial response unavailable or invalid.","Финансовый ответ недоступен или не прошёл проверку.")}</p>;
 const scopeTitle=s=>[s.symbol,label(s.task)].filter(Boolean).join(" · ");
 return <section className="research-coverage" aria-label={t("Financial research","Финансовое исследование")}>
  <strong>{a.sections.length}/{requested.length} · {a.state==="DESCRIPTIVE_ONLY"?t("Descriptive observations","Финансовые наблюдения"):a.state==="PARTIAL"?t("Partial coverage","Частичный охват"):t("Unavailable","Недоступно")}</strong>
  <small>{t("Independent observation dates. Not synchronized, not live quotes, no forecast or trade authority.","Разные даты наблюдений. Не синхронные данные, не текущие котировки, без прогноза и права исполнения.")}</small>
  {a.sections.map(s=><section className="financial-answer-card" key={s.task+":"+s.instrumentId}><header><div><strong>{scopeTitle(s)}</strong><small>{s.evidence.source} · {s.evidence.period.kind==="FILING"?s.evidence.period.start+" — "+s.evidence.period.end:s.evidence.period.date}</small></div></header>
   <dl className="financial-answer-metrics">{s.facts.map(f=><div key={f.metric+":"+f.window}><dt>{label(f.metric)} · {label(f.window)}</dt><dd>{formatFinancialNumber(f.value,ru,f.unit==="PERCENT")}{f.unit==="PERCENT"?"":" "+(f.unit==="BASIS_POINTS"?t("bp","б.п."):f.unit==="FRACTION"?t("fraction","доля"):f.unit.replace("_PER_","/"))}</dd></div>)}</dl>
   <details><summary>{t("Source & limitations","Источник и ограничения")}</summary><div className="financial-answer-details"><small>{t("Capture: ","Получено: ")}{new Date(s.evidence.captureMs).toISOString()}</small>{s.evidence.period.kind==="FILING"&&<small>{t("Filed: ","Подано: ")}{s.evidence.period.filed} · {s.evidence.period.accession}</small>}<a href={s.evidence.sourceUrl} target="_blank" rel="noopener noreferrer">{t("Official source","Официальный источник")}</a><small>{t("Server-reported receipt; raw archive not persisted.","Запись сервера; исходный архив не сохранён.")}</small><code>{s.evidence.receiptId}</code><small>{t("Missing: ","Недоступно: ")}{s.missing.map(label).join(" · ")}</small></div></details></section>)}
  {a.unavailable.map(s=><div key={s.task+":"+s.instrumentId} className="evidence-receipt"><strong>{scopeTitle(s)}</strong><small>{t("No admitted evidence","Нет допущенных доказательств")}</small></div>)}
  {!!a.conflictingReceipts.length&&<small role="status">{t("Conflicting receipt IDs excluded: ","Исключены конфликтующие записи: ")}{a.conflictingReceipts.length}</small>}
 </section>;
}
