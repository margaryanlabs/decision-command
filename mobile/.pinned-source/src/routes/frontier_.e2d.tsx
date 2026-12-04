import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, CalendarClock, CircleAlert,
  ClipboardCheck, Database, FlaskConical, GitBranch, LockKeyhole,
  Microscope, ShieldCheck, TimerReset
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { useI18n } from "@/lib/i18n";
import "../frontier-research.css";
import "../frontier-e2d.css";

export const Route=createFileRoute("/frontier_/e2d")({
  head:()=>({meta:[
    {title:"E2D — Frozen Future Experiment | Financial Frontier"},
    {name:"description",content:"A real scientific prospective pre-registration, not a result. Frozen mathematical coefficients and falsification criteria before future market observations."},
    {property:"og:title",content:"Financial Frontier E2D / Predictability Under Time"}
  ]}),
  component:E2DPage,
});
const SOURCE="https://github.com/margaryanlabs/decision-command/pull/502";
const INSTRUMENTS=["XRP-USDT-SWAP","DOGE-USDT-SWAP","ADA-USDT-SWAP"] as const;

function E2DPage(){
  const {locale}=useI18n();
  const ru=locale==="ru";
  return <main className="frontier-root frontier-e2d">
    <PublicNav/>
    <div className="frontier-wrap">
      <nav className="frontier-e2d-breadcrumb"><Link to="/frontier"><ArrowLeft size={16}/>{ru?"Научный журнал":"Research ledger"}</Link><span>/</span><span>E2D</span></nav>
      <header className="frontier-e2d-head">
        <div className="frontier-e2d-eyebrow"><span>FINANCIAL FRONTIER / MARGARYAN LABS</span><span>10 OCT 2026 / PROJECT ZERO</span></div>
        <div className="frontier-e2d-head__content"><div>
          <p className="frontier-micro">EXPERIMENT E2D / PROSPECTIVE TEST</p>
          <h1>{ru?"Будущее не знает наших результатов.":"The future doesn't know our results."}</h1>
          <p>{ru?"Впервые в нашей исследовательской программе мы зафиксировали численные коэффициенты и правила проверки до наступления нового рыночного периода. Теперь важно не угадывать прошлое, а выдержать проверку временем.":"For the first time in this research program, we froze exact numerical model coefficients and test rules before a new market period begins. The question now is whether the model will survive forward-looking scrutiny."}</p>
        </div><div className="frontier-e2d-seal"><LockKeyhole size={31}/><strong>MODEL FROZEN</strong><span>{ru?"НЕ ЗАПУЩЕНО / НЕТ ИСХОДОВ":"NOT RUNNING / NO OUTCOMES"}</span></div></div>
        <div className="frontier-e2d-head__footer"><span>BINANCE / HISTORICAL TRAIN</span><ArrowRight size={15}/><span>NUMERIC WEIGHTS FROZEN</span><ArrowRight size={15}/><span>OKX / FUTURE TEST</span></div>
      </header>

      <div className="frontier-e2d-disclaimer"><CircleAlert size={19}/><div><strong>{ru?"Никаких результатов E2D пока не существует.":"No E2D outcome data exists yet."}</strong><p>{ru?"Это публичная предварительная регистрация исследования, а не отчёт об успешном эксперименте. Почасовая независимая система фиксации прогнозов ещё не запущена. Мы не отображаем несуществующую доходность, точность, сделки или графики." : "This is a public pre-registration, not a successful-trial report. Independently timestamped hourly forecast capture is not deployed. We display no fabricated returns, accuracy, trade history or measured E2D outcomes."}</p></div></div>

      <section className="frontier-e2d-section">
        <div className="frontier-e2d-heading"><span>01 / PRE-REGISTRATION</span><h2>{ru?"Зафиксировать модель. Затем потерять право её менять.":"Freeze the model. Then forfeit the right to change it."}</h2></div>
        <div className="frontier-e2d-timeline" role="group" aria-label="Frozen future experiment timeline">
          <div><span>PHASE 00 · 10 OCT 2026</span><LockKeyhole size={21}/><h3>{ru?"Заморозка":"Freeze"}</h3><p>{ru?"Математическая формула, коэффициенты, параметры, контрольная модель и критерии неудачи записаны в Git." : "Coefficients, parameters, comparator model and failure rules written into versioned Git history."}</p><strong className="is-frozen">FROZEN PROTOCOL</strong></div>
          <div><span>PHASE 01 · 11 OCT—09 NOV</span><CalendarClock size={21}/><h3>{ru?"Будущий эксперимент":"Future evaluation"}</h3><p>{ru?"720 часовых решений для каждого актива; пропуски фиксируются как пропуски. Пока нет подтверждённой почасовой системы сбора прогнозов." : "720 intended hourly decisions per instrument; missed hours stay missing. Independently witnessed hourly capture is not yet deployed."}</p><strong>AWAITING REAL FUTURE RECORDS</strong></div>
          <div><span>PHASE 02 · FROM 10 NOV</span><Microscope size={21}/><h3>{ru?"Попытка опровергнуть":"Attempt to falsify"}</h3><p>{ru?"Только после закрытия всех исходов сравним ошибки двух уже замороженных моделей и честно опубликуем ложные тревоги." : "Only after all targets mature will we compare both pre-frozen models and disclose false alarms and misses."}</p><strong>NO RESULTS</strong></div>
        </div>
      </section>

      <section className="frontier-e2d-section">
        <div className="frontier-e2d-heading"><span>02 / FIXED UNIVERSE</span><h2>{ru?"Три актива, одна новая временная область.":"Three instruments. A new calendar window."}</h2></div>
        <div className="frontier-e2d-targets">
          {INSTRUMENTS.map((s,i)=><div key={s}><span>{String(i+1).padStart(2,"0")}/OKX</span><strong>{s.replace("-USDT-SWAP","")}</strong><small>USDT PERPETUAL · 1H</small><span className="frontier-e2d-targets__end">720 / {ru?"ЦЕЛЕВЫХ ЧАСОВ":"PLANNED HOURS"}</span></div>)}
        </div>
        <div className="frontier-e2d-measure">
          <div><span>PLANNED / NOT OBSERVED</span><strong>2,160</strong><small>{ru?"часовых прогнозов в запланированном окне":"planned predictions across all three instruments"}</small></div>
          <div><span>ACTUAL E2D TEST RESULT</span><strong>—</strong><small>{ru?"Отсутствует. Запрет на полную оценку до 10 ноября 2026 года, 01:00 UTC.":"Not available. Full-scoring embargo through November 10, 2026 at 01:00 UTC."}</small></div>
        </div>
      </section>

      <section className="frontier-e2d-section">
        <div className="frontier-e2d-heading"><span>03 / FALSIFICATION CONTRACT</span><h2>{ru?"Как исследование может провалиться?":"How could the experiment fail?"}</h2></div>
        <div className="frontier-e2d-criteria">
          {[{num:"01",icon:Database,ru:"Нарушение данных",en:"Broken data",br:ru?"Пропуск свечи, неправильное время, ненастоящий прогноз, незафиксированный час — наблюдение отклоняется.":"Missing 1h candles, invalid timestamps or unverified forecast submission cause source-integrity failure."},
            {num:"02",icon:FlaskConical,ru:"Модель не превосходит простой ориентир",en:"No uplift over the simple benchmark",br:ru?"Четырёхфакторная модель должна обойти заранее зафиксированную модель только по диапазону свечи по Brier Score.":"The four-factor model must beat a fixed candle-range-only model on Brier loss using paired future outcomes."},
            {num:"03",icon:ShieldCheck,ru:"Эффект исчезает после честной проверки",en:"Uncertainty defeats the finding",br:ru?"Описательный 95% блочный интервал должен быть целиком меньше нуля, но и это не будет доказательством нового рыночного закона.":"A descriptive 95% joint-time-block interval must lie below zero, but that alone cannot establish a market law."}
          ].map(x=><article key={x.num}><span>{x.num}</span><x.icon size={21}/><h3>{ru?x.ru:x.en}</h3><p>{x.br}</p></article>)}
        </div>
        <a className="frontier-e2d-source" href={SOURCE} target="_blank" rel="noopener noreferrer"><span><GitBranch size={22}/><span><strong>FROZEN MODEL / E2D RESEARCH PR #502</strong><small>{ru?"Прочитать исходный код, численные коэффициенты, тесты и критерии опровержения":"Inspect exact weights, source code, unit tests and failure criteria"}</small></span></span><ArrowUpRight size={18}/></a>
      </section>
      <footer className="frontier-e2d-end"><TimerReset size={31}/><h2>{ru?"Самая строгая форма научной уверенности — позволить будущему нас опровергнуть.":"The strongest scientific confidence is the willingness to let the future prove us wrong."}</h2><Link to="/frontier">{ru?"Вернуться к исследованиям":"Return to research ledger"}<ArrowRight size={18}/></Link></footer>
    </div>
  </main>;
}
