import { ArrowUpRight, BellRing } from "lucide-react";
import type { ChartContext } from "@/domain/chart-intelligence";
import { chartObjectLabel, chartSliceKey } from "@/domain/chart-intelligence";
import { resolveChartScenarioWatchPrefill } from "@/domain/veto-charts-watch-center";
import type { ChartScenario } from "@/domain/chart-scenarios";
import { buildScenarioResearch } from "@/domain/chart-scenario-research";

const price = (value: number | null) =>
  value == null ? "—" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 }).format(value);

export function VetoChartsScenarioLab({
  context,
  ru,
  onScenario,
  onWatchScenario,
  onSelect,
}: {
  context: ChartContext;
  ru: boolean;
  onScenario: (scenario: ChartScenario) => void;
  onWatchScenario: (scenario: ChartScenario) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <section className="v11-scenario-lab" aria-label="Scenario Lab">
      <div className="v11-research-intro">
        <span>SCENARIO LAB</span>
        <h3>{ru ? "Три условия. Одна структура." : "Three conditions. One structure."}</h3>
        <p>
          {ru
            ? "Гипотезы из подтверждённых уровней. Траектория цены, цели и вероятности не рассчитаны."
            : "Hypotheses from confirmed levels. Price paths, targets and probabilities are unavailable."}
        </p>
      </div>
      {buildScenarioResearch(context).map((item, index) => {
        const s = item.scenario;
        const neutral = item.direction === "neutral";
        const available = item.state === "CONDITIONAL";
        const watchTarget = s
          ? resolveChartScenarioWatchPrefill(
              s, context.result, chartSliceKey(context), context.replaying,
            )
          : null;
        return (
          <article
            className="v10-scenario"
            key={item.direction}
            data-research-direction={item.direction}
            data-research-state={item.state}
          >
            <span className="v12-scenario-kicker" data-v47-scenario-status={item.state}>
              {String(index + 1).padStart(2, "0")} · {available
                ? (ru ? "УСЛОВНЫЙ СЦЕНАРИЙ" : "CONDITIONAL SCENARIO")
                : (ru ? "ДАННЫХ НЕДОСТАТОЧНО" : "INSUFFICIENT EVIDENCE")}
            </span>
            <h3>
              {item.direction === "bullish"
                ? ru
                  ? "Продолжение роста"
                  : "Bullish continuation"
                : item.direction === "bearish"
                  ? ru
                    ? "Пробой вниз"
                    : "Bearish breakdown"
                  : ru
                    ? "Консолидация"
                    : "Neutral consolidation"}
            </h3>
            <div className="v11-scenario-boundary">
              {neutral
                ? `${price(item.lower)} — ${price(item.upper)}`
                : `${item.direction === "bullish" ? ">" : "<"} ${price(s?.trigger ?? null)}`}
            </div>
            {!available ? (
              <p>
                {ru
                  ? "Недостаточно данных: подтверждённые границы этого сценария отсутствуют."
                  : "Insufficient data: confirmed boundaries for this scenario are unavailable."}
              </p>
            ) : (
              <>
                <p>
                  {neutral
                    ? ru
                      ? "Условие: все следующие 12 закрытий остаются строго внутри диапазона. Проверяется только после завершения горизонта."
                      : "Condition: all next 12 closes stay strictly inside this range. Evaluated only after the horizon ends."
                    : ru
                      ? "Активация: два последовательных будущих закрытия за границей. Это условие структуры, не сигнал сделки."
                      : "Activation: two consecutive future closes beyond the boundary. A structural condition, not a trade signal."}
                </p>
                <details className="v12-scenario-details">
                  <summary>{ru ? "Условия и доказательства" : "Conditions and evidence"}</summary>
                  <dl className="v11-scenario-facts">
                    <div>
                      <dt>{ru ? "Инвалидация" : "Invalidation"}</dt>
                      <dd>
                        {neutral
                          ? ru
                            ? "Любое закрытие на границе или вне диапазона."
                            : "Any close on or outside either boundary."
                          : s?.invalidation == null
                            ? ru
                              ? "Противоположная граница не подтверждена."
                              : "Opposing boundary unconfirmed."
                            : `${ru ? "Закрытие" : "Close"} ${s.direction === "ABOVE" ? "<" : ">"} ${price(s.invalidation)}`}
                      </dd>
                    </div>
                    <div>
                      <dt>{ru ? "Ожидаемая структура" : "Structure to evaluate"}</dt>
                      <dd>
                        {neutral
                          ? ru
                            ? "Сохранение диапазона закрытий."
                            : "Persistence of the closing-price range."
                          : ru
                            ? "Удержание закрытий за наблюдаемой границей; продолжение не гарантировано."
                            : "Acceptance beyond an observed boundary; continuation is unverified."}
                      </dd>
                    </div>
                    <div>
                      <dt>{ru ? "Горизонт" : "Horizon"}</dt>
                      <dd>
                        12 {context.interval} {ru ? "свечей" : "bars"}
                        {item.scheduledReviewAt != null && (
                          <small>
                            {new Date(item.scheduledReviewAt).toISOString().replace("T", " ")} UTC
                          </small>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt>{ru ? "Риски" : "Risk factors"}</dt>
                      <dd>
                        {ru
                          ? "Ложный выход, пересчёт кластера, пробелы OHLCV. OHLCV не измеряет стакан или будущую ликвидность."
                          : "False breaks, cluster revisions, OHLCV gaps. Candles do not measure order-book or future liquidity."}
                      </dd>
                    </div>
                  </dl>
                  {item.evidenceIds.map((id) => {
                    const object = context.objects.find((o) => o.id === id);
                    return (
                      object && (
                        <button
                          type="button"
                          key={id}
                          className="v12-scenario-evidence-link"
                          data-scenario-evidence={object.kind}
                          data-evidence-id={id}
                          onClick={() => onSelect(id)}
                        >
                          <span>
                            <strong>
                              {chartObjectLabel(object, ru)} · {price(object.price)}
                            </strong>
                            <small>
                              {new Date(object.confirmedAt).toISOString()} · {object.source}
                            </small>
                          </span>
                          <ArrowUpRight size={13} />
                        </button>
                      )
                    );
                  })}
                  <small>
                    {item.method} ·{" "}
                    {ru
                      ? "Исторические результаты и калибровка недоступны."
                      : "Historical performance and calibration unavailable."}
                  </small>
                </details>
                {s && (
                  <button type="button" onClick={() => onScenario(s)}>
                    {ru ? "Показать условие на графике" : "Show chart condition"}
                    <ArrowUpRight size={13} />
                  </button>
                )}
                {s?.direction && s.trigger != null && context.result.status === "READY" &&
                  !context.replaying && (
                  <>
                    <button type="button" className="v29-follow-scenario"
                      data-v29-follow-scenario
                      data-watch-eligibility={watchTarget ? "VERIFIED" : "WITHHELD"}
                      disabled={!watchTarget}
                      onClick={() => { if (watchTarget) onWatchScenario(s); }}>
                      <BellRing size={13} />
                      {ru ? "Следить за этим условием" : "Watch this condition"}
                    </button>
                    {!watchTarget && (
                      <small role="status" className="v6-watch-caution">
                        {ru
                          ? "Наблюдение недоступно: точный подтверждённый уровень или версия свечного среза больше не совпадает."
                          : "Watch unavailable: the exact verified level or candle-slice revision no longer matches."}
                      </small>
                    )}
                  </>
                )}
              </>
            )}
          </article>
        );
      })}
      <p className="v10-note">
        {ru
          ? "Реконструкция текущего среза. Это не ранее опубликованный прогноз. Для локальной проверки новых закрытий используйте существующий Scenario Watch ниже."
          : "Reconstructed from this slice, not a previously issued forecast. Use the existing local Scenario Watch below to track new closes."}
      </p>
    </section>
  );
}
