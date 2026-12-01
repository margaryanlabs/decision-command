import React,{useState} from "react";
import {projectDecisionReview} from "./decision-review.mjs";
import {FinancialReceipt} from "./financial-receipt.jsx";
import {ResearchVisuals} from "./research-visuals.tsx";
export function DecisionReview({market,epoch,ru,onAi,onMemory}){
 const t=(en,r)=>ru?r:en;
 const [symbol,setSymbol]=useState(market?.symbol??"BTCUSDT");
 const review=projectDecisionReview(market,symbol,epoch);
 return <section className="pcc-section" aria-label={t("Decision intelligence","Интеллект решений")}>
 <div className="workspace-bar"><h2>{t("Decision intelligence","Интеллект решений")}</h2><span className="vai-wait-label">WAIT</span></div>
 <p className="privacy-note">{t("Review the existing AI evidence from this session. No new model calls, independent Council run, or trading permission.","Разбор существующих доказательств AI этой сессии. Без новых вызовов моделей, независимого заседания Совета или разрешения торговли.")}</p>
 <div className="market-tabs" role="group" aria-label={t("Research instrument","Инструмент исследования")}>{["BTCUSDT","ETHUSDT","SOLUSDT"].map(s=><button type="button" key={s} aria-pressed={symbol===s} onClick={()=>setSymbol(s)}>{s.replace("USDT","")}</button>)}</div>
 {review?<><FinancialReceipt reference={review.reference} ru={ru}/><div className="pcc-metrics">{[[t("Market regime","Режим рынка"),review.regime?t("Recorded","Записан"):t("Unavailable","Недоступен")],[t("Hypothesis","Гипотеза"),review.scenario?t("Unproven","Не доказана"):t("Unavailable","Недоступна")],[t("Contradictions","Противоречия"),review.reasoning?review.reasoning.conflicts.length:t("Unavailable","Недоступны")],[t("Directional sources","Источники направления"),1]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div><ResearchVisuals reply={review.reply} asset={symbol} ru={ru} archived={false}/></>:<p role="status">{t("No admitted session evidence for this instrument. Archived dialogue is not promoted.","Для инструмента нет допущенных доказательств сессии. Архивные диалоги не повышаются до текущих.")}</p>}
 <div className="chart-evidence"><strong>Research Council</strong><p>{t("Independent Council not run","Независимый Совет не запускался")}</p><small>{t("Operator archive and model execution remain closed until an approved mobile API and account isolation are verified.","Архив оператора и запуск моделей закрыты до допуска мобильного API и проверки изоляции аккаунтов.")}</small></div>
 <button type="button" className="eye-watch" onClick={()=>onAi(symbol)}>{t("Research in VETO AI","Исследовать в VETO AI")}</button><button type="button" className="eye-watch" onClick={onMemory}>{t("Open Decision Memory","Открыть память решений")}</button>
 </section>;
}
