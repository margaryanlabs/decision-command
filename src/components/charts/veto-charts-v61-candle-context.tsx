import type { V61CandleContext } from "@/domain/veto-charts-v61-candle-context";
import { formatVetoPrice } from "@/domain/veto-price-format";
import "./veto-charts-v61-candle-context.css";

/** Expanded Candle X-Ray only. No overlays on candlesticks. */
export function VetoChartsV61CandleContext({data,ru,replaying}:{
  data:V61CandleContext|null;ru:boolean;replaying:boolean;
}){
  const regime=data?.rangeRegime==="EXPANDED"?
    (ru?"Расширенный диапазон":"Expanded range"):
    data?.rangeRegime==="COMPRESSED"?
      (ru?"Сжатый диапазон":"Compressed range"):
    data?.rangeRegime==="TYPICAL"?
      (ru?"Обычный диапазон":"Typical range"):"—";
  const position=data?.closePosition==="ABOVE_PRIOR_HIGH"?
    (ru?"Закрытие выше максимума предыдущих 20 свечей":
      "Close above the prior 20-bar high"):
    data?.closePosition==="BELOW_PRIOR_LOW"?
      (ru?"Закрытие ниже минимума предыдущих 20 свечей":
        "Close below the prior 20-bar low"):
      (ru?"Закрытие внутри предыдущего 20-свечного диапазона":
        "Close within the previous 20-bar range");
  const pct=data?.priorRangePositionPct;
  return <section className="v61-context" data-v61-candle-context
    data-v61-context-state={data?"READY":"WITHHELD"}
    data-v61-context-range={data?.rangeRegime??"UNAVAILABLE"}
    data-v61-context-close-time={data?.selectedCloseTime??""}
    aria-label={ru?"Контекст диапазона выбранной свечи":"Selected candle historical range context"}>
    <div className="v61-context-head">
      <strong>{ru?"Контекст движения":"VETO / MOVE CONTEXT"}</strong>
      <span>{replaying?(ru?"РЕКОНСТРУКЦИЯ":"REPLAY"):
        (ru?"ЗАКРЫТЫЕ СВЕЧИ":"CLOSED BARS")}</span>
    </div>
    {!data?<p className="v61-context-empty">{ru?
      "Для сравнения нужны 20 последовательных предыдущих закрытых свечей и проверенные данные.":
      "Requires 20 contiguous prior closed bars and verified source data."}</p>:
      <>
        <div className="v61-context-stats">
          <div>
            <small>{ru?"ДИАПАЗОН / МЕДИАНА 20":"RANGE / 20-BAR MEDIAN"}</small>
            <strong data-v61-range-ratio>
              {data.rangeRatio==null?"—":data.rangeRatio.toFixed(2)+"×"}
            </strong>
            <span data-v61-range-regime>{regime}</span>
          </div>
          <div>
            <small>{ru?"ДИАПАЗОН СВЕЧИ":"CANDLE RANGE"}</small>
            <strong>{formatVetoPrice(data.selectedRange)}</strong>
            <span>{ru?"Медиана 20: ":"20-bar median: "}{formatVetoPrice(data.medianRange)}</span>
          </div>
        </div>
        <div className="v61-context-position" data-v61-close-position={data.closePosition}>
          <div className="v61-context-levels">
            <span>{ru?"МИН. 20":"20 LOW"} · {formatVetoPrice(data.priorLow)}</span>
            <span>{ru?"МАКС. 20":"20 HIGH"} · {formatVetoPrice(data.priorHigh)}</span>
          </div>
          <div className="v61-context-rail" role="img"
            aria-label={ru?"Положение закрытия относительно предыдущих двадцати свечей":
              "Close location relative to preceding twenty candles"}>
            {pct!=null&&
              <span className="v61-context-marker"
                style={{left:Math.max(0,Math.min(100,pct))+"%"}}/>}
          </div>
          <strong data-v61-position-label>{position}</strong>
        </div>
        <p>{ru?
          "Только текущая выбранная свеча и 20 предшествующих; будущие свечи не учитываются. Выход за прошлый диапазон — измеренное закрытие, не подтверждение будущего пробоя, не сигнал и не оценка покупок/продаж.":
          "Selected bar plus 20 preceding candles only; no later bars. A close outside historical extremes is observed, not a future breakout confirmation, trade signal or buy/sell delta."}</p>
      </>}
  </section>;
}
