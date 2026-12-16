import type { V62EffortResult } from "@/domain/veto-charts-v62-effort-result";
import "./veto-charts-v62-effort-result.css";

const observations={
  HIGH_EXPANDED:["Объём выше обычного, диапазон шире обычного","Higher volume and wider range"],
  HIGH_TYPICAL:["Объём выше обычного, диапазон типичный","Higher volume, typical range"],
  HIGH_COMPRESSED:["Объём выше обычного, диапазон узкий","Higher volume, narrow range"],
  NORMAL_EXPANDED:["Объём типичный, диапазон шире обычного","Typical volume, wider range"],
  NORMAL_TYPICAL:["Объём и диапазон близки к обычным","Volume and range close to typical"],
  NORMAL_COMPRESSED:["Объём типичный, диапазон узкий","Typical volume, narrow range"],
  LOW_EXPANDED:["Объём ниже обычного, диапазон широкий","Lower volume, wider range"],
  LOW_TYPICAL:["Объём ниже обычного, диапазон типичный","Lower volume, typical range"],
  LOW_COMPRESSED:["Объём ниже обычного, диапазон узкий","Lower volume, narrow range"],
} as const;

export function VetoChartsV62EffortResult({data,ru,replaying}:{
  data:V62EffortResult|null;ru:boolean;replaying:boolean;
}){
  return <section className="v62-effort" data-v62-effort
    data-v62-state={data?"READY":"WITHHELD"}
    data-v62-close-time={data?.selectedCloseTime??""}
    data-v62-pair={data?.observedPair??"UNAVAILABLE"}
    aria-label={ru?"Сравнение объёма и диапазона закрытой свечи":"Closed-candle volume and range comparison"}>
    <div className="v62-effort-head">
      <strong>{ru?"Объём и диапазон":"VETO / EFFORT × RANGE"}</strong>
      <small>{replaying?(ru?"ИСТОРИЯ":"REPLAY"):(ru?"ЗАКРЫТАЯ СВЕЧА":"CLOSED BAR")}</small>
    </div>
    {!data?<p data-v62-withheld>{ru?
      "Недостаточно проверенных предыдущих свечей или нельзя вычислить базовый объём/диапазон. Сравнение скрыто.":
      "Insufficient verified prior candles or an unavailable volume/range baseline. Comparison withheld."}</p>:
      <>
        <div className="v62-effort-metrics">
          <div data-v62-volume-regime={data.volumeRegime}>
            <small>RVOL / 20</small>
            <strong data-v62-volume-ratio>{data.volumeRatio.toFixed(2)}×</strong>
            <span>{ru?"К среднему объёму предыдущих 20":"vs previous 20-bar mean volume"}</span>
          </div>
          <div data-v62-range-regime={data.rangeRegime}>
            <small>{ru?"ДИАПАЗОН / 20":"RANGE / 20"}</small>
            <strong data-v62-range-ratio>{data.rangeRatio.toFixed(2)}×</strong>
            <span>{ru?"К медиане диапазонов предыдущих 20":"vs previous 20-bar median range"}</span>
          </div>
        </div>
        <p className="v62-effort-observation" data-v62-observation>
          {observations[data.observedPair][ru?0:1]}
        </p>
        <p className="v62-effort-method">
          {ru?"Только выбранная и 20 предыдущих закрытых свечей. Объём здесь — базовые единицы актива, а не агрессивные покупки/продажи. Сочетание не доказывает поглощение, не является прогнозом или сигналом.":
            "Selected and 20 earlier closed candles only. Volume is base-asset units, not aggressive buy/sell flow. This pair does not prove absorption, forecast or trade direction."}
        </p>
      </>}
  </section>;
}
