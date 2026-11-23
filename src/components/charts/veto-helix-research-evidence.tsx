/**
 * HELIX evidence panel.
 * Descriptive, source-bound historical input counts only; NOT a trading PnL,
 * backtest win rate, proof of live execution, or a live ClickHouse counter.
 * Research: docs/veto-mainnet-release/HELIX_PROJECT_QUANTUM.md on PR #853;
 * VETO ZERO separate archive: PR #691, 3 x 798 hourly bars.
 */
import { useState } from "react";
import { BookOpen, Database, Fingerprint, ShieldCheck } from "lucide-react";
import { VetoHelixMeshArt, VetoHelixMiniCandles } from "./veto-helix-visual-art-v246";
import "./veto-helix-research-evidence.css";

type Evidence = {
  id: string;
  count: string;
  en: string;
  ru: string;
  contextEn: string;
  contextRu: string;
};

const snapshots: readonly Evidence[] = [
  { id: "HELIX Q-002", count: "4,380", en: "Closed 4h BTC / ETH candles", ru: "Закрытые свечи BTC / ETH · 4ч",
    contextEn: "Binance USD-M · 2025", contextRu: "Binance USD-M · 2025" },
  { id: "HELIX Q-002", count: "2,190", en: "Historical funding records", ru: "Исторические записи funding",
    contextEn: "Binance USD-M · 2025", contextRu: "Binance USD-M · 2025" },
  { id: "HELIX Q-001", count: "240", en: "Recorded BTC perpetual 4h candles", ru: "Свечи BTC perpetual · 4ч",
    contextEn: "Hyperliquid · Sep–Nov 2026", contextRu: "Hyperliquid · сен–ноя 2026" },
  { id: "VETO ZERO", count: "2,394", en: "Frozen 1h BTC / ETH / SOL candles", ru: "Архивные свечи BTC / ETH / SOL · 1ч",
    contextEn: "Separate Decision Command study · 2026", contextRu: "Отдельное исследование Decision Command · 2026" },
];

/**
 * Historical product proof point. The exact 674,802,060 value is the
 * project-reported VETO Intelligence/Decision Command snapshot from 2026-10-10,
 * not a claim that the records remain in the active database today.
 * Newer independent research archives must not be added to that counter:
 * uniqueness and overlap with the earlier ClickHouse snapshot are unknown.
 */
export function HelixResearchScale({ru}:{ru:boolean}) {
  return <section className="vhe-scale" aria-labelledby="vhe-scale-title" data-helix-research-scale>
    <div className="vhe-scale-main">
      <div className="vhe-scale-heading">
        <span className="vhe-eyebrow"><Database size={13} aria-hidden="true"/>
          VETO / RESEARCH INFRASTRUCTURE</span>
        <h2 id="vhe-scale-title">{ru ? "Масштаб данных. Глубина решений." : "Built on observation. Designed for decisions."}</h2>
        <p>{ru
          ? "HELIX развивается в экосистеме VETO: рыночные наблюдения, исследовательские гипотезы, проверка рыночных режимов и риск-контроль."
          : "HELIX draws on the VETO research ecosystem: market observations, testable hypotheses, regime analysis and risk-first decision design."}</p>
      </div>
      <VetoHelixMeshArt/>
      <div className="vhe-scale-figure">
        <div className="vhe-scale-stat">
        <span className="vhe-scale-caption">{ru ? "ИСТОРИЧЕСКИЙ ОБЪЁМ ИССЛЕДОВАТЕЛЬСКИХ ЗАПИСЕЙ" : "HISTORICAL RESEARCH DATA RECORDS"}</span>
        <strong className="vhe-scale-number" aria-label={ru?"674 миллиона 802 тысячи 60 исторических записей":"674 million 802 thousand 60 historical records"}>674,802,060</strong>
        <span className="vhe-scale-caption vhe-scale-time">{ru ? "Зафиксированный показатель VETO · 10 октября 2026" : "VETO historical snapshot · 10 October 2026"}</span>

          <span className="vhe-scale-caption vhe-scale-safe">{ru?"Не доходность и не количество ордеров.":"Not trading returns or an order count."}</span>
        </div>
        <VetoHelixMiniCandles/>
      </div>
    </div>
    <div className="vhe-scale-bottom">
      <div className="vhe-scale-flow" aria-label={ru?"Исследовательский процесс VETO":"VETO research workflow"}>
        <span>{ru?"Наблюдать":"Observe"}</span><i aria-hidden="true"/>
        <span>{ru?"Исследовать":"Research"}</span><i aria-hidden="true"/>
        <span>{ru?"Проверять":"Challenge"}</span><i aria-hidden="true"/>
        <span>{ru?"Принимать решения":"Decide"}</span>
      </div>
      <p className="vhe-scale-latest">{ru
        ? "В последних отдельных архивах: HELIX Q-001 — 240 свечей до 3 ноября 2026; VETO ZERO — 2 394 часовые свечи до 1 ноября 2026. Эти наборы не прибавлены к историческому счётчику."
        : "Recent separate archives: HELIX Q-001 — 240 candles through 3 Nov 2026; VETO ZERO — 2,394 hourly candles through 1 Nov 2026. These datasets have not been added to the historical count."}</p>
      <details className="vhe-scale-provenance">
        <summary>{ru?"О цифре и источниках":"About this metric and its sources"}</summary>
        <div>
          <p>{ru
            ? "Число 674 802 060 относится к ранее зафиксированному историческому показателю VETO Intelligence / Decision Command. В него входили рыночные и производные аналитические записи; оно не показывает активное количество строк сейчас, прибыльность или число сделок HELIX. Независимая сверка прежнего ClickHouse ещё не завершена."
            : "674,802,060 is a previously reported historical VETO Intelligence / Decision Command metric covering market and derived analytical records. It is not a current live-row count, trading-performance metric or HELIX executed-order count. Independent reconciliation of the former ClickHouse storage remains outstanding."}</p>
          <p>{ru
            ? "Исследовательские реестры: HELIX-Q-001, HELIX-Q-002, VETO ZERO. Методологии и исходные архивы хранятся в исследовательском контуре VETO."
            : "Research dossiers: HELIX-Q-001, HELIX-Q-002 and VETO ZERO. The methods and original archives are maintained in the VETO research program."}</p>
        </div>
      </details>
    </div>
  </section>;
}

const researchStages = [
  {id:"observe",en:"Observe",ru:"Наблюдать",enShort:"Market regimes, volatility and structure",ruShort:"Рынки, режимы и структура",
    enBody:"Time-stamped market context, with genuine exchange observations separated from derived research records.",
    ruBody:"Рыночный контекст с временными метками; биржевые наблюдения отделены от производных записей."},
  {id:"research",en:"Research",ru:"Исследовать",enShort:"Hypotheses and historical testing",ruShort:"Гипотезы и история",
    enBody:"Testable hypotheses on chronological market windows, including costs and reproducible methods.",
    ruBody:"Проверяем гипотезы на хронологических периодах с учётом издержек и воспроизводимой методики."},
  {id:"challenge",en:"Challenge",ru:"Проверять",enShort:"Counter-evidence and data confidence",ruShort:"Контраргументы и качество",
    enBody:"Challenge trade ideas against adverse scenarios, market regimes, liquidity and data quality.",
    ruBody:"Проверяем гипотезы по неблагоприятным сценариям, рыночным режимам, ликвидности и качеству данных."},
  {id:"decide",en:"Decide",ru:"Принимать решения",enShort:"Evidence-led LONG / SHORT / WAIT",ruShort:"LONG / SHORT / WAIT",
    enBody:"Explainable decisions with evidence. Actual orders require separate account-specific permission.",
    ruBody:"Объяснимое решение с основаниями. Настоящие ордера требуют отдельного допуска конкретного счёта."},
  {id:"control",en:"Control",ru:"Контролировать",enShort:"Risk mandate and authorized execution",ruShort:"Риск и разрешённое исполнение",
    enBody:"Risk limits and order execution must be confirmed separately from research observations.",
    ruBody:"Риск-лимиты и фактическое исполнение подтверждаются отдельно от исследовательских наблюдений."},
] as const;

export function HelixResearchEvidence({ru}:{ru:boolean}) {
  const [stage,setStage]=useState<(typeof researchStages)[number]["id"]>("observe");
  const focused=researchStages.find(entry=>entry.id===stage)??researchStages[0];
  return <section className="vhe-evidence" aria-labelledby="vhe-title" data-helix-research-evidence>
    <header className="vhe-evidence-head">
      <div className="vhe-evidence-intro">
        <span className="vhe-eyebrow"><Fingerprint size={13} aria-hidden="true"/> VETO / RESEARCH EVIDENCE</span>
        <h2 id="vhe-title">{ru ? "Исследования, подкреплённые данными" : "Research backed by recorded market data"}</h2>
        <p>{ru
          ? "Воспроизводимые архивные исследования HELIX и Decision Command. Показаны подтверждённые объёмы исходных записей — не реальная доходность и не количество ордеров."
          : "Reproducible HELIX and Decision Command studies. Figures reflect recorded historical inputs, not live returns or executed orders."}</p>
      </div>
      <div className="vhe-evidence-corner"><Database size={16} aria-hidden="true"/><span>RESEARCH<br/>DOSSIER</span></div>
    </header>
    <div className="vhe-evidence-grid" aria-label={ru?"Архивные наборы данных":"Historical datasets"}>
      {snapshots.map(s=><article className="vhe-evidence-item" key={s.id+"-"+s.count}>
        <span className="vhe-evidence-id">{s.id}</span>
        <strong className="vhe-evidence-count">{s.count}</strong>
        <span className="vhe-evidence-title">{ru?s.ru:s.en}</span>
        <small>{ru?s.contextRu:s.contextEn}</small>
      </article>)}
    </div>
    <section className="vhe-protocol" id="vh246-process" aria-labelledby="vhe-protocol-title">
      <div className="vhe-protocol-heading">
        <span className="vhe-eyebrow">HELIX / INTELLIGENCE PROCESS</span>
        <h3 id="vhe-protocol-title">{ru?"От наблюдения к решению":"From observation to decision"}</h3>
      </div>
      <div className="vhe-protocol-steps" role="group" aria-label={ru?"Этапы исследовательского подхода":"Research process stages"}>
        {researchStages.map((item,index)=><button key={item.id} type="button"
          aria-pressed={stage===item.id} onClick={()=>setStage(item.id)}>
          <span className="vhe-protocol-index">0{index+1}</span>
          <strong>{ru?item.ru:item.en}</strong>
          <span className="vhe-protocol-summary">{ru?item.ruShort:item.enShort}</span>
          <span className="vhe-protocol-mark" aria-hidden="true"/>
        </button>)}
      </div>
      <div className="vhe-protocol-detail" role="status" aria-live="polite">
        <strong>{ru?focused.ru:focused.en}</strong>
        <p>{ru?focused.ruBody:focused.enBody}</p>
      </div>
    </section>
    <details className="vhe-method">
      <summary><BookOpen size={16} aria-hidden="true"/>{ru?"Методология и ограничения исследований":"Study methodology and limitations"}</summary>
      <div className="vhe-method-body">
        <p>{ru
          ? "HELIX Q-001 изучал 240 закрытых четырёхчасовых свечей Hyperliquid. HELIX Q-002 исследовал BTC/ETH на Binance USD-M в 2025 году с историческим funding и расчётными издержками. В последнем периоде кандидаты Q-002 не прошли критерий продвижения. Стратегическая прибыльность не подтверждена."
          : "HELIX Q-001 screened 240 closed Hyperliquid 4h candles. HELIX Q-002 studied Binance USD-M BTC/ETH in 2025 with historical funding and modeled costs. Q-002 candidates were not promoted after the final window. A profitable trading edge has not been verified."}</p>
        <p>{ru
          ? "VETO ZERO — отдельная исследовательская программа Decision Command: 798 архивных часовых свечей на каждый из трёх активов. Её нельзя автоматически выдавать за текущую историю исполнений HELIX. Показатель крупного исторического архива теперь расположен выше с пояснением происхождения; текущее физическое наличие записей ещё не подтверждено."
          : "VETO ZERO is a separate Decision Command research program with 798 archived hourly candles for each of three assets. Its inputs are not HELIX live execution history. The historical research metric appears above with its provenance note; current physical retention is not yet verified."}</p>
      </div>
    </details>
    <div className="vhe-evidence-note"><ShieldCheck size={15} aria-hidden="true"/>
      <span>{ru?"Исследовательские результаты, Paper-исполнения и реальные ордера учитываются раздельно."
        :"Research outcomes, Paper fills and real exchange orders are recorded separately."}</span>
    </div>
  </section>;
}
