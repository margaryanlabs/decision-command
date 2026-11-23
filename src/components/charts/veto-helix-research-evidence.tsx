/**
 * HELIX evidence panel.
 * Descriptive, source-bound historical input counts only; NOT a trading PnL,
 * backtest win rate, proof of live execution, or a live ClickHouse counter.
 * Research: docs/veto-mainnet-release/HELIX_PROJECT_QUANTUM.md on PR #853;
 * VETO ZERO separate archive: PR #691, 3 x 798 hourly bars.
 */
import { BookOpen, Database, Fingerprint, ShieldCheck } from "lucide-react";
import "./veto-helix-research-evidence.css";

type Evidence = {
  id: string;
  count: string;
  en: string;
  ru: string;
  contextEn: string;
  contextRu: string;
  width: string;
};

const snapshots: readonly Evidence[] = [
  { id: "HELIX Q-002", count: "4,380", en: "Closed 4h BTC / ETH candles", ru: "Закрытые свечи BTC / ETH · 4ч",
    contextEn: "Binance USD-M · 2025", contextRu: "Binance USD-M · 2025", width: "100%" },
  { id: "HELIX Q-002", count: "2,190", en: "Historical funding records", ru: "Исторические записи funding",
    contextEn: "Binance USD-M · 2025", contextRu: "Binance USD-M · 2025", width: "50%" },
  { id: "HELIX Q-001", count: "240", en: "Recorded BTC perpetual 4h candles", ru: "Свечи BTC perpetual · 4ч",
    contextEn: "Hyperliquid · Sep–Nov 2026", contextRu: "Hyperliquid · сен–ноя 2026", width: "5.5%" },
  { id: "VETO ZERO", count: "2,394", en: "Frozen 1h BTC / ETH / SOL candles", ru: "Архивные свечи BTC / ETH / SOL · 1ч",
    contextEn: "Separate Decision Command study · 2026", contextRu: "Отдельное исследование Decision Command · 2026", width: "54.7%" },
];

export function HelixResearchEvidence({ru}:{ru:boolean}) {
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
        <div className="vhe-evidence-track" aria-hidden="true"><span style={{width:s.width}}/></div>
        <small>{ru?s.contextRu:s.contextEn}</small>
      </article>)}
    </div>
    <details className="vhe-method">
      <summary><BookOpen size={16} aria-hidden="true"/>{ru?"Методология и ограничения исследований":"Study methodology and limitations"}</summary>
      <div className="vhe-method-body">
        <p>{ru
          ? "HELIX Q-001 изучал 240 закрытых четырёхчасовых свечей Hyperliquid. HELIX Q-002 исследовал BTC/ETH на Binance USD-M в 2025 году с историческим funding и расчётными издержками. В последнем периоде кандидаты Q-002 не прошли критерий продвижения. Стратегическая прибыльность не подтверждена."
          : "HELIX Q-001 screened 240 closed Hyperliquid 4h candles. HELIX Q-002 studied Binance USD-M BTC/ETH in 2025 with historical funding and modeled costs. Q-002 candidates were not promoted after the final window. A profitable trading edge has not been verified."}</p>
        <p>{ru
          ? "VETO ZERO — отдельная исследовательская программа Decision Command: 798 архивных часовых свечей на каждый из трёх активов. Её нельзя автоматически выдавать за текущую историю исполнений HELIX. Масштабный исторический архив ClickHouse будет отображаться только после повторной проверки физического хранения."
          : "VETO ZERO is a separate Decision Command research program with 798 archived hourly candles for each of three assets. Its inputs are not HELIX live execution history. The much larger historical ClickHouse archive will appear here only after renewed physical storage verification."}</p>
      </div>
    </details>
    <div className="vhe-evidence-note"><ShieldCheck size={15} aria-hidden="true"/>
      <span>{ru?"Исследовательские результаты, Paper-исполнения и реальные ордера учитываются раздельно."
        :"Research outcomes, Paper fills and real exchange orders are recorded separately."}</span>
    </div>
  </section>;
}
