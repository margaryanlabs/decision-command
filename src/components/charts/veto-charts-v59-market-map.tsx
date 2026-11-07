import { ArrowUpRight, GitBranch, Info } from "lucide-react";
import type { V59MarketMap, V59MarketPivot } from "@/domain/veto-charts-v59-market-map";
import { formatVetoPrice } from "@/domain/veto-price-format";
import "./veto-charts-v59-market-map.css";

const price=formatVetoPrice;
export function VetoChartsV59MarketMap({data,ru,onInspectEvidence,onScenario}:{
  data:V59MarketMap;ru:boolean;
  onInspectEvidence:(id:string)=>void;
  onScenario:(id:string)=>void;
}){
  const swing=(point:V59MarketPivot|null,kind:"high"|"low")=>
    <div className="v59-market-pivot" data-v59-pivot={kind}>
      <small>{kind==="high"?(ru?"Последний swing high":"Last swing high"):
        (ru?"Последний swing low":"Last swing low")}</small>
      <strong>{point?point.label+" · "+price(point.price):"—"}</strong>
      {point&&<span>{ru?"Подтверждён по закрытым свечам":"Confirmed on closed candles"}</span>}
    </div>;
  const condition=(kind:"above"|"below")=>{
    const item=data[kind];
    return <button type="button" className="v59-scenario-card"
      data-v59-condition={kind} disabled={!item}
      onClick={()=>{if(item)onScenario(item.id)}}
      aria-label={kind==="above"?(ru?"Исследовать пробой сопротивления":"Inspect resistance breakout"):
        (ru?"Исследовать пробой поддержки":"Inspect support breakdown")}>
      <span className={"v59-scenario-arrow "+(kind==="above"?"up":"down")}>{kind==="above"?"↑":"↓"}</span>
      <span className="v59-scenario-copy">
        <small>{kind==="above"?(ru?"Выше сопротивления":"Above resistance"):
          (ru?"Ниже поддержки":"Below support")}</small>
        <strong>{item?(kind==="above"?"> ":"< ")+price(item.price):(ru?"Не подтверждено":"Unavailable")}</strong>
        <em>{item?(ru?"Нужно 2 будущих закрытия":"Requires 2 future closes"):
          (ru?"Нет проверяемого условия":"No sourced condition")}</em>
      </span>
      {item&&<ArrowUpRight size={14} aria-hidden="true"/>}
    </button>;
  };
  return <section className="v59-market-map" data-v59-market-map
    data-v59-map-state={data.state}
    aria-label={ru?"Структура и сценарии рынка":"Market structure and conditional cases"}>
    <div className="v59-market-head">
      <GitBranch size={13} aria-hidden="true"/>
      <strong>VETO / MARKET MAP</strong>
      <span>{data.state==="HISTORICAL_RECONSTRUCTION"?
        (ru?"ИСТОРИЯ":"REPLAY"):
        data.state==="WITHHELD"?(ru?"НЕТ ДАННЫХ":"UNAVAILABLE"):
          (ru?"ЗАКРЫТЫЕ СВЕЧИ":"CLOSED BARS")}</span>
    </div>
    {data.reason==="SOURCE_UNVERIFIED"?
      <p className="v59-market-empty">{ru?
        "Недостаточно проверенных закрытых свечей. Структура и условия скрыты.":
        "Verified closed-candle evidence is unavailable. Structure and conditions withheld."}</p>:
      <>
        <div className="v59-market-pivots">
          {swing(data.high,"high")}
          {swing(data.low,"low")}
        </div>
        {data.event&&<button type="button" className="v59-market-event"
          data-v59-event={data.event.label}
          onClick={()=>onInspectEvidence(data.event!.evidenceId)}>
          <span>{data.event.label} {data.event.direction==="UP"?"↑":"↓"}</span>
          <strong>{price(data.event.price)}</strong>
          <small>{data.event.label==="SHIFT?"?
            (ru?"Возможное изменение структуры, не подтверждённый разворот · открыть свечи":"Possible structure change, not a confirmed reversal · inspect bars"):
            (ru?"Закрытие за подтверждённый swing · проверить свечу":"Close beyond confirmed swing · inspect bar")}</small>
          <ArrowUpRight size={12} aria-hidden="true"/>
        </button>}
        <div className="v59-scenarios-heading">
          <strong>{ru?"ДВА УСЛОВНЫХ СЦЕНАРИЯ":"TWO CONDITIONAL CASES"}</strong>
          <small>{ru?"Не сигнал и не прогноз":"Not a signal or forecast"}</small>
        </div>
        <div className="v59-scenarios-grid">
          {condition("above")}
          {condition("below")}
        </div>
        <p className="v59-market-foot"><Info size={12} aria-hidden="true"/>
          {ru?"Для каждого условия нужны 2 последующих закрытия по нужную сторону уровня. Цена сама по себе ничего не подтверждает; цели и сделки не рассчитываются.":
            "Each condition needs two subsequent bar closes beyond its level. A price touch alone does not confirm anything; no target or order is inferred."}
        </p>
      </>}
  </section>;
}
