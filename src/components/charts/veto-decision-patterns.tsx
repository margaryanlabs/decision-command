import {summarizeDecisionPatterns} from "@/domain/veto-pcc-decision-patterns";
const directions={bullish:["Рост","Bullish"],bearish:["Снижение","Bearish"],neutral:["Диапазон","Range"]} as const;
export function VetoDecisionPatterns({records,ru}:{records:unknown;ru:boolean}){
 const report=summarizeDecisionPatterns(records,Date.now());
 return <details className="pcc-decision-patterns" data-pcc-decision-patterns>
  <summary>{ru?"Повторяющиеся исходы гипотез":"Recurring hypothesis outcomes"}</summary>
  <p>{ru?"До 20 личных серверных записей. Сравниваются только одинаковые активы, периоды и направления. Это описательная статистика, не независимые испытания.":"Up to 20 personal server receipts. Only identical assets, intervals and directions are compared. Descriptive counts, not independent trials."}</p>
  {!report?<p role="status">{ru?"Данные не прошли проверку; выводы скрыты.":"Data not verified; findings withheld."}</p>:<>
   <p>{ru?"Записей":"Receipts"}: {report.receipts} · {ru?"Групп с повторяющимися неблагоприятными условиями":"Groups with repeated adverse conditions"}: {report.repeated.length}</p>
   {report.groups.length===0?<p>{ru?"Пока нет записей.":"No receipts yet."}</p>:<div className="pcc-pattern-grid">{report.groups.map(g=><article key={g.symbol+":"+g.interval+":"+g.direction}>
     <strong>{g.symbol} · {g.interval} · {directions[g.direction][ru?0:1]}</strong>
     <p>{ru?"Оценено / ожидают / недостаточно данных":"Assessed / pending / censored"}: {g.assessed} / {g.pending} / {g.censored}</p>
     {g.direction==="neutral"?<p>{ru?"Диапазон сохранён / нарушен":"Range held / broken"}: {g.rangeHeld} / {g.rangeBroken}</p>:<p>{ru?"Сработало / отмена до / отмена после / не сработало":"Triggered / invalidated first / invalidated after / not triggered"}: {g.triggerObserved} / {g.invalidatedFirst} / {g.triggerThenInvalidated} / {g.noTrigger}</p>}
     {report.repeated.includes(g)&&<p>{ru?"Повторение: минимум два одинаковых неблагоприятных исхода среди минимум трёх оценённых записей. Стоит проверить условия в паспортах.":"Repeat: at least two matching adverse outcomes among at least three assessed receipts. Review conditions in their passports."}</p>}
     {g.assessed<3&&<small>{ru?"Мало оценённых записей для отметки повторения.":"Too few assessed receipts for a repeat flag."}</small>}
   </article>)}</div>}
  </>}
  <p>{ru?"Поведение трейдера не оценено: этот архив не подтверждает входы, выходы, изменения размера, стопов или мотивы. Виртуальные исполнения ботов не считаются действиями человека.":"Trader behavior not evaluated: this archive does not establish entries, exits, size changes, stops or motives. Automated paper fills are not human actions."}</p>
 </details>;
}
