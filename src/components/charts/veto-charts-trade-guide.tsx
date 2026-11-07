import { ArrowUpRight, ChevronDown } from "lucide-react";
import { formatVetoPrice } from "@/domain/veto-price-format";
import type { VetoNowSnapshot } from "@/domain/veto-charts-now";

/** Renders INSIDE the real Overview sheet's scroll container, not under the
 * chart behind its modal overlay. All levels are pre-validated and causal. */
export function VetoChartsTradeGuide({ru,now,onScenarios}:{
  ru:boolean;now:VetoNowSnapshot;onScenarios:()=>void;
}) {
  const nearest=now.nearest;
  const number=formatVetoPrice;
  return (
    <>
    <details className="v53-trade-guide" data-v53-trade-guide>
      <summary>
        <span>{ru ? "КАК ПОЛЬЗОВАТЬСЯ УСЛОВИЯМИ" : "HOW TO USE THESE CONDITIONS"}</span>
        <strong>{ru ? "План · подтверждение · риск" : "Plan · confirmation · risk"}</strong>
        <ChevronDown size={14} aria-hidden="true"/>
      </summary>
      <div className="v53-trade-guide-body">
        <div>
          <small>01 / {ru ? "НЕ СПЕШИТЬ СО ВХОДОМ" : "WAIT FOR A SETUP"}</small>
          <p>{now.state !== "LIVE" || !nearest
            ? (ru ? "Нет проверенного текущего сценария. Не открывайте позицию по одному цвету или неполным данным."
              : "No verified current scenario. Do not act on a color or incomplete data.")
            : (nearest.direction === "ABOVE"
              ? (ru ? "Возможная бычья идея только при выходе выше " : "Possible bullish thesis only above ")
              : (ru ? "Возможная медвежья идея только при выходе ниже " : "Possible bearish thesis only below ")) +
              number(nearest.trigger) + (ru ? ". Это уровень наблюдения, не команда открыть сделку."
                : ". This is a watch boundary, not an order.")}</p>
        </div>
        <div>
          <small>02 / {ru ? "ДОЖДАТЬСЯ ПОДТВЕРЖДЕНИЯ" : "REQUIRE CONFIRMATION"}</small>
          <p>{now.state === "LIVE" && nearest
            ? (ru ? "Правило этого сценария: два будущих последовательных закрытия свечей "
                : "Scenario rule: two consecutive future candle closes ") +
              (nearest.direction === "ABOVE"
                ? (ru ? "выше " : "above ") : (ru ? "ниже " : "below ")) +
              number(nearest.trigger) +
              (ru ? ". До этого пробой может оказаться ложным."
                : ". Before that, a breakout may be false.")
            : (ru ? "Подтверждение недоступно, пока источник не восстановлен."
              : "Confirmation is unavailable until the source recovers.")}</p>
        </div>
        <div>
          <small>03 / {ru ? "РАСЧИТАТЬ РИСК ДО ВХОДА" : "CALCULATE RISK FIRST"}</small>
          <p>{ru
            ? "Сначала выберите точку отмены идеи и допустимый денежный убыток. Размер позиции = риск в деньгах ÷ расстояние от входа до стопа. Учтите комиссии, проскальзывание и плечо. Без этих значений VETO не предлагает вход."
            : "Choose an invalidation level and maximum cash loss before entry. Position size = cash risk ÷ distance from entry to stop. Account for fees, slippage and leverage. Without these inputs VETO does not suggest an entry."}</p>
        </div>
      </div>
      <div className="v53-trade-guide-foot">
        <span>{ru ? "Исследовательский план · не персональная рекомендация" :
          "Research plan · not personalized financial advice"}</span>
        <button type="button" onClick={onScenarios}>
          {ru ? "Открыть сценарии" : "Open scenarios"} <ArrowUpRight size={13} aria-hidden="true"/>
        </button>
      </div>
    </details>
    </>
  );
}
