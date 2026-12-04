import { useState, lazy, Suspense } from "react";
const VetoCopilotRiskGuardian=lazy(()=>import("./veto-copilot-risk-guardian").then(m=>({default:m.VetoCopilotRiskGuardian})));
import {
  chartPositionNotionalCap,
  reviewChartPositionDraft,
  tradeRiskBudgetPreview,
  tradeRiskPreview,
} from "@/domain/veto-trade-risk-preview";
import { formatVetoPrice } from "@/domain/veto-price-format";

export type ChartPlanLevel = "entry" | "stop" | "target";
export type ChartPlanPrices = Record<ChartPlanLevel, string>;
const names = {
  entry: { en: "Entry", ru: "Вход" },
  stop: { en: "Stop", ru: "Стоп" },
  target: { en: "Target", ru: "Цель" },
};
const numeric = (value: string) => (value.trim() ? Number(value) : NaN);

export function VetoChartPositionPlan({
  prices,
  onPrice,
  onOpen,
  ready,
  last,
  market,
  quote,
  derivative,
  suggestedSide,
  guardianReview=false,
  ru,
}: {
  prices: ChartPlanPrices;
  onPrice: (level: ChartPlanLevel, price: string) => void;
  onOpen: (open: boolean) => void;
  ready: boolean;
  last: number | null;
  market: string;
  quote: string;
  derivative: boolean;
  suggestedSide?: "LONG" | "SHORT";
  guardianReview?:boolean;
  ru: boolean;
}) {
  const [side, setSide] = useState<"LONG" | "SHORT">(derivative ? suggestedSide ?? "LONG" : "LONG");
  const [equity, setEquity] = useState("");
  const [riskPct, setRiskPct] = useState("1");
  const [notional, setNotional] = useState("");
  const [cost, setCost] = useState("");
  const [leverage, setLeverage] = useState("");
  const entry = numeric(prices.entry);
  const stop = numeric(prices.stop);
  const target = numeric(prices.target);
  const accountEquityUsd = numeric(equity);
  const maxAccountRiskPct = numeric(riskPct);
  const costs = cost.trim() ? { estimatedRoundTripCostPct: numeric(cost) } : {};
  const assumedLeverage = derivative && leverage.trim() ? numeric(leverage) : undefined;
  const buyingPowerCap = chartPositionNotionalCap(accountEquityUsd, derivative, assumedLeverage);
  const budget = ready
    ? tradeRiskBudgetPreview({
        side,
        entry,
        stop,
        accountEquityUsd,
        riskBudgetPct: maxAccountRiskPct,
        ...(buyingPowerCap !== null ? { maxNotionalUsd: buyingPowerCap } : {}),
        ...costs,
      })
    : null;
  const positionUsd = notional.trim()
    ? numeric(notional)
    : budget?.hypotheticalNotionalCeilingUsd;
  const exceedsBuyingPower = buyingPowerCap !== null && typeof positionUsd === "number" && positionUsd > buyingPowerCap;
  const preview = ready
    ? tradeRiskPreview({
        side,
        entry,
        stop,
        target,
        positionUsd,
        accountEquityUsd,
        maxAccountRiskPct,
        ...(derivative && leverage.trim() ? { leverage: numeric(leverage) } : {}),
        ...costs,
      })
    : null;
  const review = reviewChartPositionDraft({ready, preview, buyingPowerCap});
  const reviewLabels = {
    SOURCE_UNAVAILABLE: ["Источник недоступен", "Source unavailable"],
    INVALID_DRAFT: ["Проверьте параметры позиции", "Check position inputs"],
    COSTS_UNSPECIFIED: ["Издержки не указаны", "Costs not specified"],
    BUYING_POWER_UNKNOWN: ["Лимит капитала неизвестен", "Buying-power cap unknown"],
    BUYING_POWER_EXCEEDED: ["Номинал выше лимита капитала", "Notional exceeds buying power"],
    RISK_LIMIT_EXCEEDED: ["Превышен лимит риска", "Risk limit exceeded"],
    NET_TARGET_NONPOSITIVE: ["Цель не покрывает издержки", "Target does not cover costs"],
  } as const;
  const units = (value: number | null) =>
    value === null ? "—" : formatVetoPrice(value) + " " + quote;

  return (
    <details
      className="veto-chart-studies veto-chart-position-plan"
      open={suggestedSide ? true : undefined}
      onToggle={(event) => onOpen(event.currentTarget.open)}
    >
      <summary>{ru ? "План позиции" : "Position planner"}</summary>
      <small>
        {market} ·{" "}
        {ru
          ? "Линейная модель · ручные допущения"
          : "Linear model · manual assumptions"}
      </small>
      <div data-position-draft-review={review.state} data-trade-authorized="false" role="status">
        <strong>{review.state === "WAIT" ? "WAIT" : "REVIEW ONLY"}</strong>
        <small>{ru ? "Risk Firewall · допуск не запрошен" : "Risk Firewall · admission not requested"}</small>
        {review.reasons.length > 0 && <ul>{review.reasons.map(reason => <li key={reason}>{reviewLabels[reason][ru ? 0 : 1]}</li>)}</ul>}
      </div>
      {guardianReview&&<Suspense fallback={null}><VetoCopilotRiskGuardian review={review} preview={preview} ru={ru}/></Suspense>}
      {!ready ? (
        <p role="status">
          {ru
            ? "WAIT · проверьте источник и рынок"
            : "WAIT · verified market and source required"}
        </p>
      ) : (
        <>
          <form onSubmit={(event) => event.preventDefault()}>
            <label>
              {ru ? "Сторона" : "Side"}
              <select
                value={side}
                onChange={(event) =>
                  setSide(event.target.value === "SHORT" ? "SHORT" : "LONG")
                }
              >
                <option value="LONG">{derivative ? "Long" : "Buy"}</option>
                {derivative && <option value="SHORT">Short</option>}
              </select>
            </label>
            {(Object.keys(names) as ChartPlanLevel[]).map((level) => (
              <label key={level}>
                {names[level][ru ? "ru" : "en"]} · {quote}
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={prices[level]}
                  inputMode="decimal"
                  onChange={(event) => onPrice(level, event.target.value)}
                />
              </label>
            ))}
            <button
              type="button"
              disabled={!last}
              onClick={() => {
                if (!last) return;
                const direction = side === "LONG" ? 1 : -1;
                onPrice("entry", String(last));
                onPrice(
                  "stop",
                  String(
                    Number((last * (1 - direction * 0.01)).toPrecision(10)),
                  ),
                );
                onPrice(
                  "target",
                  String(
                    Number((last * (1 + direction * 0.02)).toPrecision(10)),
                  ),
                );
              }}
            >
              {ru ? "Учебный пример (1% / 2%)" : "Practice example (1% / 2%)"}
            </button>
            <label>
              {ru ? "Капитал" : "Equity"} · {quote}
              <input
                type="number"
                step="any"
                min="0.01"
                value={equity}
                inputMode="decimal"
                onChange={(event) => setEquity(event.target.value)}
              />
            </label>
            <label>
              {ru ? "Риск, %" : "Risk limit, %"}
              <input
                type="number"
                step="any"
                min="0.01"
                max="100"
                value={riskPct}
                inputMode="decimal"
                onChange={(event) => setRiskPct(event.target.value)}
              />
            </label>
            <label>
              {ru ? "Номинал" : "Notional"} · {quote}
              <input
                type="number"
                step="any"
                min="0.01"
                value={notional}
                inputMode="decimal"
                placeholder={ru ? "По лимиту риска" : "From risk limit"}
                onChange={(event) => setNotional(event.target.value)}
              />
            </label>
            {derivative && <label>
              {ru ? "Плечо для расчёта" : "Assumed leverage"}
              <input type="number" min="1" max="125" step="any" value={leverage} inputMode="decimal"
                onChange={event => setLeverage(event.target.value)} />
            </label>}
            <label>
              {ru ? "Издержки, %" : "Round-trip costs, %"}
              <input
                type="number"
                step="any"
                min="0"
                max="20"
                value={cost}
                inputMode="decimal"
                onChange={(event) => setCost(event.target.value)}
              />
            </label>
          </form>
          {preview ? (
            <p data-position-risk-preview role="status">
              <strong>
                {preview.assessment === "REVIEW_RISK_LIMIT_OR_MARGIN" || exceedsBuyingPower
                  ? ru
                    ? "REVIEW · проверьте лимит риска и маржу"
                    : "REVIEW · check risk limit and margin"
                  : "REVIEW"}
              </strong>
              {" · "}
              {ru ? "Риск" : "At risk"}{" "}
              {units(
                preview.estimatedTotalLossUsd ?? preview.estimatedStopLossUsd,
              )}
              {" · "}
              {ru ? "Потолок по риску" : "Risk ceiling"}{" "}
              {units(budget?.hypotheticalNotionalCeilingUsd ?? null)}
              {" · "}{ru ? "Лимит капитала / плеча" : "Equity / leverage cap"} {units(buyingPowerCap)}
              {" · "}
              {ru ? "Номинал" : "Notional"} {units(preview.inputs.positionUsd)}
              {" · "}
              {ru ? "Объём" : "Base units"}{" "}
              {formatVetoPrice(preview.inputs.positionUsd / entry)}
              {" · R:R "}
              {preview.netRiskRewardRatio ?? preview.riskRewardRatio ?? "—"}
              {preview.estimatedRoundTripCostUsd !== null && <>
                {" · "}{ru ? "Издержки" : "Assumed costs"}{" "}{units(preview.estimatedRoundTripCostUsd)}
              </>}
              {preview.estimatedInitialMarginUsd !== null && <>
                {" · "}{ru ? "Модельная маржа" : "Estimated initial margin"}{" "}{units(preview.estimatedInitialMarginUsd)}
              </>}
            </p>
          ) : (
            <p role="status">
              {ru
                ? "Укажите капитал и разместите вход, стоп и цель в порядке, соответствующем стороне."
                : "Enter equity and place entry, stop and target in the order required for the selected side."}
            </p>
          )}
          {exceedsBuyingPower && <p role="alert" data-position-cap-exceeded>{ru ? "Номинал превышает модельный лимит капитала или плеча. Пересмотрите черновик." : "Notional exceeds the illustrative equity or leverage cap. Review the draft."}</p>}
          {derivative && buyingPowerCap === null && <p role="status">{ru ? "Лимит маржи неизвестен: укажите капитал и предполагаемое плечо." : "Margin cap unknown: enter equity and assumed leverage."}</p>}
          <small>
            {ru
              ? "Линии можно перетаскивать. Издержки вводятся вручную. Допуск Risk Firewall и правила маржи проверяются отдельно."
              : "Drag the draft lines on the chart. Costs are user estimates. Risk Firewall admission and venue margin rules are separate checks."}
          </small>
        </>
      )}
    </details>
  );
}
