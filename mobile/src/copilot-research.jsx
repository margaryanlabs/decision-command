import React from "react";
import {copilotResearchView} from "./copilot-research-view.mjs";
import {financialAnswerReadout} from "./financial-answer-readout.mjs";
import {readScenario} from "./shared/veto-ai-research-visuals.ts";
import {canonicalHypothesis} from "./canonical-hypothesis.mjs";
import {projectFinancialCheckpoint} from "./financial-checkpoint.mjs";
import {FinancialReceipt} from "./financial-receipt.jsx";
import {FinancialCheckpoint} from "./financial-checkpoint.jsx";
const validators={financial:financialAnswerReadout,scenario:readScenario,book:canonicalHypothesis,checkpoint:projectFinancialCheckpoint};
export function CopilotResearch({scope,mode,market,reference,epoch,authorized,ru}){
 const v=copilotResearchView({scope,mode,market,reference,epoch,authorized,now:Date.now()},validators);
 if(!v)return null;
 const t=(en,r)=>ru?r:en,fmt=n=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:10}).format(n);
 return <section className="copilot-research" aria-label={t("Separate AI research","Отдельное исследование AI")}>
 <strong>{t("Separate AI research","Отдельное исследование AI")} · WAIT</strong><small>{v.asset} · Binance.US Spot · 1h</small><small>{t("Not evidence of Hyperliquid chart or an independent comparison.","Не доказательство графика Hyperliquid или независимого сравнения.")}</small>
 <FinancialReceipt reference={v.reference} asset={v.asset} reply={v.reply} ru={ru}/>
 <details><summary>Hypothesis Book · {v.book?t("Recorded","Записана"):t("Unavailable","Недоступна")}</summary>{v.book?<><p>UP_FIRST · {t("Close above","Закрытие выше")} {fmt(v.book.high)} USDT</p><p>DOWN_FIRST · {t("Close below","Закрытие ниже")} {fmt(v.book.low)} USDT</p><p>NO_EXIT · {t("All 24 closes inside inclusive range","Все 24 закрытия внутри диапазона включительно")}</p><small>{t("Expires","Истекает")}: {new Date(v.book.expires).toISOString()}</small><small>{t("Unproven scenarios · outcome not retrieved · no monitoring enabled","Недоказанные сценарии · исход не получен · наблюдение не запущено")}</small></>:<small>{t("No validated canonical book in this receipt.","В записи нет проверенной канонической книги.")}</small>}</details>
 <details><summary>Risk Guardian · {v.risk==="NOT_EVALUATED"?t("Not evaluated","Не оценён"):t("Unavailable","Недоступен")}</summary><small>{t("No risk authorization, execution permission or validated trading edge. The server challenge reports WAIT; no independent risk evaluation is supplied here.","Нет допуска по риску, разрешения на исполнение или доказанного торгового преимущества. Серверная проверка возвращает WAIT; независимая оценка риска здесь не предоставлена.")}</small></details>
 {v.checkpoint?<FinancialCheckpoint view={v.checkpoint} ru={ru} archived={false}/>:<small>{t("Financial Memory checkpoint unavailable in this receipt.","Снимок Financial Memory недоступен в этой записи.")}</small>}
 </section>;
}
