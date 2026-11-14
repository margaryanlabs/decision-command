/** A read-only, optional research lens. Never mount as trade admission or feed it synthetic candles. */
import type { V168ProtocolResult, V168Reason } from "@/domain/veto-charts-v168-strategy-research";
import { formatVetoPrice } from "@/domain/veto-price-format";
import "./veto-charts-v168-strategy-research.css";

const labels: Record<V168Reason, {ru:string; en:string}> = {
  INVALID_SOURCE_RECEIPT: {ru:"Источник не подтверждён",en:"Source receipt not verified"},
  UNSUPPORTED_INSTRUMENT: {ru:"Рынок не поддерживается",en:"Market not supported"},
  INVALID_CLOCK: {ru:"Некорректное время",en:"Invalid clock"},
  INCOMPLETE_HISTORY: {ru:"Недостаточно истории",en:"Not enough history"},
  INVALID_OR_GAPPED_CANDLES: {ru:"Пропуск или ошибка свечей",en:"Invalid or gapped candles"},
  UNCLOSED_OR_STALE_BARS: {ru:"Свечи не закрыты или устарели",en:"Bars not closed or stale"},
  REGIME_NOT_UPTREND: {ru:"Режим не подходит",en:"Regime not eligible"},
  VOLATILITY_OUTSIDE_RESEARCH_RANGE: {ru:"Волатильность вне диапазона исследования",en:"Volatility outside research range"},
  NO_ADAPTIVE_TREND_CONFIRMATION: {ru:"Нет подтверждения трендового входа",en:"Trend recovery not confirmed"},
  NO_CONFIRMED_BREAKOUT: {ru:"Пробой не подтверждён",en:"Breakout not confirmed"},
  CANDIDATE_FOR_RESEARCH_ONLY: {ru:"Кандидат для исследования",en:"Research candidate only"},
  UNKNOWN_PROTOCOL: {ru:"Неизвестная версия стратегии",en:"Unknown strategy protocol"},
};
const at = (time: number | null) => time !== null && Number.isFinite(time) ?
  new Date(time).toISOString().replace("T", " ").slice(0, 16) + " UTC" : "—";
const currency = (n: number) => "$" + n.toLocaleString("en-US", {maximumFractionDigits:2});
export function VetoChartsV168StrategyResearch({results,ru}:{
  results: readonly V168ProtocolResult[]; ru:boolean;
}) {
  return <section className="v168-strategy-research"
    aria-label={ru?"VETO лаборатория стратегий":"VETO strategy research"} data-v168-strategy-research>
    <header className="v168-strategy-header">
      <div><span className="v168-eyebrow">VETO / STRATEGY PROOF DESK</span>
        <h3>{ru?"Исследование стратегий":"Strategy research"}</h3>
        <p>{ru?"Только закрытые свечи · 1D + 4H":"Closed candles only · 1D + 4H"}</p>
      </div>
      <span className="v168-badge">{ru?"ИССЛЕДОВАНИЕ":"RESEARCH"}</span>
    </header>
    {!results.length?<div className="v168-research-empty" role="status">
      {ru?"Проверенных результатов исследования пока нет. Ничего не дорисовываем.":
        "No verified research readout yet. Missing data is never synthesized."}
    </div>:<div className="v168-strategy-grid">
      {results.map(result=><article className="v168-strategy-card" key={result.protocol}
        data-v168-status={result.status}>
        <div className="v168-card-top">
          <div><span className="v168-protocol-id">{result.version}</span>
            <h4>{result.protocol==="ADAPTIVE_TREND"?"Adaptive Trend":"Confirmed Breakout"}</h4>
          </div>
          <span className="v168-state">{result.status==="WITHHELD"?"WITHHELD":
            result.status==="NO_TRADE"?"NO TRADE":"RESEARCH ONLY"}</span>
        </div>
        <p className="v168-explanation" role="status">{labels[result.reason]?.[ru?"ru":"en"]??"—"}</p>
        <dl className="v168-facts">
          <div><dt>{ru?"Рыночный режим":"Regime"}</dt>
            <dd>{result.regime??"—"}</dd></div>
          <div><dt>{ru?"Закрытие 4H":"4H closed"}</dt>
            <dd>{at(result.fourHourClosedAt)}</dd></div>
          <div><dt>{ru?"Наблюдаемая цена":"Observed close"}</dt>
            <dd>{result.observationClose===null?"—":formatVetoPrice(result.observationClose)}</dd></div>
          <div><dt>{ru?"ATR 14 · 4H":"ATR 14 · 4H"}</dt>
            <dd>{result.fourHourAtr14===null?"—":formatVetoPrice(result.fourHourAtr14)}</dd></div>
          <div><dt>{ru?"Модельная граница отмены":"Model invalidation"}</dt>
            <dd>{result.invalidationReference===null?"—":formatVetoPrice(result.invalidationReference)}</dd></div>
          <div><dt>{ru?"Исходный рынок":"Source instrument"}</dt>
            <dd className="v168-source-id">{result.instrumentId}</dd></div>
        </dl>
        {result.sizing&&<div className="v168-risk-summary">
          <span>{ru?"Гипотетический потолок позиции":"Hypothetical position ceiling"}</span>
          <strong>{currency(result.sizing.estimatedNotionalUsd)}</strong>
          <small>{ru?"Издержки туда-обратно":"Round-trip modeled costs"}:
            {" "}{result.sizing.modeledRoundTripCostBps.toFixed(0)} bps ·
            {" "}{ru?"Без гэпов и рисков исполнения":"Excludes gap/execution risk"}</small>
        </div>}
        <footer>{ru?
          "Не доказательство доходности, не сигнал к ордеру и не доступ к Live. Нет PnL без реальных записей.":
          "No proven edge, order instruction or Live eligibility. No PnL without recorded evidence."}</footer>
      </article>)}
    </div>}
  </section>;
}
