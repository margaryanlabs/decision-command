import {useState} from "react";
import {decodeMemoryCheckpoint,memoryOutcomeCounts,memoryEntries,readAdaptiveReview,MEMORY_FILTERS,type MemoryFilter,type ReviewAction} from "@/domain/veto-ai-memory-checkpoint";
import {type Asset,type Reply} from "@/domain/veto-ai-dialogue";
const labels:Record<MemoryFilter,[string,string]>={ALL:["All","Все"],ACTIVE:["Open hypothesis","Открытая гипотеза"],CONFIRMED_CONDITION:["Condition met","Условие выполнено"],INVALIDATED_CONDITION:["Invalidated","Условие отмены выполнено"],EXPIRED_UNRESOLVED:["Expired unresolved","Истекла без подтверждения"],INCONCLUSIVE_GAP:["Inconclusive / gap","Неопределённость / пропуск"],NO_DIRECTION:["No direction","Нет направления"]};
const actionLabels:Record<ReviewAction,[string,string]>={
 RESTORE_OBSERVATION_COVERAGE:["Restore observation coverage; unknown outcomes are not forecast errors.","Восстановить покрытие наблюдений. Неизвестные исходы не считать ошибками прогноза."],
 REVIEW_INVALIDATED_HYPOTHESES:["Review invalidated hypotheses against both receipts; cause is not established.","Сопоставить отменённые гипотезы с исходными и проверочными доказательствами. Причина не установлена."],
 REVIEW_UNRESOLVED_HORIZON:["Review conditions and horizon; do not tune on one checkpoint.","Проверить условия и горизонт. Не менять параметры по одному снимку."],
 REVIEW_CONFIRMATIONS_WITH_CONTROLS:["Compare met conditions with a control sample; no edge proven.","Сопоставить выполненные условия с контрольной выборкой. Преимущество не доказано."],
 AWAIT_NEXT_VERIFIED_CLOSE:["Reassess at the next verified close.","Пересмотреть после следующего проверенного закрытия."]
};
const explanations:Record<MemoryFilter,[string,string]>={
 ALL:["",""],ACTIVE:["Conditions remain unresolved at this checkpoint.","Условия пока не разрешены на этом снимке."],
 CONFIRMED_CONDITION:["The recorded condition was met; predictive skill is not established.","Зафиксированное условие выполнено. Навык прогнозирования не доказан."],
 INVALIDATED_CONDITION:["The invalidation condition was met; causal explanation is not established.","Выполнено условие отмены. Причина не установлена."],
 EXPIRED_UNRESOLVED:["The horizon expired without confirmation.","Горизонт истёк без подтверждения."],
 INCONCLUSIVE_GAP:["Outcome unknown because of a gap or late publication.","Исход неизвестен из-за разрыва наблюдений или поздней публикации."],
 NO_DIRECTION:["No directional hypothesis was recorded.","Направленная гипотеза отсутствовала."]
};
export function MemoryTimeline({reply,asset,ru,archived}:{reply:Reply;asset:Asset;ru:boolean;archived:boolean}){
 const [filter,setFilter]=useState<MemoryFilter>("ALL");
 const payload=reply.evidence.find(e=>e.tool==="memory")?.payload;
 const m=decodeMemoryCheckpoint(payload,asset);
 if(!m)return null;
 const tr=(en:string,r:string)=>ru?r:en,loc=ru?1:0,fmt=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:7}).format(v),date=(v:number)=>new Date(v).toISOString().slice(0,16).replace("T"," ")+" UTC";
 const counts=memoryOutcomeCounts(m),entries=memoryEntries(m,filter),review=readAdaptiveReview(payload?.["adaptive_review"],m);
 const direction=(d:string)=>d==="UP"?tr("Up","Рост"):d==="DOWN"?tr("Down","Снижение"):tr("Flat","Без направления");
 return <section className="vai-research-card vai-memory"><div className="vai-overview-head"><h3>Financial Memory · {asset}</h3><span className="vai-wait-label">{tr("SNAPSHOT","СНИМОК")}</span></div>
  <small>{archived||m.stale?tr("Historical checkpoint","Исторический снимок памяти"):tr("Observed checkpoint","Снимок памяти")} · {date(m.observedMs)}</small>
  <div className="vai-research-grid"><div><small>{tr("Open","Открытые")}</small><strong>{m.activeCount}</strong></div><div><small>{tr("Resolved at this observation","Завершено в этом наблюдении")}</small><strong>{m.resolvedCount}</strong></div><div><small>{tr("Missing hours since previous observation","Пропуски часов с предыдущего наблюдения")}</small><strong>{m.missingHours}</strong></div><div><small>{tr("Coverage start","Начало покрытия")}</small><strong>{date(m.coverageStart)}</strong></div></div>
  <div className="vai-memory-filters" role="group" aria-label={tr("Filter checkpoint hypotheses","Фильтр гипотез снимка")}>{MEMORY_FILTERS.map(s=><button key={s} type="button" aria-pressed={filter===s} onClick={()=>setFilter(s)}>{labels[s][loc]} <span>{counts[s]}</span></button>)}</div>
  <details open key={filter}><summary>{tr("Hypothesis timeline in this checkpoint","Хронология гипотез в этом снимке")} · {entries.length}</summary>
   {entries.length===0&&<p>{tr("No entries for this outcome in this checkpoint.","В этом снимке нет записей с таким исходом.")}</p>}
   {entries.map(e=><article className="vai-memory-event" key={e.id}><small>{date(e.originMs)} · {direction(e.direction)}</small><strong>{labels[e.status][loc]}</strong><p>{explanations[e.status][loc]}</p>
    {e.confirmation!==null&&e.invalidation!==null&&<small>{tr("Confirmation","Подтверждение")}: {e.direction==="UP"?">":"<"} {fmt(e.confirmation)} USDT · {tr("Invalidation","Отмена")}: {e.direction==="UP"?"<":">"} {fmt(e.invalidation)} USDT</small>}
    {e.knownAt!==null&&<small>{tr("Known at","Известно на")} {date(e.knownAt)}</small>}
    {e.observedClose!==null&&<small>{tr("Evaluation close","Цена закрытия при проверке")}: {fmt(e.observedClose)} USDT · {date(m.observedMs)}</small>}
    {e.returnPct!==null&&<small>{tr("Observed price change, not strategy P&L","Изменение цены, не прибыль стратегии")}: {fmt(e.returnPct)}%</small>}
    <small>{tr("Expires","Истечение")}: {date(e.expiresMs)}</small>
    <details><summary>{tr("Evidence chain","Цепочка доказательств")}</summary><small>{tr("Origin","Основание")}</small><code>{e.originEvidence}</code>{e.status!=="ACTIVE"&&<><small>{tr("Evaluation","Проверка")}</small><code>{m.evidenceId}</code></>}</details></article>)}
  </details>
  {review&&<section className="vai-memory-review"><h4>{tr("Next research steps","Следующие шаги исследования")}</h4><small>{tr("Checkpoint-based review, not model training","Разбор снимка, не обучение модели")}</small><ol>{review.map(a=><li key={a}>{actionLabels[a][loc]}</li>)}</ol></section>}
  <small>{tr("Checkpoint only: older origins have not been independently replayed here. Counts are not cumulative model accuracy.","Только снимок памяти: старые источники здесь независимо не перепроверены. Числа не являются накопленной точностью модели.")}</small>
  <details><summary>{tr("Checkpoint evidence","Доказательство снимка")}</summary><code>{m.evidenceId}</code>{m.previousEvidence&&<p><small>{tr("Previous checkpoint","Предыдущий снимок")}: <code>{m.previousEvidence}</code></small></p>}</details>
 </section>;
}
