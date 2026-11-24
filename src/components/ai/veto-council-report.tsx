export type CouncilResult={evidence_coverage?:{status:"COMPLETE"|"PARTIAL"|"NONE";requested:number;observed:number;missing_ids:string[];geopolitics_status:string};archive_status?:"SAVED"|"NOT_CONFIGURED";geopolitics?:{status:string;headlines:{id:string;title:string;source:string;url:string;observedAt:string;clock:string}[]};status:string;run_id:string;evidence_hash:string;model:string;decision:"WAIT";observations:{id:string;status:string;source:string;period:string|null;retrievedAt?:string|null;value:number|null;unit:string|null;detail:string|null;sourceUrl:string|null}[];stages:{role:string;status:string;text:string|null}[]};

const roles=[
  ["analyst","Macro & Markets","Макроэкономика и рынки"],
  ["investment","Investment Research","Фундаментальный анализ"],
  ["equities","Equities & ETFs","Акции и ETF"],
  ["digital_assets","Digital Assets","Цифровые активы"],
  ["portfolio_risk","Portfolio Risk","Портфельный риск"],
  ["commodities","Commodities","Сырьевые рынки"],
  ["geopolitics","Geopolitical Intelligence","Геополитика"],
  ["challenger","Challenge & Verification","Проверка гипотез"],
  ["synthesizer","Synthesis","Итоговое исследование"],
] as const;
const metrics:Record<string,readonly [string,string]>={
  MACRO:["GDP growth","Рост ВВП"],RATES:["Treasury rate","Доходность казначейских облигаций"],FX:["Reference FX rate","Справочный валютный курс"],
  SEC_REVENUE:["Annual revenue","Годовая выручка"],SEC_OP_MARGIN:["Operating margin","Операционная маржа"],SEC_FCF_MARGIN:["Free cash flow margin","Маржа свободного денежного потока"],
  CRYPTO_CLOSE:["Daily spot close","Дневное закрытие спота"],CRYPTO_RETURN20:["20-day price return","Изменение за 20 дней"],CRYPTO_VOL20:["Daily return volatility","Дневная волатильность"],
  RISK_CORRELATION20:["Return correlation","Корреляция доходностей"],RISK_DRAWDOWN20:["Maximum drawdown","Максимальная просадка"],RISK_STRESS:["Stress scenario","Стресс-сценарий"],RISK_CONCENTRATION:["Largest initial weight","Максимальный начальный вес"],
  ENERGY_SPOT:["Energy reference price","Справочная цена сырья"],ENERGY_RETURN20:["20-observation return","Изменение за 20 наблюдений"],ENERGY_RANGE20:["Price range","Диапазон цен"],
  EQUITY_CLOSE:["Split-adjusted close","Закрытие с учётом сплитов"],EQUITY_RETURN20:["20-observation price return","Изменение за 20 наблюдений"],EQUITY_DRAWDOWN20:["Maximum price drawdown","Максимальная просадка цены"],
};
const tr=(ru:boolean,en:string,russian:string)=>ru?russian:en;
function statusLabel(status:string,ru:boolean){
  switch(status){
    case "COMPLETED":return tr(ru,"Completed","Завершено");
    case "INCOMPLETE":return tr(ru,"Partial research","Неполное исследование");
    case "OBSERVED":return tr(ru,"Observed","Получено");
    case "UNAVAILABLE":return tr(ru,"Unavailable","Недоступно");
    case "BLOCKED":return tr(ru,"Not completed","Не завершено");
    case "EMPTY":return tr(ru,"No matching headlines","Нет подходящих заголовков");
    default:return tr(ru,"Not run","Не запущен");
  }
}
function statusTone(status:string){return status==="COMPLETED"||status==="OBSERVED"?"complete":status==="UNAVAILABLE"||status==="BLOCKED"?"limited":"neutral";}
export function CouncilPipeline({ru,result}:{ru:boolean;result:CouncilResult|null}){
  const byRole=new Map(result?.stages.map(stage=>[stage.role,stage])??[]);
  const done=result?.stages.filter(stage=>stage.status==="COMPLETED").length??0;
  return <section className="vrc-pipeline" aria-label={tr(ru,"Research architecture","Архитектура исследования")}>
    <div className="vrc-section-head"><h3>{tr(ru,"Research network","Сеть исследовательских агентов")}</h3><span>{result?done+" / "+result.stages.length+" "+tr(ru,"completed","завершено"):tr(ru,"9 roles · evidence first","9 ролей · сначала данные")}</span></div>
    <ol className="vrc-agents">
      {roles.map(([id,en,rus],index)=>{
        const stage=byRole.get(id);
        return <li key={id} data-tone={stage?statusTone(stage.status):"neutral"}>
          <span className="vrc-node-number">{String(index+1).padStart(2,"0")}</span>
          <div><strong>{ru?rus:en}</strong><small>{stage?statusLabel(stage.status,ru):result?tr(ru,"Not selected or no evidence","Не выбран или нет данных"):tr(ru,"Available role","Роль в системе")}</small></div>
        </li>;
      })}
    </ol>
  </section>;
}

export function CouncilReport({ru,result}:{ru:boolean;result:CouncilResult}){
  const synthesis=result.stages.find(stage=>stage.role==="synthesizer");
  const observed=result.observations.filter(o=>o.status==="OBSERVED"&&o.value!==null&&Number.isFinite(o.value)).length;
  const geoStatus=result.geopolitics?.status??"NOT_REQUESTED";
  const coverage=result.evidence_coverage?.status??(observed===0&&geoStatus!=="OBSERVED"?"NONE":observed<result.observations.length||geoStatus==="EMPTY"||geoStatus==="UNAVAILABLE"?"PARTIAL":"COMPLETE");
  const formatter=new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumFractionDigits:4});
  return <div className="vrc-report" aria-label={tr(ru,"Research report","Исследовательский отчёт")}>
    <section className="vrc-summary">
      <div className="vrc-section-head"><div><small className="vrc-kicker">VETO / RESEARCH BRIEF</small><h3>{tr(ru,"Research synthesis","Итоговое исследование")}</h3></div><span className="vrc-state" data-tone={statusTone(result.status)}>{result.status==="COMPLETED"?tr(ru,"Agent execution complete","Работа агентов завершена"):statusLabel(result.status,ru)}</span></div>
      <div className="vrc-kpis">
        <div><small>{tr(ru,"Evidence received","Полученные данные")}</small><strong>{observed}<span> / {result.observations.length}</span></strong></div>
        <div><small>{tr(ru,"Research decision","Решение исследования")}</small><strong>WAIT</strong></div>
        <div><small>Decision Memory</small><strong className="vrc-kpi-text">{result.archive_status==="SAVED"?tr(ru,"Saved","Сохранено"):tr(ru,"Not saved","Не сохранено")}</strong></div>
      </div>
      <p className="vrc-note">{coverage==="COMPLETE"?tr(ru,"All requested observation fields received. This does not establish causality or validate a trading strategy.","Все запрошенные поля данных получены. Это не подтверждает причинность или торговую стратегию."):coverage==="NONE"?tr(ru,"No requested evidence received.","Запрошенные данные не получены."):tr(ru,"Partial evidence coverage. Some requested observations or headlines are unavailable; conclusions must remain limited.","Неполное покрытие данных. Часть запрошенных наблюдений или заголовков недоступна; выводы ограничены.")}</p>
      <p className="vrc-synthesis">{synthesis?.text??tr(ru,"A completed synthesis is not available. Review the individual assessments and evidence below.","Итоговый анализ недоступен. Изучите отдельные оценки и источники ниже.")}</p>
    </section>
    <section className="vrc-evidence">
      <div className="vrc-section-head"><h3>{tr(ru,"Evidence ledger","Реестр доказательств")}</h3><span>{observed} / {result.observations.length}</span></div>
      <div className="vrc-metrics">{result.observations.map(o=>{
        const name=metrics[o.id];
        const available=o.status==="OBSERVED"&&o.value!==null&&Number.isFinite(o.value);
        return <article key={o.id}>
          <div className="vrc-metric-head"><h4>{name?(ru?name[1]:name[0]):o.id}</h4><span data-tone={statusTone(o.status)}>{statusLabel(o.status,ru)}</span></div>
          <strong className="vrc-value">{available?(o.value!==0&&Math.abs(o.value!)<0.0001?new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumSignificantDigits:5}).format(o.value!):formatter.format(o.value!)):"—"}</strong>
          <span className="vrc-unit">{available?o.unit:""}</span>
          <div className="vrc-source"><span>{o.source}{o.period?" · "+o.period:""}</span>{o.detail&&<span>{o.detail}</span>}{available&&o.retrievedAt&&<span>{tr(ru,"Retrieved UTC","Получено UTC")}: {o.retrievedAt}</span>}{o.sourceUrl&&<a href={o.sourceUrl} target="_blank" rel="noopener noreferrer">{tr(ru,"Source ↗","Источник ↗")}</a>}</div>
        </article>;
      })}</div>
    </section>
    {result.geopolitics&&result.geopolitics.status!=="NOT_REQUESTED"&&<details className="vrc-fold">
      <summary>{tr(ru,"Geopolitical source records","Геополитические источники")} · {statusLabel(result.geopolitics.status,ru)}</summary>
      <p className="vrc-note">{tr(ru,"Headlines are unverified reports; indexing time is not event time.","Заголовки — сообщения, а не установленные факты; время индексации не равно времени события.")}</p>
      {result.geopolitics.headlines.map(h=><article className="vrc-headline" key={h.id}><a href={h.url} target="_blank" rel="noopener noreferrer">{h.title}</a><small>{h.source} · {h.observedAt} · {h.clock==="PUBLISHER_PUBLISHED"?tr(ru,"Publisher time","Время публикации"):tr(ru,"Index first seen","Время индексации")}</small></article>)}
    </details>}
    <section className="vrc-assessments">
      <div className="vrc-section-head"><h3>{tr(ru,"Independent assessments","Независимые оценки")}</h3></div>
      {result.stages.filter(s=>s.role!=="synthesizer").map(s=>{
        const role=roles.find(r=>r[0]===s.role);
        return <details className="vrc-fold" key={s.role}><summary><strong>{role?(ru?role[2]:role[1]):s.role}</strong><span data-tone={statusTone(s.status)}>{statusLabel(s.status,ru)}</span></summary><p className="vrc-synthesis">{s.text??tr(ru,"No completed assessment.","Нет завершённой оценки.")}</p></details>;
      })}
    </section>
    <details className="vrc-fold vrc-audit"><summary>{tr(ru,"Research passport","Паспорт исследования")}</summary><dl><dt>{tr(ru,"Run identifier","Идентификатор")}</dt><dd>{result.run_id}</dd><dt>{tr(ru,"Evidence hash","Хеш доказательств")}</dt><dd>{result.evidence_hash}</dd><dt>{tr(ru,"Model","Модель")}</dt><dd>{result.model}</dd></dl></details>
  </div>;
}
