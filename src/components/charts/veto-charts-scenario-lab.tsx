import { ArrowUpRight, BellRing, CheckCircle2, ChevronDown, CircleHelp, ShieldCheck } from "lucide-react";
import type { ChartContext } from "@/domain/chart-intelligence";
import { chartObjectLabel, chartSliceKey } from "@/domain/chart-intelligence";
import { resolveChartScenarioWatchPrefill } from "@/domain/veto-charts-watch-center";
import type { ChartScenario } from "@/domain/chart-scenarios";
import { buildScenarioResearch } from "@/domain/chart-scenario-research";
import { explainV96Scenario } from "@/domain/veto-charts-v96-scenario-explanation";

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
    <section className="v11-scenario-lab v96-scenario-lab" aria-label="Scenario Lab" data-v96="source-bound-scenario-logic">
      <div className="v11-research-intro">
        <span>SCENARIO LAB · V96</span>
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
        const explanation = explainV96Scenario(item, context, ru);
        const available = item.state === "CONDITIONAL" &&
          explanation.status === "SOURCE_BACKED";
        const watchTarget = s && available
          ? resolveChartScenarioWatchPrefill(
              s, context.result, chartSliceKey(context), context.replaying,
            )
          : null;
        return (
          <article
            className="v10-scenario"
            key={item.direction}
            data-research-direction={item.direction}
            data-research-state={available ? item.state : "UNAVAILABLE"}
            data-v96-explanation={explanation.status}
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
                <section className="v96-scenario-decision-map"
                  aria-label={ru?"План проверки сценария":"Scenario verification plan"}>
                  <div className="v96-scenario-decision-heading">
                    <span><CircleHelp size={15} aria-hidden="true"/> VETO / CONDITIONAL LOGIC</span>
                    <strong>{context.replaying
                      ? (ru?"REPLAY · ИСТОРИЯ":"REPLAY · HISTORICAL")
                      : (ru?"ГИПОТЕЗА · НЕ АКТИВНА":"HYPOTHESIS · NOT ACTIVE")}</strong>
                  </div>
                  <ol className="v96-scenario-steps">
                    {([
                      [ru?"Условие":"Condition",explanation.condition],
                      [ru?"Подтверждение":"Confirmation",explanation.confirmation],
                      [ru?"Отмена гипотезы":"Invalidation",explanation.invalidation],
                    ] as const).map(([label,description],step)=>
                      <li key={label}>
                        <span className="v96-step-number">{String(step+1).padStart(2,"0")}</span>
                        <div><strong>{label}</strong><p>{description}</p></div>
                      </li>
                    )}
                  </ol>
                  <div className="v96-scenario-context">
                    <span>{explanation.horizon}</span>
                    <small>{explanation.watchMeaning}</small>
                  </div>
                  <details className="v96-scenario-proof">
                    <summary>
                      <ShieldCheck size={16} aria-hidden="true"/>
                      <span>{ru?"Проверить исходные уровни":"Inspect source boundaries"}
                        <small>{ru?"Подтверждённые объекты: ":"Verified objects: "}{explanation.evidence.length}</small>
                      </span>
                      <ChevronDown size={15} aria-hidden="true"/>
                    </summary>
                    <div className="v96-scenario-proof-body">
                      {explanation.evidence.map(object=>
                        <button type="button" key={object.id}
                          className="v96-scenario-proof-source"
                          onClick={()=>onSelect(object.id)}>
                          <CheckCircle2 size={15} aria-hidden="true"/>
                          <span>
                            <strong>{chartObjectLabel(context.objects.find(o=>o.id===object.id)!,ru)} · {price(object.price)}</strong>
                            <small>{new Date(object.confirmedAt).toISOString().replace("T"," ").slice(0,19)} UTC · {object.source}</small>
                          </span>
                          <ArrowUpRight size={14} aria-hidden="true"/>
                        </button>
                      )}
                      <small className="v96-scenario-method">{explanation.provenance}</small>
                    </div>
                  </details>
                  <p className="v96-scenario-caution">{explanation.limitations}</p>
                </section>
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
