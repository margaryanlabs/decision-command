import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, BookOpen, Clock3, Database,
  Download, FlaskConical, History, Microscope, ShieldAlert, ShieldCheck, Waves,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useHistoricalDecisionStability } from "@/data/intelligence/use-historical-decision-stability";
import { H018PointInTimePanel } from "@/components/research/h018-point-in-time-panel";
import { H020EventStudy } from "@/components/research/h020-event-study";
import { H021ProspectiveLab } from "@/components/research/h021-prospective-lab";
import { HistoricalTransitionAttributionPanel } from "@/components/public/historical-root-cause-panel";
import {
  HISTORICAL_ASSETS, serializeHistoricalResearchReceipt, type HistoricalCohort,
} from "@/domain/historical-decision-stability";
import { useI18n } from "@/lib/i18n";
import "../historical-research.css";

export const Route = createFileRoute("/history-lab")({
  head: () => ({ meta: [
    { title: "VETO Historical Research Lab H016–H020 — Decision Stability, Causes & Minute-Level Market Evidence" },
    { name: "description", content: "Read-only, timestamped scientific diagnostics from VETO's real public decision journal. Study WAIT/VETO transitions, evidence attribution and right-censored reversals. Not price alpha or PnL." },
  ] }),
  component: HistoricalDecisionLab,
});

function TimeSpan({cohort,ru}:{cohort:HistoricalCohort;ru:boolean}){
  const fmt=(t:string)=>new Date(t).toLocaleString(ru?"ru-RU":"en-US",{timeZone:"UTC",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
  return <span>{cohort.first&&cohort.last?`${fmt(cohort.first)} — ${fmt(cohort.last)} UTC`:"—"}</span>;
}
function HistoricalDecisionLab(){
  const {locale}=useI18n();
  const ru=locale==="ru";
  const [asset,setAsset]=useState<string>("BTC");
  const {snapshots,transitions,snapshotTransport,transitionTransport}=useHistoricalDecisionStability(asset);
  const hasSnapshots=snapshotTransport==="LIVE"&&snapshots.cohort.accepted>0;
  const hasChanges=transitionTransport==="LIVE"&&transitions.cohort.accepted>0;
  const num=(n:number)=>n.toLocaleString(ru?"ru-RU":"en-US");
  const pct=(n:number,d:number)=>d?(`${(100*n/d).toFixed(1)}%`):"—";
  const status=(v:string)=>v==="LIVE"?"READ MODEL LIVE":v==="CONNECTING"?(ru?"ЗАГРУЗКА":"LOADING"):(ru?"НЕДОСТУПНО":"UNAVAILABLE");

  const exportReceipt=()=>{
    if(typeof window==="undefined"||!hasSnapshots||!hasChanges)return;
    const packet=serializeHistoricalResearchReceipt({
      symbol:asset,snapshots,transitions,createdAt:new Date().toISOString(),
    });
    const blob=new Blob([JSON.stringify(packet,null,2)+"\n"],{type:"application/json;charset=utf-8"});
    const href=URL.createObjectURL(blob);
    const anchor=document.createElement("a");
    anchor.href=href;anchor.download=`veto-h016-${asset.toLowerCase()}-${new Date().toISOString().slice(0,10)}.json`;
    document.body.appendChild(anchor);anchor.click();anchor.remove();
    window.setTimeout(()=>URL.revokeObjectURL(href),1000);
  };

  return <div className="veto-h016 min-h-screen text-white">
    <PublicNav/>
    <main className="mx-auto max-w-[1536px] px-4 pb-24 pt-10 sm:px-8 sm:pt-16">
      <header className="veto-h016-hero">
        <div className="veto-h016-kicker"><Microscope size={16}/> MARGARYAN LABS / FINANCIAL FRONTIER / H016 → H021</div>
        <div className="veto-h016-hero-grid">
          <div>
            <h1>HISTORICAL<br/><span>DECISION</span> LAB<span className="veto-h016-period">.</span></h1>
            <p className="veto-h016-lede">{ru?"У нас накоплена реальная история решений. Теперь исследуем её: как часто VETO меняет состояние, как быстро снимает запрет и что означает отсутствие отдельных полей доказательств.":"We have an observed decision history. Now we examine it: how often VETO changes state, how fast a veto reverses, and why evidence fields can be absent."}</p>
            <div className="veto-h016-actions">
              <a className="veto-h016-primary" href="#h016-results">{ru?"Исследовать историю":"Inspect live results"} <ArrowRight size={17}/></a>
              <Link to="/proof" className="veto-h016-secondary">{ru?"Проверка моделей":"Proof of Intelligence"} <ArrowUpRight size={16}/></Link>
            </div>
          </div>
          <aside className="veto-h016-protocol">
            <span className="veto-h016-protocol-kicker">H016 / EXPERIMENT CONTRACT</span>
            <div className="veto-h016-protocol-row"><span>H01 / REVERSAL WINDOW</span><b>120s</b></div>
            <div className="veto-h016-protocol-row"><span>H02 / OBSERVATION GRAIN</span><b>DECISION EVENT</b></div>
            <div className="veto-h016-protocol-row"><span>H03 / SOURCE</span><b>PUBLIC RLS</b></div>
            <div className="veto-h016-protocol-row"><span>AUTHORITY</span><b className="veto-h016-red">NONE</b></div>
            <p>{ru?"Эксперимент только читает историю. Не совершает сделки, не определяет доходность и не изменяет управление риском.":"Read-only journal research. No trades, profit claims, model promotion or modifications to capital policy."}</p>
          </aside>
        </div>
      </header>
      <section id="h016-results" className="veto-h016-workbench">
        <div className="veto-h016-kicker"><Database size={16}/> 01 / PRODUCTION DATA DIAGNOSTICS</div>
        <div className="veto-h016-workbench-head">
          <h2>{ru?"Выберите актив. Мы считаем — по сохранённым событиям.":"Choose an asset. Inspect recorded evidence."}</h2>
          <span className="veto-h016-badge"><Activity size={14}/> READ-ONLY · NO BACKTEST CLAIM</span>
        </div>
        <div className="veto-h016-assets" role="group" aria-label={ru?"Выбор актива":"Asset selector"}>
          {HISTORICAL_ASSETS.map(symbol=><button key={symbol} type="button" aria-pressed={asset===symbol} className={asset===symbol?"is-selected":""} onClick={()=>setAsset(symbol)}>{symbol}</button>)}
        </div>
        <div className="veto-h016-source">
          <span><span className={snapshotTransport==="LIVE"?"veto-h016-dot is-green":"veto-h016-dot"}/>{ru?"События":"Events"}: {status(snapshotTransport)}</span>
          <span><span className={transitionTransport==="LIVE"?"veto-h016-dot is-green":"veto-h016-dot"}/>{ru?"Переходы":"Changes"}: {status(transitionTransport)}</span>
          <span>veto_live_decision_history · {asset}</span>
        </div>
        {hasSnapshots ? <>
          <div className="veto-h016-metrics">
            <Metric label={ru?"ЗАПИСИ ЖУРНАЛА":"OBSERVED JOURNAL EVENTS"} value={num(snapshots.cohort.accepted)} note={ru?"Не самостоятельные торговые возможности":"Not independent trading opportunities"} />
            <Metric label="WAIT" value={num(snapshots.decisions.find(x=>x.state==="WAIT")?.records??0)} note={ru?"Количество событий со статусом WAIT":"Logged events in WAIT state"} />
            <Metric label="VETO" value={num(snapshots.decisions.find(x=>x.state==="VETO")?.records??0)} note={ru?"Количество событий со статусом VETO":"Logged events in VETO state"} />
            <Metric label={ru?"ЗАПИСИ С ВЕРСИЕЙ МОДЕЛИ":"MODEL-ATTRIBUTED EVENTS"} value={num(snapshots.admissionRows)} note={ru?"Отдельно от записей без версии модели":"Separate from entries without model version"} />
          </div>
          <section className="veto-h016-decision-chart" aria-label={ru ? "Распределение реальных решений" : "Observed decision distribution"}>
            <div className="veto-h016-decision-chart__head">
              <div><span>H016 / OBSERVATION DISTRIBUTION</span><h3>{ru ? "Что реально записывалось?" : "What was actually recorded?"}</h3></div>
              <small>{ru ? "Доли записей, не частота прибыльных сделок" : "Share of records, not winning trade frequency"}</small>
            </div>
            <div className="veto-h016-decision-chart__rows">
              {(["ENTER_LONG", "ENTER_SHORT", "WAIT", "VETO"] as const).map(state => {
                const count = snapshots.decisions.find(item => item.state === state)?.records ?? 0;
                const share = snapshots.cohort.accepted > 0 ? (100 * count / snapshots.cohort.accepted) : 0;
                return <div className="veto-h016-decision-chart__row" key={state}>
                  <div><strong>{state.replaceAll("_", " ")}</strong><span>{num(count)} / {num(snapshots.cohort.accepted)} · {share.toFixed(1)}%</span></div>
                  <div className="veto-h016-decision-chart__track" role="progressbar" aria-label={state} aria-valuemin={0} aria-valuemax={snapshots.cohort.accepted} aria-valuenow={count}>
                    <span data-state={state} style={{width:Math.max(0,Math.min(100,share))+"%"}}/>
                  </div>
                </div>;
              })}
            </div>
            <p>{ru ? "Только события загруженной ограниченной выборки публичного журнала. Это не независимые сделки, alpha или доходность." : "Only events from the bounded public journal sample. These are not independent trades, alpha or investment returns."}</p>
          </section>
          <div className="veto-h016-range">
            <div><Clock3 size={15}/><b>{ru?"Реальный временной диапазон":"Actual UTC sample window"}</b> <TimeSpan cohort={snapshots.cohort} ru={ru}/></div>
            <div>{ru?"Последние":"Latest"} {num(snapshots.cohort.accepted)} / {num(snapshots.cohort.cap)} · {snapshots.cohort.limitReached?(ru?"ДОСТИГНУТ ЛИМИТ":"SAMPLE CAP REACHED"):(ru?"НЕПОЛНЫЙ АРХИВ НЕ ПОДРАЗУМЕВАЕТСЯ":"NO FULL-ARCHIVE CLAIM")}</div>
          </div>
          <div className="veto-h016-studies">
            <article className="veto-h016-panel">
              <div className="veto-h016-panel-title"><div><span>H016-B / DATA FIDELITY</span><h3>{ru?"Отсутствие coverage ≠ потеря данных":"Missing coverage ≠ broken feed"}</h3></div><ShieldCheck size={21}/></div>
              <p>{ru?"Группируем записи по наличию model_version. Только так можно различать отсутствие coverage у модельных и немодельных событий. Источник последних без версии требует дополнительной атрибуции.":"Segment by model_version presence first. A null coverage field on a non-model event is not automatic proof of source failure; missing attribution requires further lineage checks."}</p>
              <div className="veto-h016-coverage">
                <Coverage label={ru?"С версией модели":"Model version present"} present={snapshots.admissionCoveragePresent} missing={snapshots.admissionCoverageMissing} ru={ru}/>
                <Coverage label={ru?"Без версии модели":"Model version absent"} present={snapshots.safetyCoveragePresent} missing={snapshots.safetyCoverageMissing} ru={ru}/>
              </div>
            </article>
            <article className="veto-h016-panel">
              <div className="veto-h016-panel-title"><div><span>EVENT TAXONOMY</span><h3>{ru?"Что реально записывает система":"What the system actually logs"}</h3></div><Waves size={21}/></div>
              <p>{ru?"Частые THESIS_UPDATED не равны новым сделкам или независимым прогнозам. Ниже распределение только в загруженном окне.":"THESIS_UPDATED is neither a new trade nor an independent prediction. This describes only the downloaded bounded event window."}</p>
              <div className="veto-h016-kind-list">
                {snapshots.kinds.filter(x=>x.records>0).map(x=><div key={x.kind} className="veto-h016-kind">
                  <div><span>{x.kind.replaceAll("_"," ")}</span><b>{num(x.records)}</b></div>
                  <div className="veto-h016-kind-track"><span style={{width:`${100*x.records/snapshots.cohort.accepted}%`}}/></div>
                </div>)}
              </div>
            </article>
          </div>
        </>:<div className="veto-h016-empty"><Database size={24}/><h3>{snapshotTransport==="CONNECTING"?(ru?"Загружаем публичные наблюдения":"Loading public observations"):(ru?"Подтверждённая выборка недоступна":"No validated sample available")}</h3><p>{ru?"Мы не подменяем отсутствующие результаты примерными числами. Проверьте соединение и данные источника.":"No placeholder values or simulated market results are substituted for missing source data."}</p></div>}
      </section>
      <section className="veto-h016-section" aria-labelledby="h016-reversals-title">
        <div className="veto-h016-kicker"><History size={16}/> 02 / TRANSITION STABILITY / H016-A</div>
        <h2 id="h016-reversals-title">{ru?"Почему VETO иногда быстро отменяет собственный запрет?":"How often does a VETO reverse within two minutes?"}</h2>
        <p className="veto-h016-section-lede">{ru?"Это гипотеза об устойчивости решений, не исследование прибыли. Отдельно загружаем только реальные события DECISION_CHANGED, затем хронологически сопоставляем WAIT → VETO → WAIT.":"An operational stability question, not a return study. We separately load DECISION_CHANGED events and pair observed WAIT → VETO → WAIT transitions chronologically."}</p>
        {hasChanges ? <>
          <div className="veto-h016-metrics is-transition">
            <Metric label="WAIT → VETO" value={num(transitions.waitToVeto)} note={ru?"Начало блокировки в этом окне":"Observed veto starts in sample"}/>
            <Metric label="VETO → WAIT" value={num(transitions.vetoToWait)} note={ru?"Отмена блокировки в этом окне":"Observed reversals to WAIT"}/>
            <Metric label="≤ 120 SEC REVERSAL" value={num(transitions.shortVetoReversals)} note={ru?"Пары с подтверждённым следующим переходом":"Chronologically confirmed quick pairs"}/>
            <Metric label="RIGHT-CENSORED" value={num(transitions.rightCensored)} note={ru?"Нет наблюдаемого следующего события":"No observed subsequent transition"}/>
          </div>
          <div className="veto-h016-transition">
            <div className="veto-h016-transition-main">
              <div className="veto-h016-protocol-kicker">{ru?"ОПИСАТЕЛЬНАЯ ДОЛЯ БЫСТРЫХ РЕВЕРСОВ":"OBSERVED SHORT-REVERSAL SHARE"}</div>
              <div className="veto-h016-transition-number">{transitions.reversalSharePercent===null?"—":`${transitions.reversalSharePercent.toFixed(1)}%`}</div>
              <div className="veto-h016-gauge"><span style={{width:`${Math.max(0,Math.min(100,transitions.reversalSharePercent??0))}%`}}/></div>
              <p>{ru?"Доля от начатых VETO, где известно следующее изменение. Не доля предотвращённых убытков и не точность прогнозирования.":"Denominator: VETO starts with an observed follow-up change. Not a win rate, avoided-loss rate or market prediction accuracy."}</p>
            </div>
            <div className="veto-h016-transition-side">
              <div><span>{ru?"Пригодные начала VETO":"Evaluable veto starts"}</span><b>{num(transitions.examinedVetoStarts)}</b></div>
              <div><span>{ru?"Медиана подтверждённого короткого разворота":"Median observed short reversal"}</span><b>{transitions.medianReturnSeconds===null?"—":`${transitions.medianReturnSeconds.toFixed(1)}s`}</b></div>
              <div><span>{ru?"Временной диапазон переходов":"Transitions sample window"}</span><b className="is-time"><TimeSpan cohort={transitions.cohort} ru={ru}/></b></div>
              <p>{transitions.cohort.limitReached?(ru?"Ограниченная последняя выборка — не вся история.":"Latest capped cohort; not the complete history."):(ru?"Количество результатов не доказывает статистическую значимость.":"This count alone establishes no statistical significance.")}</p>
            </div>
          </div>
        </>:<div className="veto-h016-empty"><ShieldAlert size={24}/><h3>{transitionTransport==="CONNECTING"?(ru?"Читаем историю изменений":"Loading transition history"):(ru?"Подтверждённых переходов в выборке нет":"No eligible transitions in the sample")}</h3><p>{ru?"Не делаем выводы без наблюдаемых переходов.":"No transition rates are inferred without observed data."}</p></div>}
      </section>
      <HistoricalTransitionAttributionPanel symbol={asset} ru={ru}/>
      <H018PointInTimePanel ru={ru}/>
      <H020EventStudy ru={ru}/>
      <H021ProspectiveLab ru={ru}/>
      <section className="veto-h016-section">
        <div className="veto-h016-kicker"><FlaskConical size={16}/> 07 / RESEARCH INTEGRITY</div>
        <h2>{ru?"Результат должен воспроизводиться.":"The study must be reproducible."}</h2>
        <div className="veto-h016-study-footer">
          <div className="veto-h016-study-text">
            <p>{ru?"Каждый показатель рассчитан детерминированно из ограниченной выборки сохранённых публикаций решений VETO. Фиксируем границы, методику и правоцензурированные наблюдения. Для исследования доходности необходим отдельный временно согласованный набор реальных цен, исполнения и комиссий.":"Every statistic is derived deterministically from bounded, previously published VETO decisions. Sample limits, data origin and right-censored starts are explicit. True performance research requires a separate time-aligned price, execution and fee dataset."}</p>
            <div className="veto-h016-footer-links"><Link to="/frontier"><BookOpen size={16}/>{ru?"Научный журнал":"Financial Frontier"}</Link><Link to="/proof"><ShieldCheck size={16}/>Proof of Intelligence</Link><Link to="/data"><Database size={16}/>Data Observatory</Link></div>
          </div>
          <div className="veto-h016-export">
            <span>REPRODUCIBLE AGGREGATE CAPSULE</span>
            <button type="button" disabled={!hasSnapshots||!hasChanges} onClick={exportReceipt}><Download size={18}/>{ru?"Экспортировать исследование JSON":"Export study as JSON"}</button>
            <p>{ru?"Только агрегаты, метод и время получения. Экспорт не является криптографически подписанным доказательством и не содержит личных данных.":"Aggregates, method and collection time only. Not a signed or independently verified receipt; no private trading records."}</p>
          </div>
        </div>
      </section>
    </main>
  </div>;
}
function Metric({label,value,note}:{label:string;value:string;note:string}){
  return <article className="veto-h016-metric"><div>{label}</div><strong>{value}</strong><p>{note}</p></article>;
}
function Coverage({label,present,missing,ru}:{label:string;present:number;missing:number;ru:boolean}){
  const total=present+missing;
  return <div className="veto-h016-coverage-row">
    <div><span>{label}</span><strong>{total.toLocaleString(ru?"ru-RU":"en-US")}</strong></div>
    <div className="veto-h016-coverage-track"><span style={{width:`${total?100*present/total:0}%`}}/></div>
    <small>{ru?"С coverage":"Coverage supplied"}: {present.toLocaleString(ru?"ru-RU":"en-US")} · {ru?"Не задан":"Absent"}: {missing.toLocaleString(ru?"ru-RU":"en-US")}</small>
  </div>;
}
