import React from "react";
import {financialAnswerReadout,formatFinancialNumber} from "./financial-answer-readout.mjs";
export function FinancialReceipt({reference,asset,reply,ru}){
 const a=financialAnswerReadout(reference,asset,reply);
 if(!a)return null;
 const t=(en,r)=>ru?r:en,fmt=(v,p=false)=>formatFinancialNumber(v,ru,p);
 return <section className="financial-answer-card" data-veto-v3-financial-reference aria-label={t("Financial observation","Финансовое наблюдение")}>
  <header><div><strong>{a.asset} · {t("Market facts","Рыночные факты")}</strong><small>{a.source} · 1H · {t("Closed bar","Закрытая свеча")}</small></div><span className="financial-answer-state">WAIT</span></header>
  <dl className="financial-answer-metrics"><div><dt>{t("Close","Закрытие")} · USDT</dt><dd>{fmt(a.close)}</dd></div><div><dt>{t("Return 1h","Доходность 1ч")}</dt><dd>{fmt(a.return1h,true)}</dd></div><div><dt>{t("Return 24h","Доходность 24ч")}</dt><dd>{fmt(a.return24h,true)}</dd></div></dl>
  <small>{t("At response time · not a live quote","На момент ответа · не текущая котировка")} · {new Date(a.observedMs).toISOString()}</small>
  <details><summary>{t("Source & limitations","Источник и ограничения")}</summary><div className="financial-answer-details"><small>{t("Available: ","Доступно: ")}{new Date(a.availableMs).toISOString()}</small><small>{t("Received: ","Получено: ")}{new Date(a.receivedMs).toISOString()}</small><small>{t("Server-reported receipt, not independent source verification. No forecast, validated edge or execution authority.","Запись сервера, не независимая проверка источника. Без прогноза, доказанного преимущества и полномочий исполнения.")}</small><small>{t("Receipt ID","ID записи")}</small><code>{a.receiptId}</code></div></details>
 </section>;
}
