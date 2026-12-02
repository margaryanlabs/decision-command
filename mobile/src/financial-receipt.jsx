import React from "react";
export function FinancialReceipt({reference,ru}){
 if(!reference)return null;
 const t=(en,r)=>ru?r:en,o=reference.context.observation;
 return <div className="research-coverage" data-veto-v3-financial-reference>
  <strong>{t("Financial evidence context","Контекст финансовых доказательств")}</strong>
  <small>Binance.US Spot · 1H · {t("Closed observation","Закрытое наблюдение")}</small>
  <small>{t("Observation: ","Наблюдение: ")}{new Date(o.observedMs).toISOString()}</small>
  <small>{t("Available: ","Доступно: ")}{new Date(o.availableMs).toISOString()}</small>
  <small>{t("Received: ","Получено: ")}{new Date(reference.receivedMs).toISOString()}</small>
  <small>{t("Server-reported receipt at response time. Not live price or independently verified source.","Запись сервера на момент ответа. Не текущая цена и не независимая проверка источника.")}</small>
  <details><summary>{t("Receipt ID","ID записи")}</summary><code>{o.evidenceId}</code></details>
 </div>;
}
