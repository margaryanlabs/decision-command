import type { StrategyResearchPassport } from "@/domain/veto-charts-strategy-passport";
import { reviewStrategyResearchPromotion } from "@/domain/veto-charts-strategy-passport";
const n = (value: number | null) => (value === null ? "UNKNOWN" : value.toFixed(2));
const reasonLabels: Record<string, string> = {
  NON_POSITIVE_NET_RESULT: "Результат после затрат не положительный",
  INSUFFICIENT_TRADE_SAMPLE: "Недостаточно закрытых сделок",
  NO_BUY_HOLD_ADVANTAGE: "Нет среднего преимущества перед Buy & Hold",
  NO_INDEPENDENT_PREREGISTRATION: "Нет независимой предварительной регистрации",
  NO_INDEPENDENT_OOS: "Нет независимой проверки вне выборки",
  MULTIPLE_TESTING_UNCORRECTED: "Множественные проверки не скорректированы",
  PARAMETER_ROBUSTNESS_NOT_TESTED: "Устойчивость параметров не проверена",
  UNCERTAINTY_NOT_ESTIMATED: "Статистическая неопределённость не оценена",
  NO_FORWARD_PAPER: "Нет отдельного Forward Paper эксперимента",
  SERVER_ADAPTER_AND_RISK_REVIEW_REQUIRED: "Нужны серверный адаптер и проверка риска",
};
export function VetoChartsStrategyPassport({
  passport: p,
}: {
  passport: StrategyResearchPassport;
}) {
  const gate = reviewStrategyResearchPromotion(p, "FORWARD_PAPER");
  return (
    <section className="vc113-passport" data-strategy-passport-state={p.state}>
      <header>
        <small>VETO / STRATEGY EVIDENCE PASSPORT</small>
        <h5>Donchian 20 · историческая адаптация</h5>
        <strong>
          {p.state === "HISTORICAL_DESCRIPTIVE"
            ? "Только историческое описание"
            : "Доказательства не подтверждены"}
        </strong>
      </header>
      <p>
        Версия: <code>{p.strategyVersion}</code> · этап: {p.researchStage}. Регистрация до просмотра
        истории и независимый OOS отсутствуют.
      </p>
      <details>
        <summary>Правила, происхождение и ограничения</summary>
        <p>
          Сигнал: два закрытия выше предыдущих 20 свечей; EMA21 &gt; EMA55 и ADX14 ≥ 23. Фильтры
          волатильности сохранены из PR #754. Только BTC/ETH, 1h, Long/Flat.
        </p>
        <p>
          Выходы и риск V113: стоп 2,2%, цель 4,4%, 45% капитала; дневной лимит 3%, лимит просадки
          8%. Окна закрываются отдельно. ATR-выходы, частичные фиксации и Short из #754 сюда не
          перенесены.
        </p>
        <a
          href={`https://github.com/${p.spec.source.repository}/blob/${p.spec.source.commit}/${p.spec.source.file}`}
          target="_blank"
          rel="noreferrer"
        >
          Исходный код #754 · {p.spec.source.commit.slice(0, 8)}
        </a>
        <p>
          Источник: Hyperliquid Info API · {p.dataset.symbol}/{p.dataset.interval} ·{" "}
          {p.dataset.bars} закрытых свечей. Получены ретроспективно; это не архив доступности данных
          в момент сигнала.
        </p>
        <p>
          Издержки расчёта: комиссия {p.assumptions.costs.feeBps} bps за сторону, проскальзывание{" "}
          {p.assumptions.costs.slippageBps} bps за сторону.
          {p.assumptions.fundingMethod === "FLAT_ASSUMPTION"
            ? ` Funding: допущение ${p.assumptions.costs.fundingBpsPer8h} bps / 8h.`
            : ` Funding: ${p.assumptions.fundingRateCount} наблюдённых ставок; платежи оценены по номиналу входа.`}
          Фактические выплаты биржи не подтверждены.
        </p>
        <p>
          As-of: {new Date(p.dataset.asOf).toISOString()}
          <br />
          SHA-256 нормализованного набора:
          <code className="vc113-dataset-hash">{p.dataset.sha256}</code>
          Локальный hash связывает набор с расчётом; независимой временной аттестации нет.
        </p>
      </details>
      {p.results ? (
        <div className="vc113-numbers">
          <div>
            <small>Net · сумма 3 отдельных окон</small>
            <strong data-negative={p.results.netUsd < 0}>${n(p.results.netUsd)}</strong>
          </div>
          <div>
            <small>Закрытые сделки / expectancy</small>
            <strong>
              {p.results.closedTrades} / ${n(p.results.expectancyUsd)}
            </strong>
          </div>
          <div>
            <small>Против Buy & Hold, п.п.</small>
            <strong data-negative={p.results.meanDeltaVsBuyHoldPp < 0}>
              {n(p.results.meanDeltaVsBuyHoldPp)}
            </strong>
          </div>
          <div>
            <small>Худшее окно</small>
            <strong data-negative={p.results.worstFoldPct < 0}>{n(p.results.worstFoldPct)}%</strong>
          </div>
        </div>
      ) : (
        <p role="alert">Результаты скрыты: {p.reason}</p>
      )}
      <p>
        Проверено кандидатов в этом расчёте: {p.testedCandidateCount}, плюс Buy & Hold. В #754
        описано 9 кандидатов. Поправки на множественные проверки и устойчивость параметров не
        рассчитаны. Просадка измеряется по equity на закрытии свечи; внутрисвечной риск полностью не
        оценён.
      </p>
      <div className="vc113-promotion" data-strategy-promotion="BLOCKED">
        <strong>Forward Paper · BLOCKED</strong>
        <p>
          Серверный адаптер отсутствует. Новый эксперимент требует отдельного баланса, версии,
          независимой проверки и допуска риска в существующем Paper worker.
        </p>
        <ul>
          {gate.reasons.map((reason) => (
            <li key={reason}>{reasonLabels[reason] ?? "Доказательства требуют проверки"}</li>
          ))}
        </ul>
        <details>
          <summary>Коды исследовательских ограничений</summary>
          <code>{gate.reasons.join(" · ")}</code>
        </details>
      </div>
      <p>Это историческое исследование, не серверные Paper-исполнения и не разрешение торговать.</p>
    </section>
  );
}
