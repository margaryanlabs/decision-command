// Existing public research memory, not private owner Decision Memory.
const labels={
 ACTIVE_RECORDED:["Recorded active hypothesis","Записанная активная гипотеза"],
 CONFIRMED_CONDITION:["Condition met","Условие выполнено"],
 INVALIDATED_CONDITION:["Invalidated by condition","Отменена по условию"],
 EXPIRED_UNRESOLVED:["Expired without confirmation","Истекла без подтверждения"],
 INCONCLUSIVE_GAP:["Outcome unknown · observation gap or late publication","Исход неизвестен · разрыв наблюдений или поздняя публикация"],
 NO_DIRECTION:["No directional hypothesis","Нет направленной гипотезы"]
};
export function FinancialCheckpoint({view,ru,archived}){
 const t=(en,r)=>ru?r:en,fmt=v=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:10}).format(v),date=v=>new Date(v).toISOString();
 return <section className="vai-research-card" data-financial-memory="checkpoint-only">
  <div className="vai-overview-head"><h3>Financial Memory</h3><span className="vai-wait-label">WAIT</span></div>
  <small>{view.symbol} · Binance.US Spot · 1h</small>
  <p>{t("Market research checkpoint · not personal Decision Memory.","Снимок рыночного исследования · не личная память решений.")}</p>
  <small>{archived||view.historical?t("Historical checkpoint, not refreshed","Исторический снимок, без обновления"):t("Recorded checkpoint","Записанный снимок")} · {date(view.observed)}</small>
  <div className="vai-research-grid"><div><small>{t("Recorded active","Активные в снимке")}</small><strong>{view.active}</strong></div><div><small>{t("Resolved at this observation","Завершены в этом наблюдении")}</small><strong>{view.resolved}</strong></div><div><small>{t("Missing hours","Пропущено часов")}</small><strong>{view.gaps}</strong></div></div>
  <details><summary>{t("Hypothesis lifecycle and evidence","Жизненный цикл гипотез и доказательства")}</summary>
   {view.rows.map(row=><article key={row.id} className="evidence-receipt"><strong>{row.direction} · {labels[row.status][ru?1:0]}</strong><small>{t("Origin","Основание")}: {date(row.origin)}</small><small>{t("Horizon","Горизонт")}: {date(row.expires)}</small>
    {row.status==="ACTIVE_RECORDED"?<><div className="vai-level-row"><span>{t("Confirmation","Подтверждение")}</span><strong>{row.direction==="UP"?">":"<"} {fmt(row.confirmation)} USDT</strong></div><div className="vai-level-row"><span>{t("Invalidation","Отмена")}</span><strong>{row.direction==="UP"?"<":">"} {fmt(row.invalidation)} USDT</strong></div></>:<p>{t("Evaluation","Проверка")}: {date(row.evaluated)} · {fmt(row.observedClose)} USDT</p>}
    <details><summary>{t("Receipt identities","Идентификаторы записей")}</summary><small>{t("Directional hypothesis ID (not Hypothesis Book ID)","ID направленной гипотезы (не ID книги гипотез)")}</small><code style={{overflowWrap:"anywhere"}}>{row.id}</code><small>{t("Origin evidence","Исходное доказательство")}</small><code style={{overflowWrap:"anywhere"}}>{row.originEvidence}</code>{row.evaluationEvidence&&<><small>{t("Evaluation evidence","Проверочное доказательство")}</small><code style={{overflowWrap:"anywhere"}}>{row.evaluationEvidence}</code></>}</details>
   </article>)}
  </details>
  <details><summary>{t("Checkpoint provenance","Происхождение снимка")}</summary><small>{t("Coverage starts","Начало покрытия")}: {date(view.coverageStart)}</small><code style={{overflowWrap:"anywhere"}}>{view.evidenceId}</code>{view.previousEvidenceId&&<><small>{t("Previous checkpoint evidence","Доказательство предыдущего снимка")}</small><code style={{overflowWrap:"anywhere"}}>{view.previousEvidenceId}</code></>}</details>
  <p>{t("Only this checkpoint. Historical origins were not independently replayed. No forecast accuracy, model training, trading returns or execution authority established.","Только этот снимок. Исторические основания не пересчитаны независимо. Точность прогнозов, обучение модели, торговая доходность и полномочия исполнения не установлены.")}</p>
 </section>;
}
