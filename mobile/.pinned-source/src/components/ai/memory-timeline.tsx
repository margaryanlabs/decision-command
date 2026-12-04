import {decodeMemoryCheckpoint} from "@/domain/veto-ai-memory-checkpoint";
import {type Asset,type Reply} from "@/domain/veto-ai-dialogue";
const labels:Record<string,[string,string]>={ACTIVE:["Open hypothesis","Открытая гипотеза"],CONFIRMED_CONDITION:["Condition met","Условие подтверждено"],INVALIDATED_CONDITION:["Invalidated","Условие отмены выполнено"],EXPIRED_UNRESOLVED:["Expired unresolved","Истекла без результата"],INCONCLUSIVE_GAP:["Inconclusive / gap","Неопределённость / пропуск"],NO_DIRECTION:["No direction","Нет направления"]};
export function MemoryTimeline({reply,asset,ru,archived}:{reply:Reply;asset:Asset;ru:boolean;archived:boolean}){
 const m=decodeMemoryCheckpoint(reply.evidence.find(e=>e.tool==="memory")?.payload,asset);
 if(!m)return null;
 const tr=(en:string,r:string)=>ru?r:en,fmt=(v:number)=>new Intl.NumberFormat(ru?"ru":"en",{maximumSignificantDigits:7}).format(v),date=(v:number)=>new Date(v).toISOString().slice(0,16).replace("T"," ")+" UTC";
 return <section className="vai-research-card vai-memory"><h3>Financial Memory · {asset}</h3>
  <small>{archived||m.stale?tr("Historical checkpoint","Исторический снимок памяти"):tr("Observed checkpoint","Снимок памяти")} · {date(m.observedMs)}</small>
  <div className="vai-research-grid"><div><small>{tr("Open","Открытые")}</small><strong>{m.activeCount}</strong></div><div><small>{tr("Resolved at this observation","Завершено в этом наблюдении")}</small><strong>{m.resolvedCount}</strong></div><div><small>{tr("Missing hours since previous observation","Пропуски часов с предыдущего наблюдения")}</small><strong>{m.missingHours}</strong></div><div><small>{tr("Coverage start","Начало покрытия")}</small><strong>{date(m.coverageStart)}</strong></div></div>
  <details><summary>{tr("Hypothesis timeline in this checkpoint","Хронология гипотез в этом снимке")} · {m.entries.length}</summary>
   {m.entries.map(e=><article className="vai-memory-event" key={e.id}><small>{date(e.originMs)} · {e.direction}</small><strong>{labels[e.status]?.[ru?1:0]}</strong>
    {e.confirmation!==null&&e.invalidation!==null&&<small>{tr("Confirmation","Подтверждение")}: {e.direction==="UP"?">":"<"} {fmt(e.confirmation)} USDT · {tr("Invalidation","Отмена")}: {e.direction==="UP"?"<":">"} {fmt(e.invalidation)} USDT</small>}
    {e.returnPct!==null&&<small>{tr("Observed price change, not strategy P&L","Изменение цены, не прибыль стратегии")}: {fmt(e.returnPct)}%</small>}
    <small>{tr("Expires","Истечение")}: {date(e.expiresMs)}</small>
    <details><summary>{tr("Origin evidence ID","ID исходного наблюдения")}</summary><code>{e.originEvidence}</code></details></article>)}
  </details>
  <small>{tr("Checkpoint only: older origins have not been independently replayed here. Counts are not cumulative model accuracy.","Только снимок памяти: старые источники здесь независимо не перепроверены. Числа не являются накопленной точностью модели.")}</small>
  <details><summary>{tr("Checkpoint evidence","Доказательство снимка")}</summary><code>{m.evidenceId}</code>{m.previousEvidence&&<p><small>{tr("Previous checkpoint","Предыдущий снимок")}: <code>{m.previousEvidence}</code></small></p>}</details>
 </section>;
}
