import { useRef } from "react";
import { ChevronDown, Info, Crosshair } from "lucide-react";
import type { V58ChartClarity,V58Level } from "@/domain/veto-charts-v58-clarity";
import { formatVetoPrice } from "@/domain/veto-price-format";
import type { V59MarketMap } from "@/domain/veto-charts-v59-market-map";
import { VetoChartsV59MarketMap } from "./veto-charts-v59-market-map";
import "./veto-charts-v58-clarity.css";

export function VetoChartsV58Clarity({clarity,marketMap,ru,onExplainLevel,onCondition}:{
  clarity:V58ChartClarity;marketMap:V59MarketMap;ru:boolean;
  onExplainLevel:(id:string)=>void;onCondition:(id:string)=>void;
}){
  const helpRef=useRef<HTMLDetailsElement>(null);
  const closeHelp=()=>{if(helpRef.current)helpRef.current.open=false;};
  const level=(item:V58Level|null,side:"support"|"resistance")=>{
    const tag=side==="support"?"S":"R";
    const name=side==="support"?(ru?"Поддержка":"Support"):(ru?"Сопротивление":"Resistance");
    return <button type="button" disabled={!item} data-v58-level={side}
      title={item?name+" · "+formatVetoPrice(item.price):name+" · "+(ru?"нет подтверждённой зоны":"unverified")}
      aria-label={item?(ru?"Почему VETO определил ":"Explain VETO ")+name.toLowerCase()+" "+formatVetoPrice(item.price):
        name+" · "+(ru?"уровень не подтверждён":"not verified")}
      onClick={()=>{if(item)onExplainLevel(item.id)}}>
      <span aria-hidden="true" className={"v58-level-dot v58-level-dot-"+tag.toLowerCase()}/>
      <small>{tag} <span className="v58-level-name">{name}</span></small>
      <strong>{item?formatVetoPrice(item.price):"—"}</strong>
    </button>;
  };
  return <section className="v58-clarity" data-v58-clarity
    data-v58-source-state={clarity.state}
    aria-label={ru?"Уровни и объяснения VETO":"VETO levels and explanations"}>
    <div className="v58-clarity-row">
      {level(clarity.support,"support")}
      {level(clarity.resistance,"resistance")}
      <details ref={helpRef} className="v58-clarity-guide">
        <summary aria-label={ru?"Как понимать линии, сценарии и точки A/B":"How to read chart labels"}>
          <Info size={13} aria-hidden="true"/>
          <span>{ru?"Пояснения":"Guide"}</span>
          <ChevronDown size={12} aria-hidden="true"/>
        </summary>
        <div className="v58-clarity-guide-content" data-v58-clarity-guide>
          <p data-v63-reading-path><b>{ru?"Как читать VETO:":"Read VETO:"}</b> {ru?
            "Сначала оцени структуру закрытых свечей, затем проверь происхождение ближайших уровней, и только потом открой условный сценарий. Никакая отметка здесь не является приказом на сделку.":
            "Start with observed closed-bar structure, inspect the evidence behind nearby levels, and only then examine a conditional case. No annotation is an order to trade."}</p>
          <VetoChartsV59MarketMap data={marketMap} ru={ru}
            onInspectEvidence={(id)=>{closeHelp();onExplainLevel(id)}}
            onScenario={(id)=>{closeHelp();onCondition(id)}}/>
          <p><b>S / R</b> — {ru?
            "подтверждённые зоны поддержки и сопротивления из закрытых свечей. Нажми на цену, чтобы увидеть доказательство.":
            "confirmed support/resistance from closed candles. Tap a price for evidence."}</p>
          <p><b>MID / C</b> — {ru?
            "MID — отдельная текущая биржевая оценка; C — закрытие последней видимой свечи. Они не обязаны совпадать.":
            "MID is an independent live exchange midpoint; C is the last visible candle close. They may differ."}</p>
          <p><b>A / B</b> — {ru?
            "на нарисованной линии — две опорные точки; в CANDLE A:B — две исторические закрытые свечи для сравнения. Это не точки входа и выхода.":
            "A/B on a drawn line are anchors; CANDLE A:B compares two observed historical closed bars. These are not entry/exit signals."}</p>
          <p><b>BOS / SHIFT?</b> — {ru?
            "BOS — закрытая свеча преодолела ранее подтверждённый swing. SHIFT? — только кандидат изменения структуры, не подтверждённый разворот. Нажми на отметку, чтобы проверить исходные свечи.":
            "BOS is a closed bar beyond a previously confirmed swing. SHIFT? is a candidate structure change, not a confirmed reversal. Tap the marker for original bar evidence."}</p>
          <p>{ru?"Пунктир справа — условный уровень. Не прогноз цены. Для подтверждения нужны две будущие закрытые свечи.":
            "Future dashed boundaries are conditional, not targets. Two subsequent closed candles are required."}</p>
          {clarity.nextCondition&&<button type="button" className="v58-condition-guide"
            data-v58-guide-condition
            onClick={()=>{closeHelp();onCondition(clarity.nextCondition!.id)}}>
            {ru?"Открыть условие: ":"Inspect condition: "}
            {clarity.nextCondition.direction==="ABOVE"?"↑ > ":"↓ < "}
            {formatVetoPrice(clarity.nextCondition.price)}
            {ru?" · 2 будущих закрытия":" · two future closes"}
          </button>}
          {clarity.state==="HISTORICAL_RECONSTRUCTION"&&<p>
            {ru?"Историческая реконструкция — не ранее выданный торговый сигнал.":
              "Historical reconstruction is not a previously issued trade signal."}</p>}
        </div>
      </details>
    </div>
    {clarity.nextCondition&&<div className="v58-clarity-condition">
      <Crosshair size={13} aria-hidden="true"/>
      <span>{ru?"Условие, не цель":"Condition, not target"}</span>
      <button type="button" data-v58-scenario-condition
        aria-label={ru?"Открыть проверяемый сценарий":"Inspect conditional scenario"}
        onClick={()=>onCondition(clarity.nextCondition!.id)}>
        {clarity.nextCondition.direction==="ABOVE"?"↑ > ":"↓ < "}
        {formatVetoPrice(clarity.nextCondition.price)}
        <small>{ru?"· 2 закрытия":"· 2 closes"}</small>
      </button>
    </div>}
  </section>;
}
